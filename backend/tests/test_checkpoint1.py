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

    # Verify WAL journal mode is enabled
    import aiosqlite
    async with aiosqlite.connect(db_file) as conn:
        async with conn.execute("PRAGMA journal_mode;") as cur:
            row = await cur.fetchone()
            assert row is not None and str(row[0]).lower() == "wal"

    # Verify strict CORS default removes wildcard '*'
    from app.config import get_settings
    from app.main import origins
    assert "*" not in origins
    assert "*" not in get_settings().cors_origins


def test_budget_manager_step_down() -> None:
    budget = BudgetManager(max_calls=10, max_tokens=10_000)
    assert budget.select_model("gemini", task_tier="standard") == "gemini-3.5-flash-lite"
    assert budget.select_model("groq", task_tier="standard") == "openai/gpt-oss-120b"

    for _ in range(7):
        budget.record(tokens=500)

    assert budget.pressure_ratio >= 0.7
    assert budget.select_model("gemini", task_tier="standard") == "gemini-3.5-flash-lite"
    assert budget.select_model("groq", task_tier="standard") == "qwen/qwen3.8-27b"


def test_secret_scrubbing_and_error_classification() -> None:
    gemini_fake = "AIza" + "SyD1234567890ABCDEFGHIJKLMN"  # gitleaks:allow
    aq_fake = "AQ." + "Ab8RN6TestToken1234567890ABCDEFGHIJ"  # gitleaks:allow
    groq_fake = "gsk_" + "1234567890abcdefghijklmnopqrstuv"  # gitleaks:allow
    compat_fake = "sk-proj-" + "1234567890abcdefghijklmnop"  # gitleaks:allow
    bedrock_fake = "ABSK" + "QmVkcm9ja1Rlc3RUb2tlbjEyMzQ1Njc4OTA="  # gitleaks:allow
    cleaned = scrub_secrets(
        f"Calling with X-Gemini-Key={gemini_fake}, {aq_fake}, {groq_fake}, "
        f"X-OpenAI-Compat-Key: {compat_fake}, Authorization: Bearer {compat_fake}, {bedrock_fake}"
    )
    assert gemini_fake not in cleaned
    assert aq_fake not in cleaned
    assert groq_fake not in cleaned
    assert compat_fake not in cleaned
    assert bedrock_fake not in cleaned
    assert "[REDACTED]" in cleaned

    from app.providers.rate_limiter import classify_llm_error

    class Fake429(Exception):
        status_code = 429

    class Fake404(Exception):
        status_code = 404

    assert classify_llm_error(Fake429("quota")) == "rate_limit"
    assert classify_llm_error(Fake404("not found")) == "invalid_model"
    assert classify_llm_error(TimeoutError()) == "timeout"
    assert classify_llm_error(ValueError("additionalProperties invalid JSON")) == "json_parse"
    assert classify_llm_error(RuntimeError("SAFETY blocked response")) == "safety"
    assert classify_llm_error(RuntimeError("transient upstream reset")) == "other"


@pytest.mark.asyncio
async def test_empty_db_starts_without_hardcoded_demo_runs(tmp_path) -> None:
    fresh_db = get_db(str(tmp_path / "fresh_empty.db"))
    await fresh_db.init()
    runs = await fresh_db.fetchall("SELECT id FROM runs")
    assert runs == []


def test_byok_router_prefers_request_keys(monkeypatch) -> None:
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "primary_provider", "bedrock")
    monkeypatch.setattr(get_settings(), "fallback_provider", "gemini")
    router = LLMRouter(
        keys=BYOKKeys(
            bedrock_api_key="ABSK" + "BedrockTestKey1234567890",  # gitleaks:allow
            gemini_api_key="AIza" + "TestKey123456789012345",  # gitleaks:allow
            groq_api_key="gsk_" + "TestKey12345678901234567890",  # gitleaks:allow
            openai_compat_api_key="sk-" + "TestCompatKey12345678901234",  # gitleaks:allow
            openai_compat_base_url="https://api.example.com/v1",
        )
    )
    assert router.available_providers() == ["bedrock", "gemini", "groq", "compat"]
    assert BudgetManager().select_model("bedrock", task_tier="standard") == "us.anthropic.claude-sonnet-4-20250514-v1:0"
    assert BudgetManager().select_model("compat", task_tier="standard") == "gpt-4o-mini"


@pytest.mark.asyncio
async def test_llm_router_failover_gemini_to_groq_to_compat(monkeypatch) -> None:
    from app.providers.llm import LLMCallResult
    from app.schemas import CompanyProfile

    router = LLMRouter(
        keys=BYOKKeys(
            gemini_api_key="AIza" + "TestKey123456789012345",  # gitleaks:allow
            groq_api_key="gsk_" + "TestKey12345678901234567890",  # gitleaks:allow
            openai_compat_api_key="sk-" + "TestCompatKey12345678901234",  # gitleaks:allow
            openai_compat_base_url="https://api.example.com/v1",
        )
    )
    calls: list[str] = []

    class Fake429Error(RuntimeError):
        status_code = 429

    async def fail_gemini(*args, **kwargs):
        calls.append("gemini")
        raise Fake429Error("gemini 429 rate limit")

    async def fail_groq(*args, **kwargs):
        calls.append("groq")
        raise Fake429Error("groq 429 rate limit")

    async def ok_compat(*args, **kwargs):
        calls.append("compat")
        return LLMCallResult(
            data=CompanyProfile(company_name="CompatCo", ticker="CMPT", is_public=True),
            provider="compat",
            model=kwargs.get("model", "gpt-4o-mini"),
            tokens_used=42,
        )

    monkeypatch.setattr(router, "_call_gemini", fail_gemini)
    monkeypatch.setattr(router, "_call_groq", fail_groq)
    monkeypatch.setattr(router, "_call_openai_compat", ok_compat)

    res = await router.generate_structured(
        response_model=CompanyProfile,
        system_prompt="Return company",
        user_prompt="CompatCo",
    )
    assert calls == ["gemini", "groq", "compat"]
    assert res.provider == "compat"
    assert res.data.company_name == "CompatCo"
    assert router.failover_count >= 2
    assert router.provider_calls["compat"] == 1


def test_objective_aware_select_winning_variant() -> None:
    from app.agents.strategist import select_winning_variant
    from app.schemas import AlignmentScore, StrategyVariant

    r0 = StrategyVariant(
        id="r0",
        round_num=0,
        label="R0",
        strategy_text="Original baseline",
        audit_unresolved=False,
        alignment=AlignmentScore(
            customer_score=10.0,
            investor_score=10.0,
            combined_alignment_score=10.0,
            quadrant="Win-Win",
            verdict="Proceed",
            summary="base",
        ),
    )
    retention_win = StrategyVariant(
        id="v_ret",
        round_num=1,
        label="V1-retention",
        strategy_text="Lower churn tier",
        audit_unresolved=False,
        alignment=AlignmentScore(
            customer_score=65.0,
            investor_score=20.0,
            combined_alignment_score=33.5,
            quadrant="Win-Win",
            verdict="Proceed",
            summary="retention",
        ),
    )
    margin_win = StrategyVariant(
        id="v_mar",
        round_num=1,
        label="V2-margin",
        strategy_text="Higher price tier",
        audit_unresolved=False,
        alignment=AlignmentScore(
            customer_score=18.0,
            investor_score=72.0,
            combined_alignment_score=34.2,
            quadrant="Win-Win",
            verdict="Proceed",
            summary="margin",
        ),
    )
    variants = [r0, retention_win, margin_win]
    assert select_winning_variant(variants, optimize_for="retention").id == "v_ret"
    assert select_winning_variant(variants, optimize_for="margin").id == "v_mar"
    assert select_winning_variant(variants, optimize_for="balanced").id == "v_mar"


@pytest.mark.asyncio
async def test_create_run_compat_header_and_optimize_for(tmp_path, monkeypatch) -> None:
    import asyncio
    from httpx import ASGITransport, AsyncClient
    import app.main as main_mod
    from app.main import app

    db = get_db(str(tmp_path / "compat_api.db"))
    await db.init()

    captured: dict = {}

    async def fake_execute_run(*, run_id, req, keys, db=None, **kwargs):
        captured["run_id"] = run_id
        captured["optimize_for"] = req.optimize_for
        captured["compat_key"] = keys.openai_compat_api_key
        return {"run_id": run_id}

    monkeypatch.setattr(main_mod, "execute_run", fake_execute_run)
    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    compat_secret = "sk-" + "testheaderkey1234567890abcdef"  # gitleaks:allow
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/runs",
                json={
                    "company_name": "TestCo",
                    "mode": "dual",
                    "scenario_text": "Cut Pro price by 15%",
                    "optimize_for": "retention",
                },
                headers={"X-OpenAI-Compat-Key": compat_secret},
            )
            assert resp.status_code == 200
            run_id = resp.json()["run_id"]
            await asyncio.sleep(0.05)

            assert captured["optimize_for"] == "retention"
            assert captured["compat_key"] == compat_secret

            detail = await client.get(f"/api/runs/{run_id}")
            assert detail.status_code == 200
            assert detail.json()["run"]["optimize_for"] == "retention"
            assert compat_secret not in detail.text
    finally:
        main_mod.get_db = orig_get_db


@pytest.mark.asyncio
async def test_symbols_search_endpoint_uses_live_lookup_and_caches(tmp_path, monkeypatch) -> None:
    from httpx import ASGITransport, AsyncClient
    import app.main as main_mod
    from app.main import app

    db = get_db(str(tmp_path / "symbols_api.db"))
    await db.init()

    calls = 0

    async def fake_search(q: str, limit: int = 8):
        nonlocal calls
        calls += 1
        return [
            {
                "symbol": "NFLX",
                "name": "Netflix, Inc.",
                "exchange": "NASDAQ",
                "type": "EQUITY",
                "logo_url": "https://s3-symbol-logo.tradingview.com/netflix--big.svg",
            }
        ]

    monkeypatch.setattr(main_mod, "search_market_symbols", fake_search)
    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            r1 = await client.get("/api/symbols?q=Netflix")
            assert r1.status_code == 200
            assert r1.json()[0]["symbol"] == "NFLX"
            assert r1.json()[0]["logo_url"].endswith("netflix--big.svg")

            r2 = await client.get("/api/symbols?q=Netflix")
            assert r2.status_code == 200
            assert calls == 1  # Served cleanly from TTL cache on repeat query
    finally:
        main_mod.get_db = orig_get_db

    # Also test TradingView parser strips <em> tags and builds logo URL directly
    from app.tools.market import _search_tradingview_symbols

    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "symbols": [
                    {
                        "symbol": "<em>MSFT</em>",
                        "description": "<em>Microsoft</em> Corporation",
                        "type": "stock",
                        "exchange": "NASDAQ",
                        "logoid": "microsoft",
                    }
                ]
            }

    class FakeClient:
        async def get(self, *args, **kwargs):
            return FakeResp()

    parsed = await _search_tradingview_symbols(FakeClient(), "Microsoft", 8)
    assert parsed == [
        {
            "symbol": "MSFT",
            "name": "Microsoft Corporation",
            "exchange": "NASDAQ",
            "type": "EQUITY",
            "logo_url": "https://s3-symbol-logo.tradingview.com/microsoft--big.svg",
        }
    ]


@pytest.mark.parametrize(("exchange", "suffix"), [("NSE", "NS"), ("BSE", "BO")])
def test_indian_market_baseline_uses_the_selected_exchange(monkeypatch, exchange, suffix) -> None:
    from app.tools.market import _fetch_fundamentals_sync

    def fake_ticker(symbol):
        assert symbol == f"RELIANCE.{suffix}"

        class Ticker:
            info = {"currency": "INR"}

            def history(self, **kwargs):
                return pd.DataFrame({"Close": [1340.25]})

        return Ticker()

    monkeypatch.setattr("app.tools.market.yf.Ticker", fake_ticker)
    baseline = _fetch_fundamentals_sync(f"{exchange}:RELIANCE")
    assert baseline.ticker == f"{exchange}:RELIANCE"
    assert baseline.currency == "INR"
    assert baseline.current_price == 1340.25
    assert baseline.data_citations[0].url.endswith(f"/RELIANCE.{suffix}")


@pytest.mark.asyncio
async def test_session_history_isolation_and_health_head(tmp_path, monkeypatch) -> None:
    import asyncio
    from httpx import ASGITransport, AsyncClient
    import app.main as main_mod
    from app.main import app

    db = get_db(str(tmp_path / "sessions.db"))
    await db.init()

    async def noop_run(**kwargs):
        return {"run_id": kwargs["run_id"]}

    monkeypatch.setattr(main_mod, "execute_run", noop_run)
    orig_get_db = main_mod.get_db
    main_mod.get_db = lambda: db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            h_get = await client.get("/api/health")
            h_head = await client.head("/api/health")
            assert h_get.status_code == 200 and h_get.json()["status"] == "ok"
            assert h_head.status_code == 200

            await client.post(
                "/api/runs",
                json={"company_name": "AlphaCo", "mode": "dual", "scenario_text": "Raise price 10%"},
                headers={"X-Session-Id": "sess-alpha"},
            )
            await client.post(
                "/api/runs",
                json={"company_name": "BetaCo", "mode": "dual", "scenario_text": "Add enterprise tier"},
                headers={"X-Session-Id": "sess-beta"},
            )
            await asyncio.sleep(0.05)

            alpha_runs = (await client.get("/api/runs", headers={"X-Session-Id": "sess-alpha"})).json()
            beta_runs = (await client.get("/api/runs", headers={"X-Session-Id": "sess-beta"})).json()
            assert (await client.get("/api/runs")).json() == []
            assert [r["company_name"] for r in alpha_runs] == ["AlphaCo"]
            assert [r["company_name"] for r in beta_runs] == ["BetaCo"]
    finally:
        main_mod.get_db = orig_get_db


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
