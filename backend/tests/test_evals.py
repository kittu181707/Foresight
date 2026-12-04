"""Offline verification tests for Checkpoint 4 evals/ suite (ablation, consistency, backtest)."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO_ROOT))

from app.agents.orchestrator import build_tool_registry  # noqa: E402
from app.providers.budget import BudgetManager  # noqa: E402
from app.providers.llm import LLMCallResult  # noqa: E402
from app.schemas import (  # noqa: E402
    CompanyProfile,
    FinancialBaseline,
    PersonaArchetype,
    PersonaArchetypeList,
    PersonaReaction,
    PersonaReactionBatch,
    SkepticCritique,
    StrategyProposals,
)
from evals.ablation import run_ablation_suite  # noqa: E402
from evals.backtest import BACKTEST_CASES, run_backtest_suite  # noqa: E402
from evals.consistency import run_consistency_suite  # noqa: E402


class _EvalMockLLM:
    """Offline mock LLM for verifying eval runners without spending API tokens."""

    def __init__(self, *, cust_score: float = -0.35, inv_score: float = 0.40) -> None:
        self.budget = BudgetManager(max_calls=48)
        self.cust_score = cust_score
        self.inv_score = inv_score

    async def generate_structured(self, *, response_model: Any, user_prompt: str, **kwargs: Any) -> LLMCallResult:
        self.budget.record(40)
        name = response_model.__name__
        if name == "CompanyProfile":
            return LLMCallResult(data=CompanyProfile(company_name="EvalCo", ticker="EVAL", is_public=True), provider="mock", model="m", tokens_used=20)
        if name == "PersonaArchetypeList":
            return LLMCallResult(
                data=PersonaArchetypeList(
                    archetypes=[
                        PersonaArchetype(archetype_name="Casual", panel_type="customer", share_pct=50, description="Casual"),
                        PersonaArchetype(archetype_name="Loyal", panel_type="customer", share_pct=50, description="Loyal"),
                        PersonaArchetype(archetype_name="Growth", panel_type="investor", share_pct=60, description="Growth"),
                        PersonaArchetype(archetype_name="Value", panel_type="investor", share_pct=40, description="Value"),
                    ]
                ),
                provider="mock", model="m", tokens_used=20,
            )
        if name == "PersonaReactionBatch":
            ids = [line.split("|")[0].replace("- id=", "").strip() for line in user_prompt.splitlines() if line.startswith("- id=")]
            is_inv = "investor" in kwargs.get("system_prompt", "").lower()
            base = self.inv_score if is_inv else self.cust_score
            lbl = "positive" if base >= 0.2 else ("negative" if base <= -0.2 else "neutral")
            intent = "adopt_or_buy" if base >= 0.2 else ("churn_or_sell" if base <= -0.2 else "hold_or_indifferent")
            return LLMCallResult(
                data=PersonaReactionBatch(
                    reactions=[
                        PersonaReaction(
                            persona_id=pid,
                            panel_type="investor" if is_inv else "customer",
                            sentiment_score=base,
                            sentiment_label=lbl,
                            action_intent=intent,
                            cited_metrics=["pe_ratio=25.0"] if is_inv else ["price"],
                            reasoning=f"Eval reaction for {pid} ({idx})",
                        )
                        for idx, pid in enumerate(ids)
                    ]
                ),
                provider="mock", model="m", tokens_used=30,
            )
        if name == "StrategyProposals":
            return LLMCallResult(
                data=StrategyProposals(variants=[{"label": "V1", "strategy_text": "Gradual rollout.", "rationale": "Smooth"}]),
                provider="mock", model="m", tokens_used=20,
            )
        if name == "SkepticCritique":
            return LLMCallResult(data=SkepticCritique(passed=True, summary="ok"), provider="mock", model="m", tokens_used=10)
        raise AssertionError(name)

    async def embed_texts(self, texts: list[str]) -> None:
        return None


def _offline_tools():
    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])
    tools.register(
        "fetch_fundamentals",
        lambda ticker, as_of_date=None: FinancialBaseline(
            ticker=ticker,
            as_of_date=as_of_date,
            current_price=20.0,
            pe_ratio=None if ticker == "ANT" else 24.0,
            history_days=9 if ticker == "ANT" else 252,
            is_short_history=(ticker == "ANT"),
            short_history_note="Short trading history (9 days)" if ticker == "ANT" else None,
        ),
    )
    tools.register("fetch_peer_multiples", lambda ticker, sector="", limit=3: [])
    return tools


@pytest.mark.asyncio
async def test_ablation_consistency_and_backtest_runners(tmp_path) -> None:
    tools = _offline_tools()

    # 1. Ablation runs all 4 cells cleanly (default repeats >= 1 in offline test, mean +/- SD computed)
    ablation = await run_ablation_suite(
        db_path=str(tmp_path / "ablation.db"),
        repeats=2,
        llm_factory=lambda _cfg: _EvalMockLLM(),
        tools_override=tools,
    )
    assert len(ablation["summaries"]) == 4
    assert len(ablation["cells"]) == 8
    assert all("distinct_objection_clusters" in cell for cell in ablation["cells"])
    assert all("distinct_objection_clusters" in s for s in ablation["summaries"])
    assert {c["config"] for c in ablation["summaries"]} == {
        "full_system", "no_skeptic", "non_blind_personas", "naive_baseline"
    }

    # 2. Consistency computes real stability & spread across N repeats
    consistency = await run_consistency_suite(
        work_dir=str(tmp_path / "consistency"),
        n_runs=2,
        llm_factory=lambda _i: _EvalMockLLM(),
        tools_override=tools,
    )
    assert consistency["n_runs"] == 2
    assert consistency["verdict_stability_pct"] == 100.0
    assert consistency["std_alignment_score"] == 0.0

    # 3. Backtest handles 5 historical cases (3x repeats majority) + ANT short-history check excluded
    def case_llm(case: Any) -> _EvalMockLLM:
        if case.ticker == "NFLX":
            return _EvalMockLLM(cust_score=-0.4, inv_score=0.4)
        return _EvalMockLLM(cust_score=0.3, inv_score=0.3)

    bt = await run_backtest_suite(
        db_path=str(tmp_path / "backtest.db"),
        cases=BACKTEST_CASES,
        repeats=3,
        llm_factory=case_llm,
        tools_override=tools,
    )
    assert bt["repeats_per_case"] == 3
    assert bt["total_cases"] == 5
    assert bt["hits"] >= 1
    assert bt["misses"] >= 1  # Explicitly includes misses!
    assert all(len(c["runs"]) == 3 and "majority_customer_direction" in c for c in bt["cases"])
    assert "customer_hit_rate_pct" in bt and "investor_hit_rate_pct" in bt
    assert bt["short_history_cases_handled"] >= 1  # ANT handled cleanly!
    assert len(bt["short_history_checks"]) == 1
    assert len(bt["short_history_checks"][0]["runs"]) == 3
    assert bt["short_history_checks"][0]["label"] == "short-history handling check only"
    assert "pre-trained LLMs" in bt["leakage_caveat"]


def test_frontend_eval_mirror_matches_committed_reports() -> None:
    """Verify Methodology & Evidence page JSONs match evals/reports/ byte-for-byte."""
    reports_dir = REPO_ROOT / "evals" / "reports"
    frontend_evals = REPO_ROOT / "frontend" / "src" / "data" / "evals"
    assert frontend_evals.is_dir()
    committed = sorted(p.name for p in reports_dir.glob("*.json"))
    mirrored = sorted(p.name for p in frontend_evals.glob("*.json"))
    assert committed == mirrored and len(committed) >= 1
    for name in committed:
        assert (frontend_evals / name).read_bytes() == (reports_dir / name).read_bytes()
