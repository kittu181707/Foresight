"""Build backend/data/prebaked_runs.db strictly from real executed run DBs.

Usage:
    cd backend
    python scripts/build_prebaked_db.py
"""

from __future__ import annotations

import asyncio
import json
import sqlite3
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
OUTPUT_DB = BACKEND_DIR / "data" / "prebaked_runs.db"

import sys

sys.path.insert(0, str(BACKEND_DIR))
from app.db import get_db  # noqa: E402


async def build_prebaked_database(sources: list[tuple[Path, str | None]]) -> int:
    """Copy completed real runs from source SQLite DBs into backend/data/prebaked_runs.db."""
    if OUTPUT_DB.exists():
        OUTPUT_DB.unlink()
    for ext in ("-wal", "-shm"):
        p = Path(f"{OUTPUT_DB}{ext}")
        if p.exists():
            p.unlink()

    dst_db = get_db(str(OUTPUT_DB))
    await dst_db.init()

    copied_runs = 0
    dst = sqlite3.connect(str(OUTPUT_DB))
    try:
        dst.execute("PRAGMA foreign_keys = ON;")
        for src_path, preferred_ticker in sources:
            if not src_path.exists():
                continue
            src = sqlite3.connect(str(src_path))
            try:
                src.row_factory = sqlite3.Row
                query = "SELECT id FROM runs WHERE status = 'completed'"
                params: tuple[str, ...] = ()
                if preferred_ticker:
                    query += " AND UPPER(ticker) = UPPER(?)"
                    params = (preferred_ticker,)
                query += " ORDER BY created_at DESC LIMIT 1;"
                row = src.execute(query, params).fetchone()
                if not row:
                    continue
                run_id = str(row["id"])

                for table in ("runs", "personas", "strategies", "reactions", "agent_steps"):
                    id_col = "id" if table == "runs" else "run_id"
                    rows = src.execute(f"SELECT * FROM {table} WHERE {id_col} = ?;", (run_id,)).fetchall()
                    if not rows:
                        continue
                    cols = list(rows[0].keys())
                    placeholders = ", ".join("?" for _ in cols)
                    col_list = ", ".join(cols)
                    values = []
                    for r in rows:
                        row_vals = [r[c] for c in cols]
                        if table == "runs" and "is_prebaked" in cols:
                            row_vals[cols.index("is_prebaked")] = 1
                        values.append(tuple(row_vals))
                    dst.executemany(
                        f"INSERT OR REPLACE INTO {table} ({col_list}) VALUES ({placeholders});",
                        values,
                    )
                copied_runs += 1
            finally:
                src.close()
        dst.commit()
    finally:
        dst.close()

    # Checkpoint WAL back into main file so a single clean .db binary can be committed
    fin = sqlite3.connect(str(OUTPUT_DB))
    try:
        fin.execute("PRAGMA wal_checkpoint(TRUNCATE);")
        fin.execute("PRAGMA journal_mode=DELETE;")
        fin.commit()
    finally:
        fin.close()

    print(f"Built {OUTPUT_DB} with {copied_runs} real pre-baked run(s).")
    return copied_runs


async def _main() -> int:
    results_dir = REPO_ROOT / "evals" / "results"
    sources: list[tuple[Path, str | None]] = [
        (results_dir / "smoke_live.db", "ANT"),
        (results_dir / "consistency_run_0.db", "NFLX"),
    ]
    count = await build_prebaked_database(sources)
    return 0 if count > 0 else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))
