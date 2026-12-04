from types import SimpleNamespace

import pytest

from app.agents.strategist import propose_strategy_variants
from app.config import Settings
from app.providers import circuit_breaker, llm
from app.report_evidence import observed_objections, suggested_pilot
from app.schemas import AlignmentScore, CompanyProfile, FinancialBaseline, PersonaReaction, StrategyProposals


def test_provider_circuit_trips_and_probes_once(monkeypatch) -> None:
    now = [100.0]
    monkeypatch.setattr(circuit_breaker, "monotonic", lambda: now[0])
    breaker = circuit_breaker.ProviderCircuit()
    generation = breaker.acquire()
    assert generation is not None
    for _ in range(3):
        breaker.failed(generation)
    breaker.succeeded(generation)  # A late success can't close a newer circuit.
    assert breaker.acquire() is None
    now[0] = 159.99
    assert breaker.acquire() is None
    now[0] = 160.0
    probe = breaker.acquire()
    assert probe is not None and breaker.acquire() is None
    breaker.succeeded(probe)
    assert breaker.acquire() is not None and breaker.failures == 0


@pytest.mark.asyncio
async def test_routers_share_server_cooldown_without_inheriting_it_for_byok(monkeypatch) -> None:
    settings = Settings(primary_provider="bedrock", fallback_provider="gemini",
                        aws_bearer_token_bedrock="fixture", gemini_api_key="fixture")
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    monkeypatch.setattr(llm, "_SERVER_CIRCUITS", {name: circuit_breaker.ProviderCircuit() for name in llm._SERVER_CIRCUITS})
    calls = []

    async def bedrock(self, **kwargs):
        calls.append("bedrock")
        raise ValueError("invalid provider response")

    async def gemini(self, **kwargs):
        calls.append("gemini")
        return llm.LLMCallResult(CompanyProfile(company_name="TestCo"), "gemini", "fixture", 1)

    monkeypatch.setattr(llm.LLMRouter, "_call_bedrock", bedrock)
    monkeypatch.setattr(llm.LLMRouter, "_call_gemini", gemini)
    request = dict(system_prompt="system", user_prompt="user", response_model=CompanyProfile)
    for _ in range(4):
        assert (await llm.LLMRouter().generate_structured(**request)).provider == "gemini"
    assert calls == ["bedrock", "gemini"] * 3 + ["gemini"]
    await llm.LLMRouter(keys=llm.BYOKKeys(bedrock_api_key="caller-fixture")).generate_structured(**request)
    assert calls[-2:] == ["bedrock", "gemini"]


@pytest.mark.asyncio
async def test_revision_only_links_observed_objections_and_the_pilot_uses_saved_reactions() -> None:
    reaction = PersonaReaction(persona_id="p1", panel_type="customer", sentiment_score=-0.8,
                               sentiment_label="negative", action_intent="churn_or_sell",
                               reasoning="The price jump may make me cancel.")
    objections = observed_objections([reaction], [])

    class Router:
        async def generate_structured(self, **kwargs):
            assert reaction.reasoning in kwargs["user_prompt"]
            return SimpleNamespace(data=StrategyProposals(variants=[
                {"label": "Phased offer", "strategy_text": "Offer an opt-in trial.", "objection_id": "p1"},
                {"label": "Second option", "strategy_text": "Publish new pricing.", "objection_id": "not-observed"},
            ]))

    variants = await propose_strategy_variants(
        round_num=1, company_profile=CompanyProfile(company_name="TestCo"), baseline=FinancialBaseline(),
        current_strategy="Raise the price", alignment=AlignmentScore(combined_alignment_score=-35,
        quadrant="Customer At Risk", verdict="Abandon", summary="Retention risk"), customer_metrics=None,
        investor_metrics=None, themes=[], user_constraint=None, llm=Router(), source_variant_id="baseline",
        objections=objections,
    )
    assert variants[0].revision_evidence.source_variant_id == "baseline"
    assert variants[0].revision_evidence.objection.quote == reaction.reasoning
    assert variants[1].revision_evidence.objection is None
    pilot = suggested_pilot({"label": variants[0].label}, [reaction], [])
    assert pilot["basis"]["quote"] == reaction.reasoning
    assert 3 <= len(pilot["metrics"]) <= 4
    assert "2 percentage points" in pilot["stop_rule"]
    assert suggested_pilot({"label": "Missing reactions"}, [], []) is None
