"""Tests for second hardening pass (Items 1-3: confirmation isolation/audit/reservation, hard deadline, BudgetExceeded propagation)."""

from __future__ import annotations

import time
import uuid
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import BaseModel

import app.main as main_mod
from app.agents.orchestrator import build_tool_registry, event_bus, execute_run
from app.agents.panels import simulate_panel_batches
from app.agents.skeptic import audit_reactions
from app.agents.strategist import verify_constraint_satisfaction
from app.config import Settings
from app.db import get_db
from app.main import MAX_SERVER_RUNS_PER_IP_HOUR, app
from app.providers.budget import BudgetExceeded, BudgetManager
from app.providers.llm import BYOKKeys, LLMCallResult, LLMRouter
from app.providers.rate_limiter import AsyncTokenBucket, retry_with_backoff
from app.schemas import (
    CompanyProfile,
    CreateRunRequest,
    FinancialBaseline,
    Persona,
    PersonaArchetype,
    PersonaArchetypeList,
    PersonaReaction,
    PersonaReactionBatch,
    SkepticCritique,
    StrategyProposals,
    StrategyVariant,
)


class _Dummy(BaseModel):
    ok: bool


class _Transient503(Exception):
    status_code = 503


@pytest.mark.asyncio
async def test_hard_deadline_caps_total_elapsed_and_limiter_wait(monkeypatch) -> None:
    # 1. Provider always raising transient 503 cannot push elapsed beyond ~1s when budget remaining is 0.35s
    budget = BudgetManager(max_calls=10, max_duration_sec=0.35)
    router = LLMRouter(keys=BYOKKeys(gemini_api_key="AIzaTestKey1234567890"), budget=budget)

    async def always_503(**kwargs: Any) -> LLMCallResult:
        raise _Transient503("Service unavailable")

    monkeypatch.setattr(router, "_call_gemini", always_503)

    t0 = time.monotonic()
    with pytest.raises((_Transient503, TimeoutError, BudgetExceeded)):
        await router.generate_structured(
            system_prompt="s", user_prompt="u", response_model=_Dummy, preferred_provider="gemini"
        )
    elapsed = time.monotonic() - t0
    assert elapsed < 1.0

    # 2. retry_with_backoff respects overall deadline across attempts + backoff sleeps
    t1 = time.monotonic()
    with pytest.raises((_Transient503, TimeoutError)):
        await retry_with_backoff(
            lambda: always_503(),
            max_retries=5,
            base_delay=2.0,
            timeout_sec=5.0,
            total_timeout_sec=0.25,
        )
    assert (time.monotonic() - t1) < 0.7

    # 3. Token bucket raises BudgetExceeded instead of sleeping past remaining budget
    bucket = AsyncTokenBucket(rate_per_minute=6, capacity=1)  # 10s per token
    await bucket.acquire(max_wait_sec=1.0)
    with pytest.raises(BudgetExceeded):
        await bucket.acquire(max_wait_sec=0.2)


@pytest.mark.asyncio
async def test_budget_exceeded_propagates_from_panels_skeptic_and_strategist() -> None:
    personas = [
        Persona(
            id=f"c-{i}", panel_type="customer", archetype_name="Core",
            name=f"U{i}", role_or_segment="User", age_or_aum="30", income_or_horizon="$80k",
        )
        for i in range(4)
    ]

    class BudgetFailLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager(max_calls=10)

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            raise BudgetExceeded("hard time limit reached")

    llm = BudgetFailLLM()

    # 1. simulate_panel_batches re-raises BudgetExceeded (never converts to RuntimeError)
    with pytest.raises(BudgetExceeded):
        await simulate_panel_batches(
            run_id="r-be", round_num=0, panel_type="customer", personas=personas,
            company_profile=CompanyProfile(company_name="Co"),
            baseline=FinancialBaseline(), strategy_text="Plan",
            llm=llm, tools=build_tool_registry(),  # type: ignore[arg-type]
            emit_event=lambda e, d: _noop(), persist_step=lambda s: _noop(),
        )

    # 2. skeptic.audit_reactions re-raises BudgetExceeded on borderline/zero-neutral LLM call
    distinct_reasons = [
        "Pricing seems reasonable compared to legacy SaaS competitors.",
        "Team seats and permissions unlock real daily workflow savings.",
        "Customer support response times improved markedly this year.",
        "API webhook reliability matters more than minor sticker shifts.",
        "Dashboard exports save our finance team two hours weekly.",
        "Integration with Slack keeps our engineering alerts centralized.",
    ]
    rx = [
        PersonaReaction(
            persona_id=f"c-{i}", panel_type="customer",
            sentiment_score=0.75 if i < 4 else 0.35,  # 4/6=0.67 extreme, 0 neutral -> passes Python rules, triggers LLM
            sentiment_label="positive", action_intent="adopt_or_buy",
            reasoning=distinct_reasons[i],
        )
        for i in range(6)
    ]
    with pytest.raises(BudgetExceeded):
        await audit_reactions(rx, FinancialBaseline(), panel_type="customer", llm=llm, use_llm_critique=True)  # type: ignore[arg-type]

    # 3. strategist.verify_constraint_satisfaction re-raises BudgetExceeded
    v = StrategyVariant(id="v1", round_num=0, label="R0", strategy_text="Maintain 65% gross margin.")
    with pytest.raises(BudgetExceeded):
        await verify_constraint_satisfaction(variant=v, user_constraint="gross margin above 60%", llm=llm)  # type: ignore[arg-type]


@pytest.mark.asyncio
async def test_mid_round1_budget_exceeded_completes_partially_not_failed(tmp_path) -> None:
    db = get_db(str(tmp_path / "mid_r1_budget.db"))
    await db.init()

    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])

    class MidRound1CutoffLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager(max_calls=48)
            self.r1_panel_called = False

        async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            self.budget.record(50)
            name = response_model.__name__
            if name == "CompanyProfile":
                return LLMCallResult(data=CompanyProfile(company_name="Co"), provider="mock", model="m", tokens_used=20)
            if name == "PersonaArchetypeList":
                return LLMCallResult(
                    data=PersonaArchetypeList(
                        archetypes=[PersonaArchetype(archetype_name="Core", panel_type="customer", share_pct=100, description="U")]
                    ),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "PersonaReactionBatch":
                if "Round 1" in user_prompt:
                    self.r1_panel_called = True
                    self.budget.partial = True
                    raise BudgetExceeded("Time cutoff mid Round 1")
                ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="customer", sentiment_score=-0.35,
                                sentiment_label="negative", action_intent="churn_or_sell", reasoning=f"Pricey {idx}",
                            )
                            for idx, pid in enumerate(ids)
                        ]
                    ),
                    provider="mock", model="m", tokens_used=30,
                )
            if name == "StrategyProposals":
                return LLMCallResult(
                    data=StrategyProposals(variants=[{"label": "V1", "strategy_text": "Discount annual", "rationale": "r"}]),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "SkepticCritique":
                return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=10)
            raise AssertionError(name)

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(company_name="Co", mode="customer", scenario_text="Raise $5", population_size=12, max_rounds=2)
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Raise $5', 'running')", (run_id,))

    llm = MidRound1CutoffLLM()
    out = await execute_run(run_id=run_id, req=req, keys=BYOKKeys(), db=db, llm_override=llm, tools_override=tools)  # type: ignore[arg-type]
    assert llm.r1_panel_called is True
    assert out["budget"]["partial"] is True
    assert out["winner"] is not None
    assert out["winner"].round_num == 0

    row = await db.fetchone("SELECT status FROM runs WHERE id = ?", (run_id,))
    assert row is not None and row["status"] == "completed"  # Never "failed"!


@pytest.mark.asyncio
async def test_confirmation_runs_skeptic_and_recovers_cleanly_from_budget_exceeded(tmp_path) -> None:
    db = get_db(str(tmp_path / "conf_cutoff.db"))
    await db.init()

    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])

    class ConfCutoffLLM:
        def __init__(self, run_id_ref: str, fail_in_confirmation: bool) -> None:
            self.budget = BudgetManager(max_calls=48)
            self.run_id_ref = run_id_ref
            self.fail_in_confirmation = fail_in_confirmation

        async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            self.budget.record(40)
            name = response_model.__name__
            if name == "CompanyProfile":
                return LLMCallResult(data=CompanyProfile(company_name="Co"), provider="mock", model="m", tokens_used=20)
            if name == "PersonaArchetypeList":
                return LLMCallResult(
                    data=PersonaArchetypeList(
                        archetypes=[PersonaArchetype(archetype_name="Core", panel_type="customer", share_pct=100, description="U")]
                    ),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "PersonaReactionBatch":
                in_confirmation = any(
                    e["event"] == "agent_started" and e["data"].get("agent") == "ConfirmationPass"
                    for e in event_bus._history.get(self.run_id_ref, [])
                )
                if self.fail_in_confirmation and in_confirmation:
                    raise BudgetExceeded("Cutoff inside confirmation")
                ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
                reasons = [
                    "Pricing fits our small team budget reasonably well.",
                    "Too costly for occasional personal projects right now.",
                    "API features justify the tier jump for power users.",
                    "Support quality keeps us from switching away.",
                    "Competitors offer fewer integrations at this price.",
                    "Annual billing works fine for our procurement cycle.",
                    "Not sure I need the extra seats yet.",
                    "Workflow automation saves hours every sprint.",
                ]
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="customer",
                                sentiment_score=0.75 if idx % 3 == 0 else (-0.75 if idx % 3 == 1 else 0.35),
                                sentiment_label="positive" if idx % 3 != 1 else "negative",
                                action_intent="adopt_or_buy" if idx % 3 != 1 else "churn_or_sell",
                                reasoning=f"{reasons[idx % len(reasons)]} ({pid[:6]})",
                            )
                            for idx, pid in enumerate(ids)
                        ]
                    ),
                    provider="mock", model="m", tokens_used=30,
                )
            if name == "SkepticCritique":
                return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=10)
            raise AssertionError(name)

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    # A. Confirmation cutoff stays on normal completion path (partial=False, confirmation=None, warning emitted)
    r_cut = str(uuid.uuid4())
    req = CreateRunRequest(company_name="Co", mode="customer", scenario_text="Raise $5", population_size=12, max_rounds=1)
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Raise $5', 'running')", (r_cut,))
    out_cut = await execute_run(run_id=r_cut, req=req, keys=BYOKKeys(), db=db, llm_override=ConfCutoffLLM(r_cut, fail_in_confirmation=True), tools_override=tools)  # type: ignore[arg-type]
    assert out_cut["confirmation"] is None
    assert out_cut["budget"]["partial"] is False  # Never routed into partial-completion handler!
    events_cut = event_bus._history.get(r_cut, [])
    assert any(e["event"] == "warning" and e["data"].get("agent") == "ConfirmationPass" for e in events_cut)

    # B. Confirmation succeeds and invokes Skeptic on confirmation pass too
    r_ok = str(uuid.uuid4())
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Raise $5', 'running')", (r_ok,))
    out_ok = await execute_run(run_id=r_ok, req=req, keys=BYOKKeys(), db=db, llm_override=ConfCutoffLLM(r_ok, fail_in_confirmation=False), tools_override=tools)  # type: ignore[arg-type]
    assert out_ok["confirmation"] is not None
    crit_events = [e["data"] for e in event_bus._history.get(r_ok, []) if e["event"] == "critique"]
    assert any("[Confirmation]" in c.get("variant", "") for c in crit_events)


    # C. Large population (40 personas) reserves budget BEFORE revision rounds so confirmation still fits!
    r_res = str(uuid.uuid4())
    req_large = CreateRunRequest(company_name="Co", mode="customer", scenario_text="Raise $5", population_size=40, max_rounds=2)
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Raise $5', 'running')", (r_res,))
    llm_large = ConfCutoffLLM(r_res, fail_in_confirmation=False)
    # 40 customers -> ceil(40/8)=5 batch calls + 1 skeptic = 6 calls/eval; confirm_reserve=12
    # Set max_calls=20: Round 0 uses ~7 calls -> remaining 13 < (12 + 6 + 1), so Round 1 stops early and Confirmation runs!
    llm_large.budget = BudgetManager(max_calls=20)
    out_res = await execute_run(run_id=r_res, req=req_large, keys=BYOKKeys(), db=db, llm_override=llm_large, tools_override=tools)  # type: ignore[arg-type]
    assert len(out_res["variants"]) == 1  # Revision loop stopped early to reserve confirmation budget
    assert out_res["confirmation"] is not None  # Confirmation pass ran cleanly!


@pytest.mark.asyncio
async def test_spoofed_leftmost_xff_does_not_bypass_rate_limit(tmp_path, monkeypatch) -> None:
    db = get_db(str(tmp_path / "xff_spoof.db"))
    await db.init()

    orig_get_db = main_mod.get_db
    orig_exec = main_mod.execute_run
    main_mod.get_db = lambda: db
    main_mod._IP_RUN_TIMESTAMPS.clear()
    monkeypatch.setattr(main_mod, "get_settings", lambda: Settings(trust_proxy_headers=True, trusted_proxy_hops=1))

    async def noop_exec(*, run_id: str, **kwargs: Any) -> dict[str, Any]:
        await db.execute("UPDATE runs SET status = 'completed' WHERE id = ?", (run_id,))
        return {}

    main_mod.execute_run = noop_exec  # type: ignore[assignment]
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            for i in range(MAX_SERVER_RUNS_PER_IP_HOUR):
                # Attacker rotates the leftmost IP on every request, while proxy appends real IP 203.0.113.50 on the right
                r = await client.post(
                    "/api/runs",
                    headers={"X-Forwarded-For": f"10.10.10.{i + 1}, 203.0.113.50"},
                    json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
                )
                assert r.status_code == 200
                await _yield_loop()

            # 11th request with a fresh spoofed leftmost IP MUST still hit 429 on 203.0.113.50!
            r_429 = await client.post(
                "/api/runs",
                headers={"X-Forwarded-For": "8.8.8.8, 203.0.113.50"},
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_429.status_code == 429
    finally:
        main_mod.get_db = orig_get_db
        main_mod.execute_run = orig_exec  # type: ignore[assignment]
        main_mod._IP_RUN_TIMESTAMPS.clear()
        main_mod._ACTIVE_TASKS.clear()


@pytest.mark.asyncio
async def test_unverified_winner_constraint_warning_surfaces_in_compare_and_export(tmp_path) -> None:
    db = get_db(str(tmp_path / "unverified_warn.db"))
    await db.init()

    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])

    class UnverifiedConstraintLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager(max_calls=30)

        async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            self.budget.record(30)
            name = response_model.__name__
            if name == "CompanyProfile":
                return LLMCallResult(data=CompanyProfile(company_name="Co"), provider="mock", model="m", tokens_used=20)
            if name == "PersonaArchetypeList":
                return LLMCallResult(
                    data=PersonaArchetypeList(
                        archetypes=[PersonaArchetype(archetype_name="Core", panel_type="customer", share_pct=100, description="U")]
                    ),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "PersonaReactionBatch":
                ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="customer", sentiment_score=0.1,
                                sentiment_label="neutral", action_intent="hold_or_indifferent", reasoning=f"Okay {idx}",
                            )
                            for idx, pid in enumerate(ids)
                        ]
                    ),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "ConstraintCheckResult":
                raise RuntimeError("Constraint judge failed")
            if name == "SkepticCritique":
                return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=10)
            raise AssertionError(name)

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(
        company_name="Co", mode="customer", scenario_text="Raise $5",
        user_constraint="gross margin above 60%", population_size=12, max_rounds=1, use_skeptic=False,
    )
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Raise $5', 'running')", (run_id,))

    out = await execute_run(run_id=run_id, req=req, keys=BYOKKeys(), db=db, llm_override=UnverifiedConstraintLLM(), tools_override=tools)  # type: ignore[arg-type]
    assert out["winner"].constraint_status == "unverified"
    assert out["constraint_warning"] == "Winner's constraint could not be verified"

    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            cmp_r = await client.get(f"/api/runs/{run_id}/compare")
            assert cmp_r.json()["constraint_warning"] == "Winner's constraint could not be verified"
            exp_r = await client.get(f"/api/runs/{run_id}/export")
            assert "Winner's constraint could not be verified" in exp_r.text
    finally:
        main_mod.get_db = orig_get_db


async def _yield_loop() -> None:
    import asyncio
    await asyncio.sleep(0)


async def _noop() -> None:
    return None
