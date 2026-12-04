"""Customer and Investor panel simulation agents with strict ID validation, retry for missing IDs, and recovery."""

from __future__ import annotations

import asyncio
import random
from typing import Any, Awaitable, Callable

from app.providers.budget import BudgetExceeded
from app.providers.llm import DailyQuotaReached, LLMRouter
from app.schemas import (
    AgentStepRecord,
    CompanyProfile,
    FinancialBaseline,
    PanelType,
    Persona,
    PersonaReaction,
    PersonaReactionBatch,
)
from app.tools.registry import ToolRegistry


async def simulate_panel_batches(
    *,
    run_id: str,
    round_num: int,
    panel_type: PanelType,
    personas: list[Persona],
    company_profile: CompanyProfile,
    baseline: FinancialBaseline,
    strategy_text: str,
    llm: LLMRouter,
    tools: ToolRegistry,
    emit_event: Callable[[str, dict[str, Any]], Awaitable[None]],
    persist_step: Callable[[AgentStepRecord], Awaitable[None]],
    batch_size: int = 8,
    extra_guidance: str = "",
    shuffle_seed: int | None = None,
) -> list[PersonaReaction]:
    """Simulate a panel in parallel micro-batches with strict ID mapping, failed-batch retry, and recovery."""
    panel_personas = [p for p in personas if p.panel_type == panel_type]
    if not panel_personas:
        return []
    if shuffle_seed is not None:
        panel_personas = list(panel_personas)
        random.Random(shuffle_seed).shuffle(panel_personas)

    agent_name = "CustomerPanel" if panel_type == "customer" else "InvestorPanel"

    fundamental_context = ""
    if panel_type == "investor":
        if baseline.ticker:
            snap = await tools.call(
                run_id=run_id,
                round_num=round_num,
                agent_name=agent_name,
                tool_name="get_cached_fundamentals",
                kwargs={"baseline": baseline},
                emit_event=emit_event,
                persist_step=persist_step,
            )
            fundamental_context = f"\nGrounded Financial Metrics (MUST cite at least 1 in `cited_metrics`):\n{snap}"
        else:
            fundamental_context = "\nPrivate company: cite unit economics, pricing power, or churn assumptions."

    batches = [panel_personas[i : i + batch_size] for i in range(0, len(panel_personas), batch_size)]

    async def _run_batch(batch: list[Persona], retry_attempt: bool = False) -> tuple[list[PersonaReaction], list[Persona]]:
        persona_lines = "\n".join(
            f"- id={p.id} | {p.name} | {p.archetype_name} | {p.age_or_aum} | {p.income_or_horizon} | "
            f"price_sens={p.price_sensitivity} | risk={p.risk_tolerance} | {p.role_or_segment}"
            for p in batch
        )
        citation_rule = (
            "Each investor reaction MUST list exact metric names/values used in `cited_metrics` "
            "(e.g. 'P/E=42.1', 'return_30d_pct=-4.2%', 'gross_margin=0.68') and NEVER invent 1-year returns if short history."
            if panel_type == "investor"
            else "Cite relevant product or pricing details in `cited_metrics`."
        )
        guidance_block = f"\nSkeptic Audit Guidance for Re-Run:\n{extra_guidance}" if extra_guidance else ""

        res = await llm.generate_structured(
            system_prompt=(
                f"You are simulating a realistic {panel_type} panel for {company_profile.company_name}. "
                "CRITICAL DEBIASING RULE: Real markets contain many indifferent/neutral participants—do NOT force "
                "everyone to have strong positive or negative opinions. Return EXACTLY one PersonaReaction for each "
                "exact `persona_id` listed below; do not invent or duplicate IDs.\n"
                f"{citation_rule}"
            ),
            user_prompt=(
                f"Company: {company_profile.company_name} ({company_profile.sector})\n"
                f"Business Model: {company_profile.business_model}\n"
                f"Current Pricing: {company_profile.pricing_summary}\n"
                f"{fundamental_context}\n\n"
                f"Proposed Strategy (Round {round_num}):\n{strategy_text}\n"
                f"{guidance_block}\n\n"
                f"Simulate each of these {len(batch)} personas:\n{persona_lines}"
            ),
            response_model=PersonaReactionBatch,
            preferred_provider=None,
            task_tier="fast",
            temperature=0.2,
        )
        valid_ids = {p.id for p in batch}
        seen_ids: set[str] = set()
        cleaned: list[PersonaReaction] = []
        dropped_unknown_or_dup = 0

        for r in res.data.reactions:
            if r.persona_id not in valid_ids or r.persona_id in seen_ids:
                dropped_unknown_or_dup += 1
                continue
            seen_ids.add(r.persona_id)
            cleaned.append(
                PersonaReaction(
                    persona_id=r.persona_id,
                    panel_type=panel_type,
                    sentiment_score=max(-1.0, min(1.0, float(r.sentiment_score))),
                    sentiment_label=r.sentiment_label,
                    action_intent=r.action_intent,
                    willingness_to_pay_delta_pct=r.willingness_to_pay_delta_pct,
                    cited_metrics=r.cited_metrics,
                    reasoning=r.reasoning,
                )
            )

        missing_personas = [p for p in batch if p.id not in seen_ids]
        if dropped_unknown_or_dup > 0 and not retry_attempt:
            await emit_event(
                "warning",
                {
                    "agent": agent_name,
                    "round": round_num,
                    "message": f"Dropped {dropped_unknown_or_dup} unknown/duplicate reaction ID(s); {len(missing_personas)} missing.",
                },
            )
        return cleaned, missing_personas

    results = await asyncio.gather(*[_run_batch(b) for b in batches], return_exceptions=True)

    for res in results:
        if isinstance(res, (BudgetExceeded, DailyQuotaReached)):
            raise res

    reactions: list[PersonaReaction] = []
    missing_all: list[Persona] = []
    failed_batches_personas: list[list[Persona]] = []

    for idx, res in enumerate(results):
        if isinstance(res, Exception):
            failed_batches_personas.append(batches[idx])
            continue
        batch_cleaned, batch_missing = res
        reactions.extend(batch_cleaned)
        missing_all.extend(batch_missing)
        if batch_cleaned:
            await emit_event(
                "reaction_batch",
                {
                    "agent": agent_name,
                    "round": round_num,
                    "panel_type": panel_type,
                    "count": len(batch_cleaned),
                    "reactions": [r.model_dump() for r in batch_cleaned],
                },
            )

    # Retry each failed batch once with smaller sub-batches (size 4) if budget allows
    permanently_failed_batches = 0
    for failed_batch in failed_batches_personas:
        if not llm.budget.has_budget(min_calls=1):
            permanently_failed_batches += 1
            continue
        sub_batches = [failed_batch[i : i + 4] for i in range(0, len(failed_batch), 4)]
        sub_results = await asyncio.gather(*[_run_batch(sb, retry_attempt=True) for sb in sub_batches], return_exceptions=True)
        for sres in sub_results:
            if isinstance(sres, (BudgetExceeded, DailyQuotaReached)):
                raise sres
        batch_had_failure = False
        for sres in sub_results:
            if isinstance(sres, Exception):
                batch_had_failure = True
                continue
            scleaned, smissing = sres
            reactions.extend(scleaned)
            missing_all.extend(smissing)
            if scleaned:
                await emit_event(
                    "reaction_batch",
                    {
                        "agent": agent_name,
                        "round": round_num,
                        "panel_type": panel_type,
                        "count": len(scleaned),
                        "reactions": [r.model_dump() for r in scleaned],
                    },
                )
        if batch_had_failure:
            permanently_failed_batches += 1

    # One targeted retry for missing persona IDs if budget permits
    if missing_all and llm.budget.has_budget(min_calls=1):
        try:
            recovered, still_missing = await _run_batch(missing_all, retry_attempt=True)
            if recovered:
                reactions.extend(recovered)
                await emit_event(
                    "reaction_batch",
                    {
                        "agent": agent_name,
                        "round": round_num,
                        "panel_type": panel_type,
                        "count": len(recovered),
                        "reactions": [r.model_dump() for r in recovered],
                    },
                )
            if still_missing:
                await emit_event(
                    "warning",
                    {
                        "agent": agent_name,
                        "round": round_num,
                        "message": f"{len(still_missing)} persona(s) still missing after targeted retry; proceeding with {len(reactions)}/{len(panel_personas)} coverage.",
                    },
                )
        except (BudgetExceeded, DailyQuotaReached):
            raise
        except Exception:
            pass

    if permanently_failed_batches > 0 and not reactions:
        raise RuntimeError(f"{agent_name} failed all {permanently_failed_batches} batch(es).")

    coverage_pct = round((len(reactions) / len(panel_personas)) * 100.0, 1)
    if coverage_pct < 85.0:
        await emit_event(
            "warning",
            {
                "agent": agent_name,
                "round": round_num,
                "coverage_pct": coverage_pct,
                "message": f"{agent_name} coverage is {coverage_pct:.1f}% ({len(reactions)}/{len(panel_personas)}), below 85% threshold.",
            },
        )

    return reactions


def get_cached_fundamentals_summary(baseline: FinancialBaseline) -> dict[str, Any]:
    """Tool function called by InvestorPanel to inspect cached fundamentals."""
    return {
        "ticker": baseline.ticker,
        "current_price": baseline.current_price,
        "pe_ratio": baseline.pe_ratio,
        "price_to_sales": baseline.price_to_sales,
        "gross_margin": baseline.gross_margin,
        "operating_margin": baseline.operating_margin,
        "revenue_growth": baseline.revenue_growth,
        "return_7d_pct": baseline.return_7d_pct,
        "return_30d_pct": baseline.return_30d_pct,
        "history_days": baseline.history_days,
        "is_short_history": baseline.is_short_history,
        "peers": [p.model_dump() for p in baseline.peers[:3]],
    }
