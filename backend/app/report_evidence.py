"""Build report evidence and proposed pilot design from the saved synthetic reactions."""

from typing import Any

from app.schemas import Persona, PersonaReaction, RecordedObjection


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
