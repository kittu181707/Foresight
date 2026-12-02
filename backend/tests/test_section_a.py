"""Tests for Section A: proxy-aware IP rate limiting, partial BYOK, DB migration, and event bus cleanup."""

from __future__ import annotations

import asyncio
import time
from typing import Any

import aiosqlite
import pytest
from httpx import ASGITransport, AsyncClient

import app.main as main_mod
from app.agents.orchestrator import RunEventBus
from app.config import Settings
from app.db import SCHEMA_VERSION, get_db
from app.main import MAX_SERVER_RUNS_PER_IP_HOUR, _prune_ip_timestamps, app


@pytest.mark.asyncio
async def test_xff_trust_flag_hourly_limit_and_partial_byok(tmp_path, monkeypatch) -> None:
    db = get_db(str(tmp_path / "sec_a.db"))
    await db.init()

    orig_get_db = main_mod.get_db
    orig_exec = main_mod.execute_run
    main_mod.get_db = lambda: db
    main_mod._IP_RUN_TIMESTAMPS.clear()

    async def noop_exec(*, run_id: str, **kwargs: Any) -> dict[str, Any]:
        await db.execute("UPDATE runs SET status = 'completed' WHERE id = ?", (run_id,))
        return {}

    main_mod.execute_run = noop_exec  # type: ignore[assignment]

    try:
        # 1. Untrusted proxy: two different X-Forwarded-For IPs share request.client.host bucket
        monkeypatch.setattr(main_mod, "get_settings", lambda: Settings(trust_proxy_headers=False))
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            for i in range(MAX_SERVER_RUNS_PER_IP_HOUR):
                xff = "203.0.113.10" if i % 2 == 0 else "203.0.113.99"
                r = await client.post(
                    "/api/runs",
                    headers={"X-Forwarded-For": xff},
                    json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
                )
                assert r.status_code == 200
                await asyncio.sleep(0)  # let noop_exec finish & discard from _ACTIVE_TASKS

            # 11th request from second XFF IP must 429 because proxy headers are NOT trusted
            r_429 = await client.post(
                "/api/runs",
                headers={"X-Forwarded-For": "203.0.113.99"},
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_429.status_code == 429

            # Partial BYOK (only Gemini key, or dummy Groq key) must STILL hit server-key 429!
            r_partial = await client.post(
                "/api/runs",
                headers={"X-Forwarded-For": "203.0.113.99", "X-Gemini-Key": "AIzaValidLookingKey12345"},
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_partial.status_code == 429

            r_dummy = await client.post(
                "/api/runs",
                headers={
                    "X-Forwarded-For": "203.0.113.99",
                    "X-Gemini-Key": "AIzaValidLookingKey12345",
                    "X-Groq-Key": "dummy-key",
                },
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_dummy.status_code == 429

            # Full valid BYOK (both Gemini and Groq keys) unlocks higher tier!
            r_full = await client.post(
                "/api/runs",
                headers={
                    "X-Forwarded-For": "203.0.113.99",
                    "X-Gemini-Key": "AIzaValidLookingKey12345",
                    "X-Groq-Key": "gsk_ValidLookingKey12345",
                },
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_full.status_code == 200
            await asyncio.sleep(0)

        # 2. Trusted 2-hop proxy: reads parts[-2] from the right (ignores spoofed leftmost if extra hops exist)
        main_mod._IP_RUN_TIMESTAMPS.clear()
        monkeypatch.setattr(main_mod, "get_settings", lambda: Settings(trust_proxy_headers=True, trusted_proxy_hops=2))
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            for _ in range(MAX_SERVER_RUNS_PER_IP_HOUR):
                r = await client.post(
                    "/api/runs",
                    headers={"X-Forwarded-For": "198.51.100.1, 10.0.0.1"},
                    json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
                )
                assert r.status_code == 200
                await asyncio.sleep(0)

            r_blocked = await client.post(
                "/api/runs",
                headers={"X-Forwarded-For": "198.51.100.1, 10.0.0.1"},
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_blocked.status_code == 429

            # Different first-hop IP succeeds cleanly
            r_other_ip = await client.post(
                "/api/runs",
                headers={"X-Forwarded-For": "198.51.100.2, 10.0.0.1"},
                json={"company_name": "Acme", "mode": "customer", "scenario_text": "Test $10 plan", "population_size": 12},
            )
            assert r_other_ip.status_code == 200
            await asyncio.sleep(0)

        # 3. Pruning deletes stale IP keys completely
        main_mod._IP_RUN_TIMESTAMPS.clear()
        old_ts = time.time() - 4000.0
        main_mod._IP_RUN_TIMESTAMPS["stale.ip"] = [old_ts]
        main_mod._IP_RUN_TIMESTAMPS["fresh.ip"] = [time.time()]
        _prune_ip_timestamps(time.time())
        assert "stale.ip" not in main_mod._IP_RUN_TIMESTAMPS
        assert "fresh.ip" in main_mod._IP_RUN_TIMESTAMPS
    finally:
        main_mod.get_db = orig_get_db
        main_mod.execute_run = orig_exec  # type: ignore[assignment]
        main_mod._IP_RUN_TIMESTAMPS.clear()
        main_mod._ACTIVE_TASKS.clear()


@pytest.mark.asyncio
async def test_old_schema_migration_is_idempotent(tmp_path) -> None:
    db_path = str(tmp_path / "legacy_c173dbd.db")
    # Hand-create the OLD schema from commit c173dbd (no constraint_*, coverage_*, confirmation_json, etc.)
    async with aiosqlite.connect(db_path) as conn:
        await conn.executescript(
            """
            CREATE TABLE runs (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                company_name TEXT NOT NULL,
                ticker TEXT,
                mode TEXT NOT NULL,
                scenario_text TEXT NOT NULL,
                pasted_context TEXT DEFAULT '',
                status TEXT NOT NULL,
                is_prebaked INTEGER DEFAULT 0,
                use_skeptic INTEGER DEFAULT 1,
                blind_personas INTEGER DEFAULT 1,
                as_of_date TEXT,
                trace_id TEXT DEFAULT '',
                company_profile_json TEXT,
                financial_baseline_json TEXT,
                budget_summary_json TEXT,
                error_message TEXT
            );
            CREATE TABLE strategies (
                id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                round_num INTEGER NOT NULL,
                label TEXT NOT NULL,
                strategy_text TEXT NOT NULL,
                rationale TEXT DEFAULT '',
                customer_metrics_json TEXT,
                investor_metrics_json TEXT,
                alignment_json TEXT,
                themes_json TEXT,
                is_winner INTEGER DEFAULT 0
            );
            INSERT INTO runs (id, created_at, company_name, mode, scenario_text, status)
            VALUES ('old-run', '2026-12-01T00:00:00Z', 'OldCo', 'dual', 'Old scenario', 'completed');
            """
        )
        await conn.commit()

    db = get_db(db_path)
    await db.init()
    await db.init()  # Second call must remain idempotent

    ver_row = await db.fetchone("PRAGMA user_version;")
    assert list(ver_row.values())[0] == SCHEMA_VERSION

    await db.execute(
        """
        INSERT INTO strategies
            (id, run_id, round_num, label, strategy_text, constraint_satisfied, constraint_status,
             constraint_note, covered_persona_ids_json, coverage_pct, audit_unresolved)
        VALUES ('s-new', 'old-run', 1, 'Migrated', 'New text', 1, 'satisfied', 'ok', '["p1"]', 92.5, 0)
        """
    )
    row = await db.fetchone("SELECT * FROM strategies WHERE id = 's-new'")
    assert row is not None
    assert row["constraint_status"] == "satisfied"
    assert row["coverage_pct"] == 92.5
    assert row["audit_unresolved"] == 0


@pytest.mark.asyncio
async def test_event_bus_tracks_strong_cleanup_task_reference() -> None:
    bus = RunEventBus(max_runs=10, ttl_after_done_sec=0.05)
    await bus.publish("run-clean", "complete", {"ok": True})
    assert len(bus._cleanup_tasks) == 1
    await asyncio.sleep(0.1)
    assert len(bus._cleanup_tasks) == 0
    assert "run-clean" not in bus._history
