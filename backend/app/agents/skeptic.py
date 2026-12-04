"""Skeptic agent: per-panel deterministic bias/citation audit plus configurable borderline LLM critique."""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any, Awaitable, Callable

from app.config import get_settings
from app.providers.budget import BudgetExceeded
from app.providers.llm import DailyQuotaReached, LLMRouter
from app.schemas import FinancialBaseline, PanelType, PersonaReaction, SkepticCritique


def run_python_bias_audit(
    reactions: list[PersonaReaction],
    baseline: FinancialBaseline | None = None,
    panel_type: PanelType | None = None,
) -> SkepticCritique:
    """Audit a single panel's reactions for polarization, duplicates, missing citations, and contradictions."""
    scoped = [r for r in reactions if panel_type is None or r.panel_type == panel_type]
    if not scoped:
        return SkepticCritique(
            panel_type=panel_type,
            audit_mode="rules_only",
            passed=False,
            summary=f"Empty reaction batch for {panel_type or 'panel'}.",
        )

    n = len(scoped)
    extreme_count = sum(1 for r in scoped if abs(r.sentiment_score) >= 0.65)
    neutral_count = sum(1 for r in scoped if abs(r.sentiment_score) < 0.20)
    polarization_ratio = round(extreme_count / n, 3)

    dup_ids: set[str] = set()
    for i in range(n):
        for j in range(i + 1, n):
            sim = SequenceMatcher(None, scoped[i].reasoning.lower(), scoped[j].reasoning.lower()).ratio()
            if sim >= 0.85:
                dup_ids.add(scoped[j].persona_id)
    duplicate_ratio = round(len(dup_ids) / n, 3)

    missing_citation_ids: list[str] = []
    contradiction_flags: list[str] = []
    has_numeric_baseline = bool(
        baseline
        and any(
            v is not None
            for v in (
                baseline.current_price,
                baseline.pe_ratio,
                baseline.revenue_growth,
                baseline.return_30d_pct,
                baseline.return_7d_pct,
            )
        )
    )

    for r in scoped:
        if r.panel_type == "investor" and has_numeric_baseline and len(r.cited_metrics) == 0:
            missing_citation_ids.append(r.persona_id)

        text_low = r.reasoning.lower()
        if baseline and baseline.pe_ratio is not None:
            if baseline.pe_ratio > 30 and re.search(r"\bp/e\s*(is\s*)?(under|below|<)\s*15\b", text_low):
                contradiction_flags.append(
                    f"{r.persona_id}: claimed P/E < 15 when actual P/E is {baseline.pe_ratio:.1f}"
                )
        if baseline and baseline.is_short_history and re.search(r"\b1[- ]year return\b", text_low):
            contradiction_flags.append(
                f"{r.persona_id}: cited 1-year return on short-history ticker ({baseline.history_days} days)"
            )

    extreme_ids = [r.persona_id for r in scoped if abs(r.sentiment_score) >= 0.65][:6]
    rejected_set = set(dup_ids) | set(missing_citation_ids)

    reasons: list[str] = []
    if n >= 6 and polarization_ratio >= 0.85 and neutral_count == 0:
        reasons.append(f"Over-polarized {panel_type or 'panel'} ({polarization_ratio:.0%} extreme, 0 neutral)")
        rejected_set.update(extreme_ids)
    if duplicate_ratio >= 0.25:
        reasons.append(f"Duplicate reasoning detected ({duplicate_ratio:.0%})")
    if missing_citation_ids:
        reasons.append(f"{len(missing_citation_ids)} investor reaction(s) lacked fundamental citations")
    if contradiction_flags:
        reasons.append(f"{len(contradiction_flags)} factual contradiction(s) against baseline")
        for flag in contradiction_flags:
            rejected_set.add(flag.split(":")[0].strip())

    passed = len(reasons) == 0
    scope_label = panel_type or "panel"
    summary = (
        f"[{scope_label}] Passed Skeptic rules audit."
        if passed
        else f"[{scope_label}] Skeptic flagged issues: " + "; ".join(reasons)
    )

    return SkepticCritique(
        panel_type=panel_type,
        audit_mode="rules_only",
        passed=passed,
        polarization_ratio=polarization_ratio,
        duplicate_ratio=duplicate_ratio,
        missing_citation_count=len(missing_citation_ids),
        contradiction_flags=contradiction_flags,
        summary=summary,
        rejected_persona_ids=sorted(rejected_set),
    )


async def audit_reactions(
    reactions: list[PersonaReaction],
    baseline: FinancialBaseline | None,
    panel_type: PanelType | None = None,
    llm: LLMRouter | None = None,
    use_llm_critique: bool = True,
    emit_event: Callable[[str, dict[str, Any]], Awaitable[None]] | None = None,
    round_num: int = 0,
) -> SkepticCritique:
    """Run deterministic Python checks per panel, plus LLM critique on borderline polarization or zero neutrals."""
    critique = run_python_bias_audit(reactions, baseline, panel_type=panel_type)
    if not use_llm_critique or llm is None or not critique.passed:
        return critique

    scoped = [r for r in reactions if panel_type is None or r.panel_type == panel_type]
    n = len(scoped)
    neutral_count = sum(1 for r in scoped if abs(r.sentiment_score) < 0.20)
    threshold = get_settings().skeptic_llm_polarization_threshold

    should_call_llm = (critique.polarization_ratio >= threshold) or (n >= 6 and neutral_count == 0)
    if should_call_llm and llm.budget.has_budget(min_calls=1):
        sample = "\n".join(
            f"- {r.persona_id} ({r.panel_type}, {r.sentiment_score:+.2f}, cites={r.cited_metrics}): {r.reasoning[:160]}"
            for r in scoped[:10]
        )
        baseline_str = baseline.model_dump_json() if baseline else "Private company / no public baseline"
        try:
            res = await llm.generate_structured(
                system_prompt=(
                    "You are a strict Skeptic Auditor. Inspect synthetic market reactions for "
                    "unrealistic consensus, sycophancy, missing neutrals, or contradictions against baseline financials."
                ),
                user_prompt=f"Panel: {panel_type}\nBaseline:\n{baseline_str}\n\nSample Reactions:\n{sample}",
                response_model=SkepticCritique,
                task_tier="fast",
                temperature=0.1,
            )
            llm_crit: SkepticCritique = res.data
            if not llm_crit.passed:
                return SkepticCritique(
                    panel_type=panel_type,
                    audit_mode="rules_plus_llm",
                    passed=False,
                    polarization_ratio=critique.polarization_ratio,
                    duplicate_ratio=critique.duplicate_ratio,
                    missing_citation_count=critique.missing_citation_count,
                    contradiction_flags=llm_crit.contradiction_flags,
                    summary=f"[{panel_type or 'panel'}] LLM Skeptic rejected batch: {llm_crit.summary}",
                    rejected_persona_ids=llm_crit.rejected_persona_ids or [r.persona_id for r in scoped[:6]],
                )
            critique.audit_mode = "rules_plus_llm"
            critique.summary = f"[{panel_type or 'panel'}] Passed rules + LLM Skeptic audit."
        except (BudgetExceeded, DailyQuotaReached):
            raise
        except Exception as exc:
            err_type = type(exc).__name__
            critique.summary = f"{critique.summary} (LLM critique failed: {err_type})"
            if emit_event:
                await emit_event(
                    "warning",
                    {
                        "agent": "Skeptic",
                        "panel_type": panel_type,
                        "round": round_num,
                        "error_type": err_type,
                        "message": f"Skeptic LLM critique failed ({err_type}); falling back to rules-only audit.",
                    },
                )

    return critique
