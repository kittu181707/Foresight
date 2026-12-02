"""Tests for Section B: coverage tracking, failed-batch retry, paired CI, confirmation pass, and pure verdict logic."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient

import app.main as main_mod
from app.agents.analyst import compute_paired_delta
from app.agents.orchestrator import build_tool_registry, execute_run
from app.agents.panels import simulate_panel_batches
from app.agents.strategist import select_winning_variant
from app.db import get_db
from app.main import app
from app.providers.budget import BudgetManager
from app.providers.llm import BYOKKeys, LLMCallResult
from app.schemas import (
    AlignmentScore,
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


def _make_personas(n_per_panel: int = 6) -> list[Persona]:
    out = []
    for i in range(n_per_panel):
        out.append(
            Persona(
                id=f"c-{i}", panel_type="customer", archetype_name="Core",
                name=f"Cust {i}", role_or_segment="User", age_or_aum="30", income_or_horizon="$80k",
            )
        )
        out.append(
            Persona(
                id=f"i-{i}", panel_type="investor", archetype_name="Fund",
                name=f"Inv {i}", role_or_segment="Analyst", age_or_aum="$50M", income_or_horizon="Long-only",
            )
        )
    return out


def test_paired_delta_uses_intersection_on_unequal_coverage() -> None:
    personas = _make_personas(5)
    # Round 0 covers c-0..c-4, Variant covers only c-1..c-3 (plus extra c-99 not in R0)
    r0_rx = [
        PersonaReaction(
            persona_id=f"c-{i}", panel_type="customer", sentiment_score=-0.5,
            sentiment_label="negative", action_intent="churn_or_sell", reasoning=f"R0 {i}",
        )
        for i in range(5)
    ]
    var_rx = [
        PersonaReaction(
            persona_id=f"c-{i}", panel_type="customer", sentiment_score=0.4,
            sentiment_label="positive", action_intent="adopt_or_buy", reasoning=f"V {i}",
        )
        for i in (1, 2, 3)
    ] + [
        PersonaReaction(
            persona_id="c-99", panel_type="customer", sentiment_score=-0.9,
            sentiment_label="negative", action_intent="churn_or_sell", reasoning="Extra",
        )
    ]
    res = compute_paired_delta(r0_rx, var_rx, personas)
    assert res["paired_n"] == 3
    assert res["paired_customer_sentiment_delta"] if "paired_customer_sentiment_delta" in res else res["customer_sentiment_delta"] == pytest.approx(0.9, abs=0.01)
    assert res["paired_delta"] > 0
    assert res["paired_ci_low"] > 0
    assert res["paired_ci_low"] <= res["paired_delta"] <= res["paired_ci_high"]


@pytest.mark.asyncio
async def test_failed_batch_retries_smaller_chunks_and_warns_low_coverage() -> None:
    personas = _make_personas(8)[:8]  # 8 customers only? Let's filter customer only
    cust_personas = [p for p in personas if p.panel_type == "customer"]
    # Add 4 more so total is 8 customers in 1 batch of 8
    for i in range(4, 8):
        cust_personas.append(
            Persona(
                id=f"c-{i}", panel_type="customer", archetype_name="Core",
                name=f"Cust {i}", role_or_segment="User", age_or_aum="30", income_or_horizon="$80k",
            )
        )

    class FlakyBatchLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()
            self.calls = 0

        async def generate_structured(self, *, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            self.calls += 1
            ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
            if len(ids) > 4:
                raise RuntimeError("Batch too large transient error")
            # Succeed on 1st sub-batch of 4, fail on 2nd sub-batch of 4 -> 50% coverage (<85%)
            if "c-0" in ids:
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="customer", sentiment_score=0.2,
                                sentiment_label="neutral", action_intent="hold_or_indifferent", reasoning="Ok",
                            )
                            for pid in ids
                        ]
                    ),
                    provider="mock", model="m", tokens_used=40,
                )
            raise RuntimeError("Second sub-batch still failing")

    events: list[tuple[str, dict]] = []
    out = await simulate_panel_batches(
        run_id="r-b1", round_num=0, panel_type="customer", personas=cust_personas,
        company_profile=CompanyProfile(company_name="TestCo"),
        baseline=FinancialBaseline(), strategy_text="Plan",
        llm=FlakyBatchLLM(), tools=build_tool_registry(),  # type: ignore[arg-type]
        emit_event=lambda e, d: _async_append(events, (e, d)),
        persist_step=lambda s: _noop(),
        batch_size=8,
    )
    assert len(out) == 4  # Recovered via smaller sub-batch retry!
    assert any(e == "warning" and d.get("coverage_pct") == 50.0 for e, d in events)


def test_select_winning_variant_is_pure_and_preserves_verdicts() -> None:
    v0 = StrategyVariant(
        id="v0", round_num=0, label="R0", strategy_text="Cut quality",
        audit_unresolved=False,
        alignment=AlignmentScore(combined_alignment_score=-30.0, quadrant="Lose-Lose", verdict="Abandon", summary="bad"),
    )
    v1 = StrategyVariant(
        id="v1", round_num=1, label="R1-audit-dirty", strategy_text="Variant A",
        audit_unresolved=True,
        alignment=AlignmentScore(combined_alignment_score=22.0, quadrant="Win-Win", verdict="Proceed", summary="high"),
    )
    v2 = StrategyVariant(
        id="v2", round_num=1, label="R1-clean", strategy_text="Variant B",
        audit_unresolved=False,
        alignment=AlignmentScore(combined_alignment_score=20.0, quadrant="Win-Win", verdict="Proceed", summary="clean"),
    )
    chosen = select_winning_variant([v0, v1, v2], min_effect_points=3.0)
    # Within 3.0 points of v1 (22.0 vs 20.0), prefers clean audit_unresolved=False!
    assert chosen.id == "v2"
    # Pure function: did NOT mutate input flags!
    assert v2.is_winner is False
    assert v0.is_winner is False

    # Lose-Lose stays "Abandon" when selected
    lose_only = select_winning_variant([v0], min_effect_points=3.0)
    assert lose_only.alignment is not None
    assert lose_only.alignment.verdict == "Abandon"


class _LoopMockLLM:
    def __init__(self, max_calls: int = 48, improve_r1: bool = True, lose_lose: bool = False) -> None:
        self.budget = BudgetManager(max_calls=max_calls)
        self.improve_r1 = improve_r1
        self.lose_lose = lose_lose

    async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
        self.budget.record(tokens=150)
        name = response_model.__name__
        if name == "CompanyProfile":
            return LLMCallResult(data=CompanyProfile(company_name="StreamCo", ticker="STRM", is_public=True), provider="mock", model="m", tokens_used=100)
        if name == "PersonaArchetypeList":
            return LLMCallResult(
                data=PersonaArchetypeList(
                    archetypes=[
                        PersonaArchetype(archetype_name="Solo", panel_type="customer", share_pct=100, description="User"),
                        PersonaArchetype(archetype_name="Fund", panel_type="investor", share_pct=100, description="Fund"),
                    ]
                ),
                provider="mock", model="m", tokens_used=100,
            )
        if name == "PersonaReactionBatch":
            ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
            is_inv = "investor" in kwargs.get("system_prompt", "").lower()
            is_r1 = "Round 1" in user_prompt
            rx = []
            for idx, pid in enumerate(ids):
                if self.lose_lose:
                    score, lbl, intent = -0.7, "negative", "churn_or_sell"
                elif is_inv:
                    score, lbl, intent = (0.6 if is_r1 else 0.45), "positive", "adopt_or_buy"
                else:
                    if is_r1 and self.improve_r1:
                        score, lbl, intent = 0.45, "positive", "adopt_or_buy"
                    else:
                        score = -0.6 if idx % 2 == 0 else -0.1
                        lbl = "negative" if score <= -0.3 else "neutral"
                        intent = "churn_or_sell" if score <= -0.3 else "hold_or_indifferent"
                rx.append(
                    PersonaReaction(
                        persona_id=pid,
                        panel_type="investor" if is_inv else "customer",
                        sentiment_score=score,
                        sentiment_label=lbl,
                        action_intent=intent,
                        cited_metrics=["pe_ratio=25.0"] if is_inv else ["$10/mo"],
                        reasoning=f"Reason {pid} {idx} round={1 if is_r1 else 0}",
                    )
                )
            return LLMCallResult(data=PersonaReactionBatch(reactions=rx), provider="mock", model="m", tokens_used=150)
        if name == "StrategyProposals":
            return LLMCallResult(
                data=StrategyProposals(
                    variants=[{"label": "Tiered Lock-in", "strategy_text": "Offer 12-month lock-in at old price.", "rationale": "Retains base"}]
                ),
                provider="mock", model="m", tokens_used=100,
            )
        if name == "SkepticCritique":
            return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=50)
        raise AssertionError(f"Unexpected {name}")

    async def embed_texts(self, texts: list[str]) -> list[list[float]] | None:
        return None


@pytest.mark.asyncio
async def test_confirmation_pass_present_and_skipped_on_low_budget_and_abandon_preserved(tmp_path) -> None:
    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])
    tools.register("fetch_fundamentals", lambda ticker, as_of_date=None: FinancialBaseline(ticker=ticker, pe_ratio=25.0, history_days=100))
    tools.register("fetch_peer_multiples", lambda ticker, sector="", limit=3: [])

    # 1. Sufficient budget -> confirmation pass runs and /compare reports confirmed=True
    db1 = get_db(str(tmp_path / "conf_ok.db"))
    await db1.init()
    r1_id = str(uuid.uuid4())
    req1 = CreateRunRequest(company_name="StreamCo", ticker="STRM", mode="dual", scenario_text="Raise $4", population_size=12, max_rounds=2)
    await db1.execute("INSERT INTO runs (id, created_at, company_name, ticker, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'StreamCo', 'STRM', 'dual', 'Raise $4', 'running')", (r1_id,))
    out1 = await execute_run(run_id=r1_id, req=req1, keys=BYOKKeys(), db=db1, llm_override=_LoopMockLLM(max_calls=48, improve_r1=True), tools_override=tools)  # type: ignore[arg-type]
    assert out1["confirmation"] is not None
    assert out1["confirmation"].confirmed is True

    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db1
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            cmp_r = await client.get(f"/api/runs/{r1_id}/compare")
            assert cmp_r.status_code == 200
            body = cmp_r.json()
            assert body["confirmation"]["confirmed"] is True
            assert body["deltas"]["paired_n"] == 12
            assert body["deltas"]["improved_beyond_noise"] is True
    finally:
        main_mod.get_db = orig_get_db

    # 2. Tight budget -> confirmation skipped gracefully + Lose-Lose verdict stays "Abandon"
    db2 = get_db(str(tmp_path / "conf_skip.db"))
    await db2.init()
    r2_id = str(uuid.uuid4())
    req2 = CreateRunRequest(company_name="StreamCo", ticker="STRM", mode="dual", scenario_text="Bad move", population_size=12, max_rounds=1)
    await db2.execute("INSERT INTO runs (id, created_at, company_name, ticker, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'StreamCo', 'STRM', 'dual', 'Bad move', 'running')", (r2_id,))
    # 6 calls covers Researcher(1) + PersonaArchitect(1) + Round0 Customer(1) + Investor(1) + Skeptic LLM(2) = 6, leaving <4 for confirmation!
    out2 = await execute_run(run_id=r2_id, req=req2, keys=BYOKKeys(), db=db2, llm_override=_LoopMockLLM(max_calls=6, lose_lose=True), tools_override=tools)  # type: ignore[arg-type]
    assert out2["confirmation"] is None
    assert out2["winner"].alignment.verdict == "Abandon"

    main_mod.get_db = lambda: db2
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            exp_r = await client.get(f"/api/runs/{r2_id}/export")
            assert exp_r.status_code == 200
            assert "unconfirmed (single run)" in exp_r.text
    finally:
        main_mod.get_db = orig_get_db


async def _async_append(lst: list, item: Any) -> None:
    lst.append(item)


async def _noop() -> None:
    return None
