"""Unit tests for Checkpoint 1: DB, cache, budget manager, telemetry scrubbing, and market tools."""

from __future__ import annotations

import pandas as pd
import pytest

from app.db import get_db
from app.providers.budget import BudgetManager
from app.providers.llm import BYOKKeys, LLMRouter
from app.schemas import AgentStepRecord
from app.telemetry import scrub_secrets
from app.tools.market import compute_history_returns
from app.tools.registry import ToolRegistry
from app.tools.search import retrieve_context_chunks


@pytest.mark.asyncio
async def test_database_schema_and_ttl_cache(tmp_path) -> None:
    db_file = str(tmp_path / "test.db")
    db = get_db(db_file)
    await db.init()

    await db.set_cache("company:acme", {"sector": "SaaS"}, ttl_seconds=60)
    cached = await db.get_cache("company:acme")
    assert cached == {"sector": "SaaS"}

    await db.set_cache("company:expired", {"sector": "Old"}, ttl_seconds=-1)
    assert await db.get_cache("company:expired") is None


def test_budget_manager_step_down() -> None:
    budget = BudgetManager(max_calls=10, max_tokens=10_000)
    assert budget.select_model("gemini", task_tier="standard") == "gemini-2.5-flash"
    assert budget.select_model("groq", task_tier="standard") == "llama-3.3-70b-versatile"

    for _ in range(7):
        budget.record(tokens=500)

    assert budget.pressure_ratio >= 0.7
    assert budget.select_model("gemini", task_tier="standard") == "gemini-2.5-flash-lite"
    assert budget.select_model("groq", task_tier="standard") == "llama-3.1-8b-instant"


def test_secret_scrubbing_redacts_keys() -> None:
    gemini_fake = "AIzaSyD1234567890ABCDEFGHIJKLMN"
    groq_fake = "gsk_1234567890abcdefghijklmnopqrstuv"
    cleaned = scrub_secrets(f"Calling with X-Gemini-Key={gemini_fake} and {groq_fake}")
    assert gemini_fake not in cleaned
    assert groq_fake not in cleaned
    assert "[REDACTED]" in cleaned


def test_byok_router_prefers_request_keys() -> None:
    router = LLMRouter(keys=BYOKKeys(gemini_api_key="AIzaTestKey123456789012345"))
    assert "gemini" in router.available_providers()


def test_short_history_handling_for_recent_listings() -> None:
    # Simulate a recent IPO like ANT listed with only 8 trading days
    short_df = pd.DataFrame({"Close": [10.0, 10.4, 10.2, 10.8, 11.0, 11.1, 10.9, 11.5]})
    short_stats = compute_history_returns(short_df)
    assert short_stats["is_short_history"] is True
    assert short_stats["history_days"] == 8
    assert short_stats["current_price"] == 11.5
    assert short_stats["return_7d_pct"] == 12.75  # 5 trading days ago: (11.5 - 10.2) / 10.2 * 100
    assert short_stats["return_30d_pct"] is None
    assert short_stats["return_1y_pct"] is None
    assert "Short trading history" in short_stats["short_history_note"]

    # Empty history must also not raise
    empty_stats = compute_history_returns(pd.DataFrame())
    assert empty_stats["is_short_history"] is True
    assert empty_stats["current_price"] is None


def test_retrieve_context_chunks_ranks_pricing_text() -> None:
    text = (
        "Our headquarters are in Austin, Texas.\n\n"
        "Customers frequently complain that the $49 Pro tier lacks team seats and costs too much.\n\n"
        "The mobile app supports offline mode."
    )
    chunks = retrieve_context_chunks(text, "Pro tier pricing too high costs", top_k=2)
    assert len(chunks) == 2
    assert "$49 Pro tier" in chunks[0]["text"]


@pytest.mark.asyncio
async def test_tool_registry_emits_and_persists_steps() -> None:
    registry = ToolRegistry()
    registry.register("echo_tool", lambda msg: {"echo": msg})
    events: list[tuple[str, dict]] = []
    steps: list[AgentStepRecord] = []

    async def emit(ev: str, data: dict) -> None:
        events.append((ev, data))

    async def persist(step: AgentStepRecord) -> None:
        steps.append(step)

    out = await registry.call(
        run_id="run-1",
        round_num=0,
        agent_name="Researcher",
        tool_name="echo_tool",
        kwargs={"msg": "hello"},
        emit_event=emit,
        persist_step=persist,
    )
    assert out == {"echo": "hello"}
    assert [e[0] for e in events] == ["tool_call", "tool_result"]
    assert len(steps) == 1
    assert steps[0].trace_id != ""
