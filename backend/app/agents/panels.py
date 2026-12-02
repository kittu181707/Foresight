"""Customer and Investor panel simulation agents with micro-batching and partial-result recovery."""

from __future__ import annotations

import asyncio
from typing import Any, Awaitable, Callable

from app.providers.llm import LLMRouter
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
) -> list[PersonaReaction]:
    """Simulate a panel in parallel micro-batches with partial-result recovery."""
    panel_personas = [p for p in personas if p.panel_type == panel_type]
    if not panel_personas:
        return []

    agent_name = "CustomerPanel" if panel_type == "customer" else "InvestorPanel"

    # Investor panel explicitly reads cached fundamentals & peers as a logged tool call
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

    async def _run_batch(batch: list[Persona]) -> list[PersonaReaction]:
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
                "everyone to have strong positive or negative opinions. Return one PersonaReaction per persona_id.\n"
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
            preferred_provider="groq",
            task_tier="fast",
            temperature=0.45,
        )
        valid_ids = {p.id for p in batch}
        cleaned: list[PersonaReaction] = []
        for idx, r in enumerate(res.data.reactions):
            pid = r.persona_id if r.persona_id in valid_ids else batch[min(idx, len(batch) - 1)].id
            cleaned.append(
                PersonaReaction(
                    persona_id=pid,
                    panel_type=panel_type,
                    sentiment_score=max(-1.0, min(1.0, float(r.sentiment_score))),
                    sentiment_label=r.sentiment_label,
                    action_intent=r.action_intent,
                    willingness_to_pay_delta_pct=r.willingness_to_pay_delta_pct,
                    cited_metrics=r.cited_metrics,
                    reasoning=r.reasoning,
                )
            )
        return cleaned

    results = await asyncio.gather(*[_run_batch(b) for b in batches], return_exceptions=True)

    reactions: list[PersonaReaction] = []
    failed_batches = 0
    for res in results:
        if isinstance(res, Exception):
            failed_batches += 1
            continue
        reactions.extend(res)
        await emit_event(
            "reaction_batch",
            {
                "agent": agent_name,
                "round": round_num,
                "panel_type": panel_type,
                "count": len(res),
                "reactions": [r.model_dump() for r in res],
            },
        )

    if failed_batches > 0 and not reactions:
        raise RuntimeError(f"{agent_name} failed all {failed_batches} batch(es).")
    if failed_batches > 0:
        await emit_event(
            "tool_result",
            {
                "agent": agent_name,
                "tool": "partial_recovery",
                "round": round_num,
                "output": f"Recovered {len(reactions)} reactions ({failed_batches} batch failed gracefully).",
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
