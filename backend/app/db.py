"""Async SQLite persistence and TTL cache for Market Mirror."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any
import aiosqlite

from app.config import get_settings


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS runs (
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
    confirmation_json TEXT,
    constraint_warning TEXT DEFAULT '',
    error_message TEXT,
    optimize_for TEXT DEFAULT 'balanced'
);

CREATE TABLE IF NOT EXISTS personas (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    panel_type TEXT NOT NULL,
    archetype_name TEXT NOT NULL,
    name TEXT NOT NULL,
    demographics_json TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS strategies (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    round_num INTEGER NOT NULL,
    label TEXT NOT NULL,
    strategy_text TEXT NOT NULL,
    rationale TEXT DEFAULT '',
    constraint_satisfied INTEGER DEFAULT 1,
    constraint_status TEXT DEFAULT 'unverified',
    constraint_note TEXT DEFAULT '',
    covered_persona_ids_json TEXT DEFAULT '[]',
    coverage_pct REAL DEFAULT 100.0,
    audit_unresolved INTEGER DEFAULT 0,
    customer_metrics_json TEXT,
    investor_metrics_json TEXT,
    alignment_json TEXT,
    themes_json TEXT,
    is_winner INTEGER DEFAULT 0,
    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reactions (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    round_num INTEGER NOT NULL,
    strategy_id TEXT NOT NULL,
    persona_id TEXT NOT NULL,
    panel_type TEXT NOT NULL,
    sentiment_score REAL NOT NULL,
    sentiment_label TEXT NOT NULL,
    action_intent TEXT NOT NULL,
    willingness_to_pay_delta_pct REAL DEFAULT 0.0,
    cited_metrics_json TEXT DEFAULT '[]',
    reasoning_text TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_steps (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    round_num INTEGER DEFAULT 0,
    agent_name TEXT NOT NULL,
    tool_name TEXT,
    input_summary TEXT DEFAULT '',
    output_summary TEXT DEFAULT '',
    latency_ms REAL DEFAULT 0.0,
    tokens_used INTEGER DEFAULT 0,
    model_used TEXT DEFAULT '',
    trace_id TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS research_cache (
    cache_key TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    expires_at REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_personas_run ON personas(run_id);
CREATE INDEX IF NOT EXISTS idx_strategies_run ON strategies(run_id);
CREATE INDEX IF NOT EXISTS idx_reactions_run_strat ON reactions(run_id, strategy_id);
CREATE INDEX IF NOT EXISTS idx_steps_run ON agent_steps(run_id);
"""


SCHEMA_VERSION = 2

EXPECTED_COLUMNS: dict[str, dict[str, str]] = {
    "runs": {
        "pasted_context": "TEXT DEFAULT ''",
        "is_prebaked": "INTEGER DEFAULT 0",
        "use_skeptic": "INTEGER DEFAULT 1",
        "blind_personas": "INTEGER DEFAULT 1",
        "as_of_date": "TEXT",
        "trace_id": "TEXT DEFAULT ''",
        "company_profile_json": "TEXT",
        "financial_baseline_json": "TEXT",
        "budget_summary_json": "TEXT",
        "confirmation_json": "TEXT",
        "constraint_warning": "TEXT DEFAULT ''",
        "error_message": "TEXT",
        "optimize_for": "TEXT DEFAULT 'balanced'",
    },
    "strategies": {
        "rationale": "TEXT DEFAULT ''",
        "constraint_satisfied": "INTEGER DEFAULT 1",
        "constraint_status": "TEXT DEFAULT 'unverified'",
        "constraint_note": "TEXT DEFAULT ''",
        "covered_persona_ids_json": "TEXT DEFAULT '[]'",
        "coverage_pct": "REAL DEFAULT 100.0",
        "audit_unresolved": "INTEGER DEFAULT 0",
        "customer_metrics_json": "TEXT",
        "investor_metrics_json": "TEXT",
        "alignment_json": "TEXT",
        "themes_json": "TEXT",
        "is_winner": "INTEGER DEFAULT 0",
    },
    "reactions": {
        "willingness_to_pay_delta_pct": "REAL DEFAULT 0.0",
        "cited_metrics_json": "TEXT DEFAULT '[]'",
    },
    "agent_steps": {
        "round_num": "INTEGER DEFAULT 0",
        "tool_name": "TEXT",
        "input_summary": "TEXT DEFAULT ''",
        "output_summary": "TEXT DEFAULT ''",
        "latency_ms": "REAL DEFAULT 0.0",
        "tokens_used": "INTEGER DEFAULT 0",
        "model_used": "TEXT DEFAULT ''",
        "trace_id": "TEXT DEFAULT ''",
    },
}


PREBAKED_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "prebaked_runs.db"


class Database:
    """Async SQLite wrapper with WAL mode, schema bootstrap, migrations, and pre-baked seed loading."""

    def __init__(self, db_path: str | None = None) -> None:
        settings = get_settings()
        self.db_path = db_path or settings.database_path
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)

    async def init(self) -> None:
        async with aiosqlite.connect(self.db_path) as conn:
            await conn.execute("PRAGMA journal_mode=WAL;")
            await conn.execute("PRAGMA busy_timeout=5000;")
            await conn.execute("PRAGMA foreign_keys = ON;")
            await conn.executescript(SCHEMA_SQL)
            await self._migrate_schema(conn)
            await self._load_prebaked_if_empty(conn)
            await conn.commit()

    async def _load_prebaked_if_empty(self, conn: aiosqlite.Connection) -> None:
        """Auto-load real pre-recorded runs into a fresh empty DB when prebaked_runs.db exists."""
        if not PREBAKED_DB_PATH.exists():
            return
        try:
            if Path(self.db_path).resolve() == PREBAKED_DB_PATH.resolve():
                return
        except OSError:
            pass
        async with conn.execute("SELECT COUNT(*) FROM runs;") as cur:
            row = await cur.fetchone()
            if row and int(row[0]) > 0:
                return

        async with aiosqlite.connect(str(PREBAKED_DB_PATH)) as src:
            src.row_factory = aiosqlite.Row
            for table in ("runs", "personas", "strategies", "reactions", "agent_steps"):
                async with src.execute(f"SELECT * FROM {table};") as cur:
                    src_rows = await cur.fetchall()
                if not src_rows:
                    continue
                cols = list(src_rows[0].keys())
                placeholders = ", ".join("?" for _ in cols)
                col_list = ", ".join(cols)
                values = [tuple(r[c] for c in cols) for r in src_rows]
                await conn.executemany(
                    f"INSERT OR IGNORE INTO {table} ({col_list}) VALUES ({placeholders});",
                    values,
                )
            await conn.execute("UPDATE runs SET is_prebaked = 1;")

    async def _migrate_schema(self, conn: aiosqlite.Connection) -> None:
        """Idempotently add any missing columns to pre-existing SQLite tables and bump user_version."""
        async with conn.execute("PRAGMA user_version;") as cur:
            row = await cur.fetchone()
            current_version = int(row[0]) if row else 0

        for table_name, columns in EXPECTED_COLUMNS.items():
            async with conn.execute(f"PRAGMA table_info({table_name});") as cur:
                existing_cols = {r[1] for r in await cur.fetchall()}
            for col_name, col_def in columns.items():
                if col_name not in existing_cols:
                    await conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def};")

        if current_version < SCHEMA_VERSION:
            await conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION};")

    async def execute(self, query: str, params: tuple[Any, ...] = ()) -> None:
        async with aiosqlite.connect(self.db_path) as conn:
            await conn.execute("PRAGMA foreign_keys = ON;")
            await conn.execute(query, params)
            await conn.commit()

    async def executemany(self, query: str, rows: list[tuple[Any, ...]]) -> None:
        if not rows:
            return
        async with aiosqlite.connect(self.db_path) as conn:
            await conn.execute("PRAGMA foreign_keys = ON;")
            await conn.executemany(query, rows)
            await conn.commit()

    async def fetchone(self, query: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
        async with aiosqlite.connect(self.db_path) as conn:
            conn.row_factory = aiosqlite.Row
            async with conn.execute(query, params) as cursor:
                row = await cursor.fetchone()
                return dict(row) if row else None

    async def fetchall(self, query: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
        async with aiosqlite.connect(self.db_path) as conn:
            conn.row_factory = aiosqlite.Row
            async with conn.execute(query, params) as cursor:
                rows = await cursor.fetchall()
                return [dict(r) for r in rows]

    async def get_cache(self, cache_key: str) -> dict[str, Any] | None:
        row = await self.fetchone(
            "SELECT payload_json, expires_at FROM research_cache WHERE cache_key = ?",
            (cache_key,),
        )
        if not row:
            return None
        if row["expires_at"] < time.time():
            await self.execute("DELETE FROM research_cache WHERE cache_key = ?", (cache_key,))
            return None
        return json.loads(row["payload_json"])

    async def set_cache(self, cache_key: str, payload: dict[str, Any], ttl_seconds: int | None = None) -> None:
        ttl = ttl_seconds or get_settings().cache_ttl_seconds
        expires_at = time.time() + ttl
        await self.execute(
            """
            INSERT INTO research_cache (cache_key, payload_json, expires_at)
            VALUES (?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
                payload_json = excluded.payload_json,
                expires_at = excluded.expires_at
            """,
            (cache_key, json.dumps(payload), expires_at),
        )


_db_instance: Database | None = None


def get_db(db_path: str | None = None) -> Database:
    """Return singleton Database instance (or custom path for tests)."""
    global _db_instance
    if db_path is not None:
        return Database(db_path=db_path)
    if _db_instance is None:
        _db_instance = Database()
    return _db_instance
