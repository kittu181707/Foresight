"""Hardening tests for rate limiter, time budget, Skeptic, ID mapping, single-panel labels, constraints, Researcher, PersonaArchitect, and SSE/POST endpoints."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import BaseModel, ValidationError

import app.main as main_mod
from app.agents.analyst import compute_alignment_score, compute_panel_metrics
from app.agents.orchestrator import RunEventBus, build_tool_registry
from app.agents.panels import simulate_panel_batches
from app.agents.persona_architect import run_persona_architect
from app.agents.researcher import run_researcher
from app.agents.skeptic import audit_reactions
from app.agents.strategist import select_winning_variant, verify_constraint_satisfaction
from app.db import get_db
from app.main import app
from app.providers.budget import BudgetManager
from app.providers.llm import LLMCallResult
from app.providers.rate_limiter import AsyncTokenBucket, retry_with_backoff
from app.schemas import (
    AlignmentScore,
    CompanyProfile,
    FinancialBaseline,
    PanelMetrics,
    Persona,
    PersonaArchetype,
    PersonaArchetypeList,
    PersonaReaction,
    PersonaReactionBatch,
    StrategyVariant,
)


class _StrictModel(BaseModel):
    x: int


@pytest.mark.asyncio
async def test_retry_skips_validation_errors_and_retries_timeouts() -> None:
    val_calls = 0

    async def fail_validation() -> None:
        nonlocal val_calls
        val_calls += 1
        _StrictModel.model_validate({"x": "not_an_int"})

    with pytest.raises(ValidationError):
        await retry_with_backoff(fail_validation, max_retries=3, base_delay=0.01)
    assert val_calls == 1  # Never retried permanent validation error!

    timeout_calls = 0

    async def fail_then_ok() -> str:
        nonlocal timeout_calls
        timeout_calls += 1
        if timeout_calls < 2:
            raise asyncio.TimeoutError("transient")
        return "ok"

    res = await retry_with_backoff(fail_then_ok, max_retries=3, base_delay=0.01)
    assert res == "ok"
    assert timeout_calls == 2


@pytest.mark.asyncio
async def test_token_bucket_rate_limit_and_time_budget() -> None:
    bucket = AsyncTokenBucket(rate_per_minute=60, capacity=1)
    w1 = await bucket.acquire()
    assert w1 == 0.0
    t0 = time.monotonic()
    w2 = await bucket.acquire()
    assert w2 > 0.0
    assert (time.monotonic() - t0) >= 0.4

    budget = BudgetManager(max_calls=10, max_duration_sec=0.05)
    assert budget.has_budget(min_calls=1, min_seconds=0.01) is True
    await asyncio.sleep(0.06)
    assert budget.has_budget(min_calls=1, min_seconds=0.01) is False


def test_single_panel_quadrant_labels_and_bootstrap_spread() -> None:
    personas = [
        Persona(
            id=f"c-{i}", panel_type="customer", archetype_name="Core",
            name=f"U{i}", role_or_segment="User", age_or_aum="30",
            income_or_horizon="$70k",
        )
        for i in range(6)
    ]
    rx = [
        PersonaReaction(
            persona_id=f"c-{i}", panel_type="customer",
            sentiment_score=-0.6 if i < 4 else -0.1,
            sentiment_label="negative" if i < 4 else "neutral",
            action_intent="churn_or_sell" if i < 4 else "hold_or_indifferent",
            reasoning=f"Too pricey {i}",
        )
        for i in range(6)
    ]
    cust_m = compute_panel_metrics(rx, personas, "customer")
    align = compute_alignment_score(cust_m, None, reactions=rx, personas=personas)
    assert align.quadrant == "Customer At Risk"
    assert "Wall Street" not in align.quadrant
    assert align.ci_95_low <= align.combined_alignment_score <= align.ci_95_high


@pytest.mark.asyncio
async def test_panel_strict_id_mapping_and_missing_retry() -> None:
    personas = [
        Persona(
            id="p-1", panel_type="customer", archetype_name="Core",
            name="A", role_or_segment="User", age_or_aum="25", income_or_horizon="$50k",
        ),
        Persona(
            id="p-2", panel_type="customer", archetype_name="Core",
            name="B", role_or_segment="User", age_or_aum="35", income_or_horizon="$90k",
        ),
    ]

    class PartialIDLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()
            self.calls = 0

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            self.calls += 1
            if self.calls == 1:
                # Returns 1 valid ID + 1 unknown ID (must NOT remap unknown ID to p-2!)
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id="p-1", panel_type="customer", sentiment_score=0.1,
                                sentiment_label="neutral", action_intent="hold_or_indifferent", reasoning="Okay",
                            ),
                            PersonaReaction(
                                persona_id="hallucinated-999", panel_type="customer", sentiment_score=-0.9,
                                sentiment_label="negative", action_intent="churn_or_sell", reasoning="Bad",
                            ),
                        ]
                    ),
                    provider="mock", model="m", tokens_used=50,
                )
            return LLMCallResult(
                data=PersonaReactionBatch(
                    reactions=[
                        PersonaReaction(
                            persona_id="p-2", panel_type="customer", sentiment_score=-0.4,
                            sentiment_label="negative", action_intent="churn_or_sell", reasoning="Expensive",
                        )
                    ]
                ),
                provider="mock", model="m", tokens_used=40,
            )

    events: list[tuple[str, dict]] = []
    out = await simulate_panel_batches(
        run_id="r1", round_num=0, panel_type="customer", personas=personas,
        company_profile=CompanyProfile(company_name="TestCo"),
        baseline=FinancialBaseline(), strategy_text="Raise $5",
        llm=PartialIDLLM(), tools=build_tool_registry(),  # type: ignore[arg-type]
        emit_event=lambda e, d: _async_append(events, (e, d)),
        persist_step=lambda s: _noop(),
    )
    assert {r.persona_id for r in out} == {"p-1", "p-2"}
    assert any(e == "warning" for e, _ in events)


@pytest.mark.asyncio
async def test_per_panel_skeptic_isolates_panels() -> None:
    baseline = FinancialBaseline(ticker="ACME", pe_ratio=35.0)
    mixed = [
        PersonaReaction(
            persona_id="c-1", panel_type="customer", sentiment_score=0.1,
            sentiment_label="neutral", action_intent="hold_or_indifferent", reasoning="Fine",
        ),
        PersonaReaction(
            persona_id="i-1", panel_type="investor", sentiment_score=0.5,
            sentiment_label="positive", action_intent="adopt_or_buy",
            cited_metrics=[], reasoning="Looks solid",
        ),
    ]
    cust_crit = await audit_reactions(mixed, baseline, panel_type="customer", use_llm_critique=False)
    inv_crit = await audit_reactions(mixed, baseline, panel_type="investor", use_llm_critique=False)
    assert cust_crit.passed is True
    assert inv_crit.passed is False
    assert inv_crit.rejected_persona_ids == ["i-1"]


@pytest.mark.asyncio
async def test_constraint_enforcement_filters_violating_winner() -> None:
    v_bad = StrategyVariant(
        id="v1", round_num=1, label="Ad Tier",
        strategy_text="Introduce an ad-supported $7 tier alongside $15 Pro.",
        alignment=AlignmentScore(combined_alignment_score=50.0, quadrant="Win-Win", verdict="Proceed", summary="high"),
    )
    v_good = StrategyVariant(
        id="v2", round_num=1, label="Annual Discount",
        strategy_text="Offer 15% annual lock-in discount on Pro tier.",
        alignment=AlignmentScore(combined_alignment_score=25.0, quadrant="Win-Win", verdict="Proceed", summary="good"),
    )
    v_bad = await verify_constraint_satisfaction(variant=v_bad, user_constraint="no ad tier", llm=None)
    v_good = await verify_constraint_satisfaction(variant=v_good, user_constraint="no ad tier", llm=None)
    assert v_bad.constraint_status == "violated"
    assert v_good.constraint_status == "unverified"  # Fail closed when LLM did not run

    winner = select_winning_variant([v_bad, v_good])
    assert winner.id == "v2"


@pytest.mark.asyncio
async def test_researcher_backtest_guard_and_persona_blindness(tmp_path) -> None:
    db = get_db(str(tmp_path / "r.db"))
    await db.init()
    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])
    tools.register("fetch_fundamentals", lambda ticker, as_of_date=None: FinancialBaseline(ticker=ticker, as_of_date=as_of_date, history_days=10, is_short_history=True, short_history_note="Short history"))

    seen_prompts: list[str] = []

    class CaptureLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()

        async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            seen_prompts.append(user_prompt)
            if response_model.__name__ == "CompanyProfile":
                return LLMCallResult(data=CompanyProfile(company_name="Netflix", ticker="NFLX"), provider="mock", model="m", tokens_used=10)
            return LLMCallResult(
                data=PersonaArchetypeList(
                    archetypes=[
                        PersonaArchetype(archetype_name="Solo", panel_type="customer", share_pct=100, description="Solo user")
                    ]
                ),
                provider="mock", model="m", tokens_used=10,
            )

    events: list[tuple[str, dict]] = []
    profile, baseline = await run_researcher(
        run_id="r-bt", company_name="Netflix", ticker="NFLX", pasted_context="",
        as_of_date="2023-05-01", llm=CaptureLLM(), tools=tools, db=db,  # type: ignore[arg-type]
        emit_event=lambda e, d: _async_append(events, (e, d)), persist_step=lambda s: _noop(),
    )
    assert baseline.as_of_date == "2023-05-01"
    assert "Historical cutoff date is 2023-05-01" in seen_prompts[0]
    assert sum(1 for e, _ in events if e == "warning") == 2  # empty web_search + short_history warning

    seen_prompts.clear()
    await run_persona_architect(
        company_profile=profile, mode="customer", population_size=6,
        blind_personas=True, scenario_text="SECRET_SCENARIO_TOKEN",
        llm=CaptureLLM(), db=db,  # type: ignore[arg-type]
    )
    assert "SECRET_SCENARIO_TOKEN" not in seen_prompts[0]

    seen_prompts.clear()
    await run_persona_architect(
        company_profile=profile, mode="customer", population_size=6,
        blind_personas=False, scenario_text="SECRET_SCENARIO_TOKEN",
        llm=CaptureLLM(), db=db,  # type: ignore[arg-type]
    )
    assert "SECRET_SCENARIO_TOKEN" in seen_prompts[0]


@pytest.mark.asyncio
async def test_bounded_event_bus_and_sse_post_endpoints(tmp_path) -> None:
    bus = RunEventBus(max_runs=2, ttl_after_done_sec=10.0)
    await bus.publish("r1", "agent_started", {"a": 1})
    await bus.publish("r2", "agent_started", {"a": 2})
    await bus.publish("r3", "agent_started", {"a": 3})
    assert "r1" not in bus._history
    assert set(bus._history.keys()) == {"r2", "r3"}

    db = get_db(str(tmp_path / "api.db"))
    await db.init()
    orig_get_db = main_mod.get_db
    orig_exec = main_mod.execute_run
    main_mod.get_db = lambda: db
    main_mod._IP_RUN_TIMESTAMPS.clear()

    async def fake_execute_run(*, run_id: str, **kwargs: Any) -> dict[str, Any]:
        await main_mod.event_bus.publish(run_id, "agent_started", {"agent": "Researcher", "round": 0})
        await main_mod.event_bus.publish(run_id, "complete", {"run_id": run_id})
        await db.execute("UPDATE runs SET status = 'completed' WHERE id = ?", (run_id,))
        return {}

    main_mod.execute_run = fake_execute_run  # type: ignore[assignment]
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/runs",
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 pricing", "population_size": 12},
            )
            assert resp.status_code == 200
            run_id = resp.json()["run_id"]
            await asyncio.sleep(0.05)

            async with client.stream("GET", f"/api/runs/{run_id}/stream") as stream_resp:
                assert stream_resp.status_code == 200
                body = (await stream_resp.aread()).decode()
                assert "event: agent_started" in body
                assert "event: complete" in body

            # Test concurrency cap 429
            dummy_task = asyncio.create_task(asyncio.sleep(1.0))
            main_mod._ACTIVE_TASKS.update({dummy_task, asyncio.create_task(asyncio.sleep(1.0)), asyncio.create_task(asyncio.sleep(1.0))})
            try:
                busy_resp = await client.post(
                    "/api/runs",
                    json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 pricing", "population_size": 12},
                )
                assert busy_resp.status_code == 429
            finally:
                for t in list(main_mod._ACTIVE_TASKS):
                    t.cancel()
                main_mod._ACTIVE_TASKS.clear()
    finally:
        main_mod.get_db = orig_get_db
        main_mod.execute_run = orig_exec  # type: ignore[assignment]


async def _async_append(lst: list, item: Any) -> None:
    lst.append(item)


async def _noop() -> None:
    return None
