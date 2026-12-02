"""Skeptic agent: deterministic bias/citation checks plus optional LLM critique."""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from app.providers.llm import LLMRouter
from app.schemas import FinancialBaseline, PersonaReaction, SkepticCritique


def run_python_bias_audit(
    reactions: list[PersonaReaction],
    baseline: FinancialBaseline | None = None,
) -> SkepticCritique:
    """Audit panel reactions for synthetic polarization, duplicate phrasing, and missing/contradicted citations."""
    if not reactions:
        return SkepticCritique(
            passed=False,
            summary="Empty reaction batch.",
        )

    n = len(reactions)
    extreme_count = sum(1 for r in reactions if abs(r.sentiment_score) >= 0.65)
    neutral_count = sum(1 for r in reactions if abs(r.sentiment_score) < 0.20)
    polarization_ratio = round(extreme_count / n, 3)

    # Check pairwise near-duplicate reasoning strings
    dup_ids: set[str] = set()
    for i in range(n):
        for j in range(i + 1, n):
            sim = SequenceMatcher(None, reactions[i].reasoning.lower(), reactions[j].reasoning.lower()).ratio()
            if sim >= 0.85:
                dup_ids.add(reactions[j].persona_id)
    duplicate_ratio = round(len(dup_ids) / n, 3)

    # Check investor citations & obvious numerical contradictions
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

    for r in reactions:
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

    rejected_ids = sorted(set(dup_ids) | set(missing_citation_ids))

    reasons: list[str] = []
    if n >= 6 and polarization_ratio >= 0.85 and neutral_count == 0:
        reasons.append(f"Over-polarized batch ({polarization_ratio:.0%} extreme, 0 neutral)")
    if duplicate_ratio >= 0.25:
        reasons.append(f"Duplicate reasoning detected ({duplicate_ratio:.0%})")
    if missing_citation_ids:
        reasons.append(f"{len(missing_citation_ids)} investor reaction(s) lacked fundamental citations")
    if contradiction_flags:
        reasons.append(f"{len(contradiction_flags)} factual contradiction(s) against baseline")

    passed = len(reasons) == 0
    summary = "Passed Skeptic bias & citation audit." if passed else "Skeptic flagged issues: " + "; ".join(reasons)

    return SkepticCritique(
        passed=passed,
        polarization_ratio=polarization_ratio,
        duplicate_ratio=duplicate_ratio,
        missing_citation_count=len(missing_citation_ids),
        contradiction_flags=contradiction_flags,
        summary=summary,
        rejected_persona_ids=rejected_ids,
    )


async def audit_reactions(
    reactions: list[PersonaReaction],
    baseline: FinancialBaseline | None,
    llm: LLMRouter | None = None,
    use_llm_critique: bool = False,
) -> SkepticCritique:
    """Run deterministic Python checks first, then optional LLM audit if needed."""
    critique = run_python_bias_audit(reactions, baseline)
    if not use_llm_critique or llm is None or not critique.passed:
        return critique

    # Optional secondary LLM audit on borderline polarization
    if critique.polarization_ratio >= 0.70:
        sample = "\n".join(
            f"- {r.persona_id} ({r.panel_type}, {r.sentiment_score:+.2f}, cites={r.cited_metrics}): {r.reasoning[:160]}"
            for r in reactions[:10]
        )
        baseline_str = baseline.model_dump_json() if baseline else "Private company / no public baseline"
        try:
            res = await llm.generate_structured(
                system_prompt=(
                    "You are a strict Skeptic Auditor. Inspect synthetic market reactions for "
                    "unrealistic consensus, sycophancy, or contradictions against the baseline financials."
                ),
                user_prompt=f"Baseline:\n{baseline_str}\n\nSample Reactions:\n{sample}",
                response_model=SkepticCritique,
                task_tier="fast",
                temperature=0.1,
            )
            llm_crit: SkepticCritique = res.data
            if not llm_crit.passed:
                return SkepticCritique(
                    passed=False,
                    polarization_ratio=critique.polarization_ratio,
                    duplicate_ratio=critique.duplicate_ratio,
                    missing_citation_count=critique.missing_citation_count,
                    contradiction_flags=llm_crit.contradiction_flags,
                    summary=f"LLM Skeptic rejected batch: {llm_crit.summary}",
                    rejected_persona_ids=llm_crit.rejected_persona_ids or [r.persona_id for r in reactions[:4]],
                )
        except Exception:
            pass

    return critique
