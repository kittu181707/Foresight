"""Build report evidence and proposed pilot design from the saved synthetic reactions."""

from typing import Any

from app.agents.analyst import compute_paired_delta
from app.schemas import Persona, PersonaReaction, RecordedObjection
from app.verdict_reliability import RUN_VARIANCE_REFERENCE, assess_verdict_reliability


def observed_objections(reactions: list[PersonaReaction], personas: list[Persona]) -> list[RecordedObjection]:
    names = {persona.id: persona.archetype_name for persona in personas}
    ranked = sorted(
        (reaction for reaction in reactions if reaction.reasoning.strip()
         and (reaction.sentiment_score < 0 or reaction.action_intent == "churn_or_sell")),
        key=lambda reaction: (reaction.action_intent != "churn_or_sell", reaction.sentiment_score, reaction.persona_id),
    )
    objections = []
    for panel in ("customer", "investor"):
        for reaction in [item for item in ranked if item.panel_type == panel][:3]:
            objections.append(RecordedObjection(
                persona_id=reaction.persona_id, panel_type=reaction.panel_type,
                archetype_name=names.get(reaction.persona_id, "Unclassified"), quote=reaction.reasoning,
            ))
    return objections


def suggested_pilot(
    winner: dict[str, Any], reactions: list[PersonaReaction], personas: list[Persona],
) -> dict[str, Any] | None:
    """Propose measurable guardrails. Thresholds are design choices, not observations."""
    if not reactions:
        return None
    objections = observed_objections(reactions, personas)
    has_customers = any(r.panel_type == "customer" for r in reactions)
    objection = next((o for o in objections if o.panel_type == ("customer" if has_customers else "investor")), None)
    panel_metrics = winner.get("customer_metrics" if has_customers else "investor_metrics") or {}
    segments = panel_metrics.get("segment_breakdown") or {}
    segment = objection.archetype_name if objection else min(
        segments, key=lambda name: segments[name].get("avg_sentiment", 0), default=""
    )
    if has_customers:
        cohort = (f"Opt-in customers matching the {segment} segment, split between the selected offer and the current offer."
                  if segment else "Opt-in customers affected by the proposed change, split between the selected offer and the current offer.")
        metrics = ["14-day retention by cohort", "Offer acceptance or upgrade rate", "Contribution margin per account",
                   "Support or cancellation contacts that mention the observed objection" if objection else "Support contacts per account"]
        stop_rule = "Pause expansion if 14-day retention is at least 2 percentage points below the control group."
    else:
        cohort = "A blinded review panel of finance and investor-relations reviewers"
        cohort += f" covering the {segment} perspective." if segment else " familiar with the business."
        metrics = ["Share of reviewers supporting a limited rollout", "Unresolved unit-economics objections",
                   "Projected contribution margin per account under matched assumptions", "Margin sensitivity to higher service costs"]
        stop_rule = "Hold the rollout if fewer than 60% of reviewers support a limited pilot after seeing the unit economics."
    return {"strategy_label": winner["label"], "cohort": cohort, "metrics": metrics, "stop_rule": stop_rule,
            "basis": objection.model_dump() if objection else None, "sample_size": panel_metrics.get("sample_size")}


def build_comparison(
    strategies: list[dict[str, Any]],
    reactions: dict[str, list[PersonaReaction]],
    personas: list[Persona],
    confirmation: dict[str, Any] | None,
    constraint_warning: str,
    min_effect_points: float,
    paired: dict[str, float | int] | None = None,
) -> dict[str, Any]:
    if not strategies:
        # The run reached its budget cutoff before it produced a scored strategy.
        return {"round_0": None, "winner": None, "confirmation": None, "constraint_warning": constraint_warning,
                "evidence_trail": [], "pilot_plan": None}
    round0 = strategies[0]
    winner = next((strategy for strategy in strategies if strategy["is_winner"]), strategies[-1])
    win_rx = reactions.get(winner["id"], [])
    if paired is None:
        paired = compute_paired_delta(reactions.get(round0["id"], []), win_rx, personas)

    winner_is_round0 = winner["id"] == round0["id"]
    has_paired_comparison = not winner_is_round0 and paired["paired_n"] > 0
    improved_beyond_noise = bool(
        not winner_is_round0 and paired["paired_ci_low"] > 0 and paired["paired_delta"] >= min_effect_points
    )
    r0_align = round0.get("alignment") or {}
    win_align = winner.get("alignment") or {}
    r0_cust = round0.get("customer_metrics") or {}
    win_cust = winner.get("customer_metrics") or {}
    r0_inv = round0.get("investor_metrics") or {}
    win_inv = winner.get("investor_metrics") or {}
    align_delta = round(win_align.get("combined_alignment_score", 0.0) - r0_align.get("combined_alignment_score", 0.0), 2)
    audit_unresolved = bool(winner.get("audit_unresolved", False))
    reliability = assess_verdict_reliability(
        winner_is_round0=winner_is_round0,
        improved_beyond_noise=improved_beyond_noise,
        confirmation=confirmation,
        audit_unresolved=audit_unresolved,
        constraint_status=winner.get("constraint_status"),
    )
    by_id = {strategy["id"]: strategy["label"] for strategy in strategies}
    trail = []
    for revision in strategies:
        if revision["round_num"] == 0:
            continue
        evidence = revision.get("revision_evidence") or {}
        trail.append({
            "label": revision["label"],
            "source_label": by_id.get(evidence.get("source_variant_id")),
            "objection": evidence.get("objection"),
            "strategy_text": revision["strategy_text"],
            "rationale": revision.get("rationale"),
            "repeat": bool(confirmation.get("confirmed")) if revision["id"] == winner["id"] and confirmation else None,
        })

    return {
        "round_0": round0,
        "winner": winner,
        "winner_audit_unresolved": audit_unresolved,
        "confirmation": confirmation,
        "constraint_warning": constraint_warning,
        "verdict_reliability": reliability,
        "run_variance_reference": RUN_VARIANCE_REFERENCE,
        "evidence_trail": trail,
        "pilot_plan": suggested_pilot(winner, win_rx, personas),
        "deltas": {
            "paired_n": paired["paired_n"] if has_paired_comparison else 0,
            "paired_delta": paired["paired_delta"] if has_paired_comparison else None,
            "paired_ci_low": paired["paired_ci_low"] if has_paired_comparison else None,
            "paired_ci_high": paired["paired_ci_high"] if has_paired_comparison else None,
            "paired_customer_sentiment_delta": paired["customer_sentiment_delta"] if has_paired_comparison else None,
            "paired_investor_sentiment_delta": paired["investor_sentiment_delta"] if has_paired_comparison else None,
            "min_effect_points": min_effect_points,
            "alignment_delta": align_delta,
            "improved_beyond_noise": improved_beyond_noise,
            "customer_nps_style_delta": round(win_cust.get("nps_style_score", 0.0) - r0_cust.get("nps_style_score", 0.0), 2),
            "customer_churn_delta_pct": round(win_cust.get("churn_or_sell_risk_pct", 0.0) - r0_cust.get("churn_or_sell_risk_pct", 0.0), 2),
            "investor_sentiment_delta": round(win_inv.get("weighted_sentiment", 0.0) - r0_inv.get("weighted_sentiment", 0.0), 3),
            "improved": paired["paired_delta"] > 0 if paired["paired_n"] > 0 else align_delta > 0,
        },
    }
