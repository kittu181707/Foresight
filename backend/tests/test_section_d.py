"""Tests for Section D: Skeptic LLM triggers/warnings/audit_unresolved and tri-state fail-closed constraints."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient

import app.main as main_mod
from app.agents.orchestrator import build_tool_registry, event_bus, execute_run
from app.agents.skeptic import audit_reactions
from app.agents.strategist import ConstraintCheckResult, select_winning_variant, verify_constraint_satisfaction
from app.db import get_db
from app.main import app
from app.providers.budget import BudgetManager
from app.providers.llm import BYOKKeys, LLMCallResult
from app.schemas import (
    AlignmentScore,
    CompanyProfile,
    CreateRunRequest,
    FinancialBaseline,
    PersonaArchetype,
    PersonaArchetypeList,
    PersonaReaction,
    PersonaReactionBatch,
    SkepticCritique,
    StrategyProposals,
    StrategyVariant,
)


@pytest.mark.asyncio
async def test_skeptic_zero_neutrals_triggers_llm_and_emits_warning_on_error() -> None:
    # n=6 with polarization_ratio=0.50 (< 0.65) BUT neutral_count=0 -> MUST trigger LLM critique!
    distinct_reasons = [
        "Love the expanded API rate limits and onboarding speed.",
        "Team collaboration seats save us hours every sprint.",
        "Customer support turnaround improved noticeably last quarter.",
        "Pricing feels fair given workflow automation value.",
        "Integrations with Slack and Jira justify upgrading now.",
        "Analytics exports work smoothly for weekly executive reviews.",
    ]
    rx = [
        PersonaReaction(
            persona_id=f"c-{i}", panel_type="customer",
            sentiment_score=0.75 if i < 3 else 0.35,
            sentiment_label="positive", action_intent="adopt_or_buy",
            reasoning=distinct_reasons[i],
        )
        for i in range(6)
    ]

    class FailingCritiqueLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()
            self.called = False

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            self.called = True
            raise TimeoutError("critique timeout")

    llm = FailingCritiqueLLM()
    events: list[tuple[str, dict]] = []

    async def emit(ev: str, data: dict) -> None:
        events.append((ev, data))

    crit = await audit_reactions(
        rx, FinancialBaseline(), panel_type="customer",
        llm=llm, use_llm_critique=True, emit_event=emit, round_num=0,  # type: ignore[arg-type]
    )
    assert llm.called is True
    assert crit.passed is True
    assert "TimeoutError" in crit.summary
    assert any(e == "warning" and d.get("error_type") == "TimeoutError" for e, d in events)


@pytest.mark.asyncio
async def test_audit_unresolved_flow_surfaces_in_compare_and_export(tmp_path) -> None:
    db = get_db(str(tmp_path / "unresolved.db"))
    await db.init()

    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])
    tools.register("fetch_fundamentals", lambda ticker, as_of_date=None: FinancialBaseline(ticker=ticker, pe_ratio=42.0, history_days=120))
    tools.register("fetch_peer_multiples", lambda ticker, sector="", limit=3: [])

    class PersistentBadCitationLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager(max_calls=30)

        async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
            self.budget.record(100)
            name = response_model.__name__
            if name == "CompanyProfile":
                return LLMCallResult(data=CompanyProfile(company_name="BadCiteCo", ticker="BAD", is_public=True), provider="mock", model="m", tokens_used=50)
            if name == "PersonaArchetypeList":
                return LLMCallResult(
                    data=PersonaArchetypeList(
                        archetypes=[PersonaArchetype(archetype_name="Fund", panel_type="investor", share_pct=100, description="Fund")]
                    ),
                    provider="mock", model="m", tokens_used=50,
                )
            if name == "PersonaReactionBatch":
                ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
                # Always omit cited_metrics so re-audit ALSO fails -> audit_unresolved = True!
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="investor", sentiment_score=0.4,
                                sentiment_label="positive", action_intent="adopt_or_buy",
                                cited_metrics=[], reasoning=f"Bullish view {idx}",
                            )
                            for idx, pid in enumerate(ids)
                        ]
                    ),
                    provider="mock", model="m", tokens_used=80,
                )
            raise AssertionError(f"Unexpected {name}")

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(company_name="BadCiteCo", ticker="BAD", mode="investor", scenario_text="Buyback", population_size=12, max_rounds=1)
    await db.execute("INSERT INTO runs (id, created_at, company_name, ticker, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'BadCiteCo', 'BAD', 'investor', 'Buyback', 'running')", (run_id,))

    out = await execute_run(run_id=run_id, req=req, keys=BYOKKeys(), db=db, llm_override=PersistentBadCitationLLM(), tools_override=tools)  # type: ignore[arg-type]
    assert out["winner"].audit_unresolved is True

    crit_events = [e["data"] for e in event_bus._history.get(run_id, []) if e["event"] == "critique"]
    assert any(c.get("re_audit_passed") is False and c.get("audit_unresolved") is True for c in crit_events)

    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            cmp_r = await client.get(f"/api/runs/{run_id}/compare")
            assert cmp_r.status_code == 200
            assert cmp_r.json()["winner_audit_unresolved"] is True

            exp_r = await client.get(f"/api/runs/{run_id}/export")
            assert exp_r.status_code == 200
            assert "Audit Warning" in exp_r.text
    finally:
        main_mod.get_db = orig_get_db


@pytest.mark.asyncio
async def test_constraint_tristate_negation_numeric_and_all_violated_warning(tmp_path) -> None:
    class OkLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            return LLMCallResult(
                data=ConstraintCheckResult(satisfied=True, note="Respects constraint."),
                provider="mock", model="m", tokens_used=20,
            )

    class FailLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager()

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            raise RuntimeError("LLM unavailable")

    # 1. Variant explicitly negates forbidden concept -> must NOT be flagged violated!
    v_neg = StrategyVariant(
        id="v-neg", round_num=1, label="Clean",
        strategy_text="We will not introduce an ad-supported tier and will keep Pro at $15.",
    )
    v_neg = await verify_constraint_satisfaction(variant=v_neg, user_constraint="no ad tier", llm=OkLLM())  # type: ignore[arg-type]
    assert v_neg.constraint_status == "satisfied"

    # 2. Numeric constraint uses LLM and notes text-level judgement
    v_num = StrategyVariant(id="v-num", round_num=1, label="Margin", strategy_text="Maintain 65% gross margin.")
    v_num = await verify_constraint_satisfaction(variant=v_num, user_constraint="gross margin above 60%", llm=OkLLM())  # type: ignore[arg-type]
    assert v_num.constraint_status == "satisfied"
    assert "Text-level LLM judgement" in v_num.constraint_note

    # 3. Fail closed -> "unverified" when LLM fails (never "Checked against constraint")
    v_unv = StrategyVariant(id="v-unv", round_num=1, label="Unv", strategy_text="Maintain 65% gross margin.")
    v_unv = await verify_constraint_satisfaction(variant=v_unv, user_constraint="gross margin above 60%", llm=FailLLM())  # type: ignore[arg-type]
    assert v_unv.constraint_status == "unverified"
    assert "Checked against constraint" not in v_unv.constraint_note

    # 4. Winner selection preference: satisfied > unverified > violated
    v_viol = StrategyVariant(
        id="v-viol", round_num=1, label="Viol", strategy_text="Launch ad tier",
        constraint_status="violated",
        alignment=AlignmentScore(combined_alignment_score=80.0, quadrant="Win-Win", verdict="Proceed", summary="high"),
    )
    v_unv.alignment = AlignmentScore(combined_alignment_score=20.0, quadrant="Win-Win", verdict="Proceed", summary="ok")
    assert select_winning_variant([v_viol, v_unv]).id == "v-unv"

    # 5. End-to-end all-violated run emits constraint_warning in DB, /compare, and /export
    db = get_db(str(tmp_path / "all_violated.db"))
    await db.init()
    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])

    class AllViolatedLLM:
        def __init__(self) -> None:
            self.budget = BudgetManager(max_calls=30)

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
                ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
                return LLMCallResult(
                    data=PersonaReactionBatch(
                        reactions=[
                            PersonaReaction(
                                persona_id=pid, panel_type="customer", sentiment_score=-0.3,
                                sentiment_label="negative", action_intent="churn_or_sell", reasoning=f"R {idx}",
                            )
                            for idx, pid in enumerate(ids)
                        ]
                    ),
                    provider="mock", model="m", tokens_used=30,
                )
            if name == "StrategyProposals":
                return LLMCallResult(
                    data=StrategyProposals(variants=[{"label": "Ad Variant", "strategy_text": "Launch an ad tier.", "rationale": "x"}]),
                    provider="mock", model="m", tokens_used=20,
                )
            if name == "ConstraintCheckResult":
                return LLMCallResult(data=ConstraintCheckResult(satisfied=False, note="Violated"), provider="mock", model="m", tokens_used=10)
            if name == "SkepticCritique":
                return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=10)
            raise AssertionError(name)

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(
        company_name="Co", mode="customer",
        scenario_text="Introduce an ad tier.", user_constraint="no ad tier",
        population_size=12, max_rounds=2, use_skeptic=False,
    )
    await db.execute("INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Co', 'customer', 'Introduce an ad tier.', 'running')", (run_id,))
    out = await execute_run(run_id=run_id, req=req, keys=BYOKKeys(), db=db, llm_override=AllViolatedLLM(), tools_override=tools)  # type: ignore[arg-type]
    assert out["constraint_warning"] == "No variant satisfied the constraint"

    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            cmp_r = await client.get(f"/api/runs/{run_id}/compare")
            assert cmp_r.json()["constraint_warning"] == "No variant satisfied the constraint"
            exp_r = await client.get(f"/api/runs/{run_id}/export")
            assert "No variant satisfied the constraint" in exp_r.text
    finally:
        main_mod.get_db = orig_get_db
