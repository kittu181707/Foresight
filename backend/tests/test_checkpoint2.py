"""Unit and mocked end-to-end tests for Checkpoint 2: Analyst, Skeptic, Orchestrator, and FastAPI."""

from __future__ import annotations

import json
import uuid
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient

from app.agents.analyst import cluster_themes, compute_alignment_score, compute_panel_metrics
from app.agents.orchestrator import build_tool_registry, event_bus, execute_run
from app.agents.skeptic import run_python_bias_audit
from app.db import get_db
from app.main import app
from app.providers.budget import BudgetManager
from app.providers.llm import BYOKKeys, LLMCallResult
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
)


def _sample_personas() -> list[Persona]:
    out = []
    for i in range(6):
        out.append(
            Persona(
                id=f"c-{i}",
                panel_type="customer",
                archetype_name="Casual" if i < 3 else "Power",
                name=f"Cust {i}",
                role_or_segment="Subscriber",
                age_or_aum="Age 30",
                income_or_horizon="$80k",
                price_sensitivity="high" if i < 3 else "low",
                revenue_weight=1.0 if i < 3 else 2.0,
            )
        )
    for i in range(6):
        out.append(
            Persona(
                id=f"i-{i}",
                panel_type="investor",
                archetype_name="Growth Fund" if i < 3 else "Value Fund",
                name=f"Inv {i}",
                role_or_segment="Analyst",
                age_or_aum="$50M Fund",
                income_or_horizon="Long-only",
                risk_tolerance="moderate",
                revenue_weight=2.0,
            )
        )
    return out


def test_analyst_metrics_alignment_and_clusters() -> None:
    personas = _sample_personas()
    reactions = [
        PersonaReaction(
            persona_id="c-0", panel_type="customer", sentiment_score=-0.7,
            sentiment_label="negative", action_intent="churn_or_sell",
            willingness_to_pay_delta_pct=-15.0, reasoning="Price hike is too expensive for casual use.",
        ),
        PersonaReaction(
            persona_id="c-1", panel_type="customer", sentiment_score=-0.6,
            sentiment_label="negative", action_intent="churn_or_sell",
            willingness_to_pay_delta_pct=-10.0, reasoning="Switching to cheaper competitor immediately.",
        ),
        PersonaReaction(
            persona_id="c-2", panel_type="customer", sentiment_score=-0.1,
            sentiment_label="neutral", action_intent="hold_or_indifferent",
            willingness_to_pay_delta_pct=0.0, reasoning="Annoying hike but keeping plan for now.",
        ),
        PersonaReaction(
            persona_id="c-3", panel_type="customer", sentiment_score=0.2,
            sentiment_label="neutral", action_intent="hold_or_indifferent",
            willingness_to_pay_delta_pct=5.0, reasoning="Worth it for daily workflow reliability.",
        ),
        PersonaReaction(
            persona_id="i-0", panel_type="investor", sentiment_score=0.65,
            sentiment_label="positive", action_intent="adopt_or_buy",
            cited_metrics=["gross_margin=0.65"], reasoning="Higher ARPU boosts gross margin.",
        ),
        PersonaReaction(
            persona_id="i-1", panel_type="investor", sentiment_score=0.55,
            sentiment_label="positive", action_intent="adopt_or_buy",
            cited_metrics=["pe_ratio=28.0"], reasoning="Strong pricing power supports P/E multiple.",
        ),
    ]
    cust_m = compute_panel_metrics(reactions, personas, "customer")
    inv_m = compute_panel_metrics(reactions, personas, "investor")
    assert cust_m.sample_size == 4
    assert cust_m.churn_or_sell_risk_pct == 50.0
    assert inv_m.adopt_or_buy_pct == 100.0

    alignment = compute_alignment_score(cust_m, inv_m)
    assert alignment.quadrant == "Wall Street Friendly / Customer Risky"
    assert alignment.verdict == "Pivot"

    clusters = cluster_themes(reactions, "customer", max_clusters=2)
    assert len(clusters) == 2
    assert sum(c.share_pct for c in clusters) == pytest.approx(100.0, abs=0.5)


def test_skeptic_catches_polarization_citations_and_contradictions() -> None:
    baseline = FinancialBaseline(
        ticker="ANT",
        current_price=18.5,
        pe_ratio=45.0,
        history_days=9,
        is_short_history=True,
    )
    bad_reactions = [
        PersonaReaction(
            persona_id=f"i-{k}",
            panel_type="investor",
            sentiment_score=0.9 if k % 2 == 0 else -0.9,
            sentiment_label="positive" if k % 2 == 0 else "negative",
            action_intent="adopt_or_buy" if k % 2 == 0 else "churn_or_sell",
            cited_metrics=[],  # missing citation!
            reasoning="The P/E is under 15 and the 1-year return looks great.",
        )
        for k in range(6)
    ]
    critique = run_python_bias_audit(bad_reactions, baseline)
    assert critique.passed is False
    assert critique.missing_citation_count == 6
    assert len(critique.contradiction_flags) >= 2
    assert "Over-polarized" in critique.summary


class MockLLMRouter:
    """Zero-token mock router for testing the full closed-loop orchestrator."""

    def __init__(self) -> None:
        self.budget = BudgetManager(max_calls=36)
        self.investor_calls = 0

    async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
        self.budget.record(tokens=250)
        name = response_model.__name__

        if name == "CompanyProfile":
            return LLMCallResult(
                data=CompanyProfile(
                    company_name="AcmeStream",
                    ticker="ACME",
                    is_public=True,
                    sector="Communication Services",
                    business_model="Subscription streaming",
                    core_products=["Plus", "Family"],
                    pricing_summary="$12/mo individual, $18/mo family",
                    target_segments=["Solo Listeners", "Families"],
                    competitors=["Spotify", "Apple Music"],
                ),
                provider="mock",
                model="mock-flash",
                tokens_used=250,
            )

        if name == "PersonaArchetypeList":
            return LLMCallResult(
                data=PersonaArchetypeList(
                    archetypes=[
                        PersonaArchetype(
                            archetype_name="Price-Sensitive Solo",
                            panel_type="customer",
                            share_pct=50,
                            description="Watches monthly bills closely.",
                            price_sensitivity="high",
                        ),
                        PersonaArchetype(
                            archetype_name="Loyal Subscriber",
                            panel_type="customer",
                            share_pct=50,
                            description="Daily user with playlists.",
                            price_sensitivity="low",
                        ),
                        PersonaArchetype(
                            archetype_name="Growth Institution",
                            panel_type="investor",
                            share_pct=60,
                            description="Focuses on ARPU & margins.",
                            price_sensitivity="low",
                        ),
                        PersonaArchetype(
                            archetype_name="Value Skeptic",
                            panel_type="investor",
                            share_pct=40,
                            description="Watches churn risk.",
                            price_sensitivity="high",
                        ),
                    ]
                ),
                provider="mock",
                model="mock-flash",
                tokens_used=200,
            )

        if name == "PersonaReactionBatch":
            # Parse persona IDs from prompt lines: "- id=<uuid> | ..."
            ids = []
            for line in user_prompt.splitlines():
                if line.startswith("- id="):
                    ids.append(line.split("|")[0].replace("- id=", "").strip())

            is_investor = "InvestorPanel" in kwargs.get("system_prompt", "") or "investor" in kwargs.get("system_prompt", "").lower()
            is_round_1 = "Round 1" in user_prompt

            reactions = []
            for idx, pid in enumerate(ids):
                if is_investor:
                    self.investor_calls += 1
                    # On first investor batch in Round 0, omit citations once to trigger Skeptic self-correction!
                    cites = [] if (self.investor_calls == 1 and not is_round_1) else ["gross_margin=0.62", "pe_ratio=31.5"]
                    score = 0.55 if is_round_1 else 0.45
                    reactions.append(
                        PersonaReaction(
                            persona_id=pid,
                            panel_type="investor",
                            sentiment_score=score,
                            sentiment_label="positive",
                            action_intent="adopt_or_buy",
                            cited_metrics=cites,
                            reasoning=f"Margin expansion looks durable given gross_margin=0.62 (persona {idx}).",
                        )
                    )
                else:
                    # Round 0 customer is unhappy (-0.45); Round 1 revised variant fixes customer sentiment (+0.35)!
                    score = 0.35 if (is_round_1 and idx % 2 == 0) else (0.10 if is_round_1 else (-0.50 if idx % 2 == 0 else -0.15))
                    label = "positive" if score >= 0.25 else ("negative" if score <= -0.25 else "neutral")
                    intent = "adopt_or_buy" if score >= 0.25 else ("churn_or_sell" if score <= -0.25 else "hold_or_indifferent")
                    reactions.append(
                        PersonaReaction(
                            persona_id=pid,
                            panel_type="customer",
                            sentiment_score=score,
                            sentiment_label=label,
                            action_intent=intent,
                            willingness_to_pay_delta_pct=5.0 if is_round_1 else -10.0,
                            cited_metrics=["$12/mo individual"],
                            reasoning=f"Reaction for {pid} under {'revised lock-in' if is_round_1 else 'flat hike'}.",
                        )
                    )
            return LLMCallResult(data=PersonaReactionBatch(reactions=reactions), provider="mock", model="mock-fast", tokens_used=300)

        if name == "StrategyProposals":
            return LLMCallResult(
                data=StrategyProposals(
                    variants=[
                        {
                            "label": "Grandfathered Loyalty + Annual Lock-In",
                            "strategy_text": "Raise new-user price by $3/mo while letting existing subscribers lock in $12/mo for 12 months.",
                            "rationale": "Preserves existing customer retention while raising new-cohort ARPU.",
                        },
                        {
                            "label": "Ad-Supported Basic Tier",
                            "strategy_text": "Keep a $9/mo ad-supported tier and move ad-free to $15/mo.",
                            "rationale": "Captures price-sensitive churners on ad revenue.",
                        },
                    ]
                ),
                provider="mock",
                model="mock-flash",
                tokens_used=220,
            )

        if name == "SkepticCritique":
            return LLMCallResult(
                data=SkepticCritique(passed=True, summary="LLM borderline check passed."),
                provider="mock",
                model="mock-fast",
                tokens_used=80,
            )

        if name == "ConstraintCheckResult":
            from app.agents.strategist import ConstraintCheckResult
            return LLMCallResult(
                data=ConstraintCheckResult(satisfied=True, note="Compliant."),
                provider="mock",
                model="mock-fast",
                tokens_used=40,
            )

        raise AssertionError(f"Unexpected mock schema: {name}")

    async def embed_texts(self, texts: list[str]) -> list[list[float]] | None:
        return None  # Exercise TF-IDF deterministic fallback


@pytest.mark.asyncio
async def test_full_closed_loop_orchestrator_and_api_compare(tmp_path, monkeypatch) -> None:
    from app.config import get_settings
    from app.providers.llm import LLMRouter

    monkeypatch.setattr(get_settings(), "gemini_rpm_limit", 60_000)
    db_file = str(tmp_path / "e2e.db")
    db = get_db(db_file)
    await db.init()

    tools = build_tool_registry()
    # Replace external network tools with deterministic offline stubs
    tools.register("web_search", lambda query, max_results=5: [])
    tools.register(
        "fetch_fundamentals",
        lambda ticker, as_of_date=None: FinancialBaseline(
            ticker="ACME",
            current_price=120.0,
            pe_ratio=31.5,
            gross_margin=0.62,
            return_30d_pct=4.2,
            history_days=252,
            is_short_history=False,
        ),
    )
    tools.register("fetch_peer_multiples", lambda ticker, sector="", limit=3: [])

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(
        company_name="AcmeStream",
        ticker="ACME",
        mode="dual",
        scenario_text="Raise monthly subscription prices by $4 across all tiers immediately.",
        population_size=16,
        max_rounds=2,
    )
    await db.execute(
        """
        INSERT INTO runs (id, created_at, company_name, ticker, mode, scenario_text, status)
        VALUES (?, '2026-12-02T12:00:00Z', ?, ?, ?, ?, 'running')
        """,
        (run_id, req.company_name, req.ticker, req.mode, req.scenario_text),
    )

    mock_llm = MockLLMRouter()
    router = LLMRouter(keys=BYOKKeys(gemini_api_key="offline-fixture"), budget=BudgetManager(max_calls=36))

    async def offline_gemini(**kwargs):
        fixture = await mock_llm.generate_structured(**kwargs)
        return LLMCallResult(fixture.data, "gemini", "offline-fixture", 0)

    monkeypatch.setattr(router, "_call_gemini", offline_gemini)
    monkeypatch.setattr(router, "embed_texts", mock_llm.embed_texts)
    publish = event_bus.publish

    async def check_before_complete(event_run_id, event_type, data):
        if event_run_id == run_id and event_type == "complete":
            row = await db.fetchone("SELECT status, comparison_json FROM runs WHERE id = ?", (run_id,))
            assert row["status"] == "completed"
            comparison = json.loads(row["comparison_json"])
            assert comparison["winner"]["id"] == data["winner"]["id"]
            assert comparison["pilot_plan"] and comparison["evidence_trail"]
        await publish(event_run_id, event_type, data)

    monkeypatch.setattr(event_bus, "publish", check_before_complete)
    out = await execute_run(
        run_id=run_id,
        req=req,
        keys=BYOKKeys(),
        db=db,
        llm_override=router,
        tools_override=tools,
    )

    assert len(out["variants"]) == 3  # Round 0 + 2 Round-1 variants
    winner = out["winner"]
    assert winner.round_num == 1
    assert winner.is_winner is True
    assert out["confirmation"] is not None
    complete = next(event["data"] for event in event_bus._history[run_id] if event["event"] == "complete")
    persona_ids = {persona["id"] for persona in complete["personas"]}
    assert len(persona_ids) == 16
    feedback = complete["reactions_by_strategy"]
    assert set(feedback) == {out["variants"][0].id, winner.id}
    for reactions in feedback.values():
        assert {reaction["persona_id"] for reaction in reactions} == persona_ids
        assert all(reaction["reasoning"] and reaction["sentiment_label"] in {"positive", "negative", "neutral"} for reaction in reactions)
    counts = out["budget"]["request_attempts_by_stage"]
    assert counts == {
        "researcher": {"gemini": 1},
        "persona_architect": {"gemini": 1},
        "round_0": {"gemini": 3},
        "strategist_r1": {"gemini": 1},
        "round_1_panels": {"gemini": 6},
        "confirmation_pass": {"gemini": 6},
    }
    assert sum(stage["gemini"] for stage in counts.values()) == out["budget"]["calls_per_provider"]["gemini"]
    print(f"Offline full-run Gemini requests by stage: {counts}")

    # Verify audit trail logged Skeptic & tool calls
    steps = await db.fetchall("SELECT * FROM agent_steps WHERE run_id = ?", (run_id,))
    agent_names = {s["agent_name"] for s in steps}
    assert {"Researcher", "PersonaArchitect", "Panels", "Skeptic", "Analyst", "Strategist"}.issubset(agent_names)

    # Verify FastAPI detail, compare, and export endpoints against same DB
    import app.main as main_mod
    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            r_detail = await client.get(f"/api/runs/{run_id}")
            assert r_detail.status_code == 200
            assert "Not investment advice" in r_detail.json()["disclaimer"]

            def unexpected_recomputation(*args, **kwargs):
                pytest.fail("Stored comparison must be served without recomputation")

            with monkeypatch.context() as cached:
                cached.setattr(main_mod, "build_comparison", unexpected_recomputation)
                r_cmp = await client.get(f"/api/runs/{run_id}/compare")
                assert r_cmp.status_code == 200
                cmp_data = r_cmp.json()
                r_exp = await client.get(f"/api/runs/{run_id}/export")
                assert r_exp.status_code == 200
                assert "Market Mirror Strategy Brief" in r_exp.text
                assert "Evidence Trail" in r_exp.text and "Pilot Plan" in r_exp.text

            assert cmp_data["deltas"]["improved"] is True
            assert cmp_data["deltas"]["alignment_delta"] > 0

            await db.execute("UPDATE runs SET comparison_json = NULL WHERE id = ?", (run_id,))
            legacy = await client.get(f"/api/runs/{run_id}/compare")
            assert legacy.status_code == 200 and legacy.json() == cmp_data
            row = await db.fetchone("SELECT comparison_json FROM runs WHERE id = ?", (run_id,))
            assert json.loads(row["comparison_json"]) == cmp_data
    finally:
        main_mod.get_db = orig_get_db
