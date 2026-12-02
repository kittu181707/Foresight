"""Tests for Section C: hard time-budget enforcement, 429 failover, and status_code classification."""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any

import pytest
from pydantic import BaseModel

from app.agents.orchestrator import build_tool_registry, event_bus, execute_run
from app.db import get_db
from app.providers.budget import BudgetExceeded, BudgetManager
from app.providers.llm import BYOKKeys, LLMCallResult, LLMRouter
from app.providers.rate_limiter import is_permanent_error, is_rate_limit_error, retry_with_backoff
from app.schemas import CompanyProfile, CreateRunRequest, FinancialBaseline


class _Out(BaseModel):
    ok: bool


class _FakeResponse:
    def __init__(self, status_code: int, headers: dict[str, str] | None = None) -> None:
        self.status_code = status_code
        self.headers = headers or {}


class _FakeHTTPError(Exception):
    def __init__(self, msg: str, status_code: int, headers: dict[str, str] | None = None) -> None:
        super().__init__(msg)
        self.status_code = status_code
        self.response = _FakeResponse(status_code, headers)


def test_error_classification_uses_status_codes_not_substrings() -> None:
    # A generic error containing "401" or "403" in message text WITHOUT status_code must NOT be misclassified
    tricky_msg = RuntimeError("Item 401 of 403 failed temporarily")
    assert is_permanent_error(tricky_msg) is False
    assert is_rate_limit_error(tricky_msg) is False

    assert is_permanent_error(_FakeHTTPError("bad req", 400)) is True
    assert is_permanent_error(_FakeHTTPError("unauth", 401)) is True
    assert is_permanent_error(_FakeHTTPError("forbidden", 403)) is True
    assert is_rate_limit_error(_FakeHTTPError("quota", 429)) is True
    assert is_permanent_error(_FakeHTTPError("server err", 503)) is False
    assert is_rate_limit_error(_FakeHTTPError("server err", 503)) is False


@pytest.mark.asyncio
async def test_429_does_not_retry_same_provider_and_fails_over_immediately(monkeypatch) -> None:
    budget = BudgetManager(max_calls=10, max_duration_sec=30.0)
    router = LLMRouter(
        keys=BYOKKeys(gemini_api_key="AIzaTestKey1234567890", groq_api_key="gsk_TestKey1234567890"),
        budget=budget,
    )

    calls: list[str] = []

    async def fake_gemini(**kwargs: Any) -> LLMCallResult:
        calls.append("gemini")
        raise _FakeHTTPError("Rate limited", status_code=429, headers={"Retry-After": "99"})

    async def fake_groq(**kwargs: Any) -> LLMCallResult:
        calls.append("groq")
        return LLMCallResult(data=_Out(ok=True), provider="groq", model="m", tokens_used=20)

    monkeypatch.setattr(router, "_call_gemini", fake_gemini)
    monkeypatch.setattr(router, "_call_groq", fake_groq)

    res = await router.generate_structured(
        system_prompt="s", user_prompt="u", response_model=_Out, preferred_provider="gemini"
    )
    assert res.provider == "groq"
    assert calls == ["gemini", "groq"]  # Failed over immediately without retrying gemini!


@pytest.mark.asyncio
async def test_429_retries_first_provider_only_after_fallback_fails_with_capped_wait(monkeypatch) -> None:
    budget = BudgetManager(max_calls=10, max_duration_sec=30.0)
    router = LLMRouter(
        keys=BYOKKeys(gemini_api_key="AIzaTestKey1234567890", groq_api_key="gsk_TestKey1234567890"),
        budget=budget,
    )

    calls: list[str] = []
    slept: list[float] = []
    orig_sleep = asyncio.sleep

    async def spy_sleep(sec: float) -> None:
        if sec >= 0.09:
            slept.append(sec)
        await orig_sleep(0.01)

    monkeypatch.setattr(asyncio, "sleep", spy_sleep)

    async def fake_gemini(**kwargs: Any) -> LLMCallResult:
        calls.append("gemini")
        if calls.count("gemini") == 1:
            raise _FakeHTTPError("Rate limited", status_code=429, headers={"Retry-After": "45"})
        return LLMCallResult(data=_Out(ok=True), provider="gemini", model="m", tokens_used=20)

    async def fake_groq(**kwargs: Any) -> LLMCallResult:
        calls.append("groq")
        raise _FakeHTTPError("Bad request", status_code=400)

    monkeypatch.setattr(router, "_call_gemini", fake_gemini)
    monkeypatch.setattr(router, "_call_groq", fake_groq)

    res = await router.generate_structured(
        system_prompt="s", user_prompt="u", response_model=_Out, preferred_provider="gemini"
    )
    assert res.provider == "gemini"
    assert calls == ["gemini", "groq", "gemini"]
    assert any(s <= 10.0 for s in slept)


@pytest.mark.asyncio
async def test_5xx_retries_with_backoff() -> None:
    attempts = 0

    async def flaky_503() -> str:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            raise _FakeHTTPError("Unavailable", status_code=503)
        return "recovered"

    res = await retry_with_backoff(flaky_503, max_retries=3, base_delay=0.01)
    assert res == "recovered"
    assert attempts == 3


@pytest.mark.asyncio
async def test_round0_time_budget_exhaustion_completes_partially_never_stuck(tmp_path) -> None:
    db = get_db(str(tmp_path / "budget_cutoff.db"))
    await db.init()

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(company_name="Acme", mode="customer", scenario_text="Raise $5", population_size=12, max_rounds=2)
    await db.execute(
        "INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status) VALUES (?, '2026-12-02T00:00:00Z', 'Acme', 'customer', 'Raise $5', 'running')",
        (run_id,),
    )

    class ExpiredBudgetLLM:
        def __init__(self) -> None:
            # Already past time budget!
            self.budget = BudgetManager(max_calls=20, max_duration_sec=0.01, started_at=time.monotonic() - 5.0)

        async def generate_structured(self, **kwargs: Any) -> LLMCallResult:
            raise BudgetExceeded("expired")

        async def embed_texts(self, texts: list[str]) -> None:
            return None

    tools = build_tool_registry()
    tools.register("web_search", lambda query, max_results=5: [])

    out = await execute_run(
        run_id=run_id, req=req, keys=BYOKKeys(), db=db,
        llm_override=ExpiredBudgetLLM(), tools_override=tools,  # type: ignore[arg-type]
    )
    assert out["budget"]["partial"] is True

    row = await db.fetchone("SELECT status, budget_summary_json FROM runs WHERE id = ?", (run_id,))
    assert row is not None
    assert row["status"] == "completed"  # Never stuck in "running"!
    events = event_bus._history.get(run_id, [])
    assert any(e["event"] == "warning" for e in events)
    assert any(e["event"] == "complete" for e in events)
