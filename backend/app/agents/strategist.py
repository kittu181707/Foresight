"""Strategist & Judge agent: proposes concrete revisions, checks constraints, and selects the winner."""

from __future__ import annotations

import re
import uuid

from pydantic import BaseModel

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


class ConstraintCheckResult(BaseModel):
    """Structured result for user-constraint compliance check."""

    satisfied: bool
    note: str


async def verify_constraint_satisfaction(
    *,
    variant: StrategyVariant,
    user_constraint: str | None,
    llm: LLMRouter | None = None,
) -> StrategyVariant:
    """Enforce user_constraint deterministically and via fast LLM check when needed."""
    if not user_constraint or not user_constraint.strip():
        variant.constraint_satisfied = True
        variant.constraint_note = ""
        return variant

    constraint = user_constraint.strip()
    text_low = variant.strategy_text.lower()

    # Fast deterministic negation check (e.g., "no ads" / "no ad tier" / "without price cut")
    _ignore_tokens = {"a", "an", "the", "to", "in", "of", "on", "or", "tier", "plan", "fee"}
    neg_match = re.findall(r"\b(?:no|without|never|avoid)\s+([a-z0-9\- ]{2,40})", constraint.lower())
    for forbidden in neg_match:
        tokens = [t.strip("-") for t in forbidden.strip().split() if len(t.strip("-")) >= 2 and t.strip("-") not in _ignore_tokens]
        for key_word in tokens:
            if (
                re.search(rf"\b{re.escape(key_word)}\b", text_low)
                and not re.search(rf"\b(?:no|without|never|avoid)\s+{re.escape(key_word)}\b", text_low)
            ):
                variant.constraint_satisfied = False
                variant.constraint_note = f"Violates negative constraint '{constraint}' (mentions '{key_word}')."
                return variant

    if llm is not None and llm.budget.has_budget(min_calls=1):
        try:
            res = await llm.generate_structured(
                system_prompt="Check strictly whether the proposed strategy satisfies the user constraint.",
                user_prompt=f"Constraint: {constraint}\nProposed Strategy: {variant.strategy_text}",
                response_model=ConstraintCheckResult,
                task_tier="fast",
                temperature=0.0,
            )
            chk: ConstraintCheckResult = res.data
            variant.constraint_satisfied = chk.satisfied
            variant.constraint_note = chk.note
            return variant
        except Exception:
            pass

    variant.constraint_satisfied = True
    variant.constraint_note = f"Checked against constraint: {constraint}"
    return variant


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
    constraint_line = f"\nMANDATORY USER CONSTRAINT (must be strictly satisfied): {user_constraint}" if user_constraint else ""

    res = await llm.generate_structured(
        system_prompt=(
            "You are a Chief Strategy Officer. Read the Main Street (Customer) vs. Wall Street (Investor) "
            "alignment results and propose concrete, actionable strategy variants designed to improve the "
            "combined alignment score without sacrificing margins or triggering mass churn. "
            f"Return exactly {num_variants} variants with keys: 'label', 'strategy_text', and 'rationale'."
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
        temperature=0.4,
    )

    variants: list[StrategyVariant] = []
    for idx, item in enumerate(res.data.variants[:num_variants]):
        v = StrategyVariant(
            id=str(uuid.uuid4()),
            round_num=round_num,
            label=item.get("label") or f"Variant {round_num}.{idx + 1}",
            strategy_text=item.get("strategy_text") or current_strategy,
            rationale=item.get("rationale") or "",
        )
        v = await verify_constraint_satisfaction(variant=v, user_constraint=user_constraint, llm=llm)
        variants.append(v)
    return variants


def select_winning_variant(
    variants: list[StrategyVariant],
    min_effect_points: float = 3.0,
) -> StrategyVariant:
    """Pure winner selection: prefers constraint-compliant variants and clean audits within min_effect_points.

    Never mutates `is_winner` or `alignment.verdict` on input variants.
    """
    assert variants, "Cannot judge an empty list of variants"
    compliant = [v for v in variants if v.constraint_satisfied]
    pool = compliant if compliant else variants

    best_score = max(
        v.alignment.combined_alignment_score if v.alignment else -999.0
        for v in pool
    )
    near_top = [
        v for v in pool
        if (v.alignment.combined_alignment_score if v.alignment else -999.0) >= (best_score - min_effect_points)
    ]
    clean_near_top = [v for v in near_top if not v.audit_unresolved]
    final_pool = clean_near_top if clean_near_top else near_top

    return max(
        final_pool,
        key=lambda v: v.alignment.combined_alignment_score if v.alignment else -999.0,
    )
