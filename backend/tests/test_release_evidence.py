import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import app.main as api
from app.agents import orchestrator
from app.agents.strategist import propose_strategy_variants
from app.config import Settings
from app.db import get_db
from app.providers import circuit_breaker, llm
from app.report_evidence import observed_objections, suggested_pilot
from app.schemas import AlignmentScore, Citation, CompanyProfile, CreateRunRequest, FinancialBaseline, PersonaReaction, StrategyProposals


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
    settings = Settings(gemini_dev_api_key="fixture", groq_api_key="fixture", gemini_rpm_limit=60_000)
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    monkeypatch.setattr(llm, "_SERVER_CIRCUITS", {name: circuit_breaker.ProviderCircuit() for name in llm._SERVER_CIRCUITS})
    calls = []

    async def gemini(self, **kwargs):
        calls.append("gemini")
        raise ValueError("invalid provider response")

    async def groq(self, **kwargs):
        calls.append("groq")
        return llm.LLMCallResult(CompanyProfile(company_name="TestCo"), "groq", "fixture", 1)

    monkeypatch.setattr(llm.LLMRouter, "_call_gemini", gemini)
    monkeypatch.setattr(llm.LLMRouter, "_call_groq", groq)
    request = dict(system_prompt="system", user_prompt="user", response_model=CompanyProfile)
    for _ in range(4):
        assert (await llm.LLMRouter().generate_structured(**request)).provider == "groq"
    assert calls == ["gemini", "groq"] * 3 + ["groq"]
    await llm.LLMRouter(keys=llm.BYOKKeys(gemini_api_key="caller-fixture")).generate_structured(**request)
    assert calls[-2:] == ["gemini", "groq"]


@pytest.mark.asyncio
async def test_quota_exhaustion_fails_and_streams_the_exact_run_message(tmp_path, monkeypatch) -> None:
    db = get_db(str(tmp_path / "quota.db"))
    await db.init()
    run_id = "quota-run"
    req = CreateRunRequest(company_name="TestCo", scenario_text="Test a pricing change")
    await db.execute(
        "INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, ?, ?, ?, ?, 'running')",
        (run_id, "2026-12-04T00:00:00Z", req.company_name, req.mode, req.scenario_text),
    )

    class RateLimited(RuntimeError):
        status_code = 429
        body = {"details": [{"violations": [{"quotaMetric": "requests_per_day"}]}]}

    async def fail_provider(**kwargs):
        raise RateLimited("Quota exceeded")

    router = llm.LLMRouter(keys=llm.BYOKKeys(gemini_api_key="gemini-fixture", groq_api_key="groq-fixture"))
    monkeypatch.setattr(router, "_call_gemini", fail_provider)
    monkeypatch.setattr(router, "_call_groq", fail_provider)

    async def exhausted(**kwargs):
        await kwargs["llm"].generate_structured(system_prompt="Probe", user_prompt="Company", response_model=CompanyProfile)

    monkeypatch.setattr(orchestrator, "run_researcher", exhausted)
    try:
        with pytest.raises(llm.DailyQuotaReached):
            await orchestrator.execute_run(run_id=run_id, req=req, keys=llm.BYOKKeys(), db=db, llm_override=router)
        saved = await db.fetchone("SELECT status, error_message, budget_summary_json FROM runs WHERE id = ?", (run_id,))
        assert saved["status"] == "failed" and saved["error_message"] == llm.QUOTA_MESSAGE
        budget = json.loads(saved["budget_summary_json"])
        assert budget["calls_per_provider"] == {"gemini": 0, "groq": 0}
        assert budget["failover_count"] == 1
        assert budget["rate_limit_hits"] == 2
        events = orchestrator.event_bus._history[run_id]
        assert events[-1]["event"] == "error" and events[-1]["data"]["message"] == llm.QUOTA_MESSAGE
        assert not any(event["event"] == "complete" for event in events)
        monkeypatch.setattr(api, "get_db", lambda: db)
        for read_report in (api.compare_round0_vs_winner, api.export_markdown_brief):
            with pytest.raises(HTTPException) as blocked:
                await read_report(run_id)
            assert blocked.value.status_code == 409
    finally:
        orchestrator.event_bus._history.pop(run_id, None)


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


@pytest.mark.asyncio
async def test_strategist_compares_against_sourced_product_price_not_original_or_share_price() -> None:
    def offer(product, price):
        return Citation(title=f"{product} — Apple Store (U.S.)", url="https://www.apple.com/shop/buy-iphone/iphone-18-pro",
                        snippet=f"Starts at ${price} USD.")

    class Router:
        async def generate_structured(self, **kwargs):
            assert "iPhone 18 Pro — Apple Store (U.S.)" in kwargs["user_prompt"]
            assert "Starts at $1,199.00 USD." in kwargs["user_prompt"]
            assert "same market, currency, and billing period" in kwargs["system_prompt"]
            return SimpleNamespace(data=StrategyProposals(variants=[
                {"label": "Hold at $1,299", "strategy_text": "Hold the iPhone 18 Pro price at $1,299; keep the iPhone 18 Pro Max at $1,299."},
                {"label": "Keep current price", "strategy_text": "Maintain the iPhone 18 Pro price at $1,099."},
            ]))

    variants = await propose_strategy_variants(
        round_num=1, company_profile=CompanyProfile(company_name="Apple", product_pricing_sources=[
            offer("iPhone 18 Pro", "1,199.00"), offer("iPhone 18 Pro Max", "1,299.00"),
        ]), baseline=FinancialBaseline(current_price=240),
        current_strategy="Raise the iPhone 18 Pro price to $1,499", original_decision="Increase the iPhone 18 Pro price to $1,499",
        alignment=AlignmentScore(combined_alignment_score=-35, quadrant="Customer At Risk", verdict="Abandon", summary="Retention risk"),
        customer_metrics=None, investor_metrics=None, themes=[], user_constraint=None, llm=Router(),
    )
    assert variants[0].label == "Increase to $1,299"
    assert variants[0].strategy_text == "Increase the iPhone 18 Pro price to $1,299; keep the iPhone 18 Pro Max at $1,299."
    assert variants[1].strategy_text == "Decrease the iPhone 18 Pro price to $1,099."
    assert variants[1].label == "Price decrease"
