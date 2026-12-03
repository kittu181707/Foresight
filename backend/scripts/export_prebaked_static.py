"""Export the real pre-recorded runs as static JSON for the frontend.

Why: the hosted frontend must be able to show a *real* example run even when the backend is
asleep, quota-limited or not deployed. The JSON files are derived 1:1 from backend/data/prebaked_runs.db
through the same API handlers the live UI uses (no hand-edited numbers).

Usage:
    cd backend
    python scripts/export_prebaked_static.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
OUT_DIR = REPO_ROOT / "frontend" / "public" / "prebaked"

sys.path.insert(0, str(BACKEND_DIR))


async def export() -> list[dict]:
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["DATABASE_PATH"] = str(Path(tmp) / "export.db")
        from app.config import get_settings

        get_settings.cache_clear()  # type: ignore[attr-defined]
        from app.db import get_db
        from app.main import compare_round0_vs_winner, get_run_detail

        db = get_db()
        await db.init()  # auto-loads prebaked_runs.db into the empty temp DB
        rows = await db.fetchall("SELECT id FROM runs WHERE is_prebaked = 1 ORDER BY created_at ASC")
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        for old in OUT_DIR.glob("*.json"):
            old.unlink()

        index: list[dict] = []
        for row in rows:
            run_id = row["id"]
            detail = await get_run_detail(run_id)
            compare = await compare_round0_vs_winner(run_id)
            run = detail["run"]
            # Never ship anything beyond what the live API exposes; drop internal trace ids' secrets (none) but keep content.
            (OUT_DIR / f"{run_id}.json").write_text(
                json.dumps({"detail": detail, "compare": compare}, indent=1, ensure_ascii=False),
                encoding="utf-8",
            )
            index.append(
                {
                    "id": run_id,
                    "company_name": run["company_name"],
                    "ticker": run["ticker"],
                    "created_at": run["created_at"],
                    "scenario_text": run["scenario_text"],
                    "verdict": (compare["winner"].get("alignment") or {}).get("verdict"),
                    "verdict_reliability": compare["verdict_reliability"]["status"],
                }
            )
        (OUT_DIR / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False), encoding="utf-8")
        return index


if __name__ == "__main__":
    items = asyncio.run(export())
    print(f"Exported {len(items)} real pre-recorded run(s) to {OUT_DIR}")
    for it in items:
        print(" -", it["company_name"], it["ticker"], it["verdict"], it["verdict_reliability"])
