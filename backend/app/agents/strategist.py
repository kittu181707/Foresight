"""Strategist & Judge agent: proposes concrete revisions and selects the winning variant."""

from __future__ import annotations

import uuid

from app.providers.llm import LLMRouter
from app.schemas import (
    AlignmentScore,
    CompanyProfile,
    FinancialBaseline,
    PanelMetrics,
    StrategyProposals,
    StrategyVariant,
    ThemeCluster,
)


async def propose_strategy_variants(
    *,
    round_num: int,
    company_profile: CompanyProfile,
    baseline: FinancialBaseline,
    current_strategy: str,
    alignment: AlignmentScore,
    customer_metrics: PanelMetrics | None,
    investor_metrics: PanelMetrics | None,
    themes: list[ThemeCluster],
    user_constraint: str | None,
    llm: LLMRouter,
    num_variants: int = 2,
) -> list[StrategyVariant]:
    """Propose revised strategy variants targeting the weakest Main Street / Wall Street dimension."""
    theme_lines = "\n".join(
        f"- [{t.panel_type}] {t.label} ({t.share_pct}%, sent={t.avg_sentiment:+.2f}): {t.representative_quote}"
        for t in themes
    )
    constraint_line = f"\nMandatory User Constraint: {user_constraint}" if user_constraint else ""

    res = await llm.generate_structured(
        system_prompt=(
            "You are a Chief Strategy Officer. Read the Main Street (Customer) vs. Wall Street (Investor) "
            "alignment results and propose concrete, actionable strategy variants designed to improve the "
            "combined alignment score without sacrificing margins or triggering mass churn. "
            f"Return exactly {num_variants} variants with keys: 'label' and 'strategy_text' and 'rationale'."
        ),
        user_prompt=(
            f"Company: {company_profile.company_name}\n"
            f"Financial Baseline: {baseline.model_dump_json()}\n"
            f"Previous Strategy: {current_strategy}\n"
            f"Alignment: {alignment.model_dump_json()}\n"
            f"Customer Metrics: {customer_metrics.model_dump_json() if customer_metrics else 'N/A'}\n"
            f"Investor Metrics: {investor_metrics.model_dump_json() if investor_metrics else 'N/A'}\n"
            f"Dominant Themes:\n{theme_lines or 'None'}{constraint_line}"
        ),
        response_model=StrategyProposals,
        preferred_provider="gemini",
        task_tier="standard",
        temperature=0.5,
    )

    variants: list[StrategyVariant] = []
    for idx, item in enumerate(res.data.variants[:num_variants]):
        variants.append(
            StrategyVariant(
                id=str(uuid.uuid4()),
                round_num=round_num,
                label=item.get("label") or f"Variant {round_num}.{idx + 1}",
                strategy_text=item.get("strategy_text") or current_strategy,
                rationale=item.get("rationale") or "",
            )
        )
    return variants


def select_winning_variant(variants: list[StrategyVariant]) -> StrategyVariant:
    """Deterministically pick the highest combined alignment score across all rounds."""
    assert variants, "Cannot judge an empty list of variants"
    winner = max(
        variants,
        key=lambda v: v.alignment.combined_alignment_score if v.alignment else -999.0,
    )
    for v in variants:
        v.is_winner = v.id == winner.id
        if v.is_winner and v.alignment and v.alignment.quadrant != "Win-Win":
            v.alignment.verdict = "Best Trade-Off"
    return winner
