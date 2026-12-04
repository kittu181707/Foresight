"""Consistency study runner: executes identical scenarios N times and reports verdict stability & score spread.

Usage:
    cd backend
    python ../evals/consistency.py --runs 3
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.orchestrator import execute_run  # noqa: E402
from app.db import get_db  # noqa: E402
from app.providers.budget import BudgetManager  # noqa: E402
from app.providers.llm import BYOKKeys, LLMRouter  # noqa: E402
from app.schemas import CreateRunRequest  # noqa: E402

DEFAULT_SCENARIO = CreateRunRequest(
    company_name="Netflix",
    ticker="NFLX",
    mode="dual",
    scenario_text="Charge $7.99/month per extra household member outside primary residence.",
    population_size=16,
    max_rounds=2,
)


async def run_consistency_suite(
    *,
    work_dir: str,
    n_runs: int = 3,
    scenario: CreateRunRequest = DEFAULT_SCENARIO,
    keys: BYOKKeys | None = None,
    llm_factory: Any | None = None,
    tools_override: Any | None = None,
) -> dict[str, Any]:
    """Run the same scenario N times in isolated DBs (preventing cache artifacts) and measure spread."""
    work_path = Path(work_dir)
    work_path.mkdir(parents=True, exist_ok=True)

    runs_out: list[dict[str, Any]] = []
    for idx in range(n_runs):
        db = get_db(str(work_path / f"consistency_run_{idx}.db"))
        await db.init()
        run_id = str(uuid.uuid4())
        await db.execute(
            """
            INSERT INTO runs (id, created_at, company_name, ticker, mode, scenario_text, status)
            VALUES (?, ?, ?, ?, ?, ?, 'running')
            """,
            (run_id, datetime.now(timezone.utc).isoformat(), scenario.company_name, scenario.ticker, scenario.mode, scenario.scenario_text),
        )
        llm = llm_factory(idx) if llm_factory else LLMRouter(keys=keys or BYOKKeys(), budget=BudgetManager())
        out = await execute_run(
            run_id=run_id,
            req=scenario,
            keys=keys or BYOKKeys(),
            db=db,
            llm_override=llm,
            tools_override=tools_override,
        )
        winner = out["winner"]
        runs_out.append(
            {
                "repeat": idx + 1,
                "run_id": run_id,
                "winner_label": winner.label if winner else None,
                "alignment_score": winner.alignment.combined_alignment_score if (winner and winner.alignment) else 0.0,
                "verdict": winner.alignment.verdict if (winner and winner.alignment) else None,
                "quadrant": winner.alignment.quadrant if (winner and winner.alignment) else None,
            }
        )

    scores = [float(r["alignment_score"]) for r in runs_out]
    verdicts = [str(r["verdict"]) for r in runs_out if r["verdict"]]
    verdict_counts = dict(Counter(verdicts))
    top_count = max(verdict_counts.values()) if verdict_counts else 0
    stability_pct = round((top_count / max(len(verdicts), 1)) * 100.0, 1)

    return {
        "eval_type": "consistency",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "company": scenario.company_name,
        "n_runs": n_runs,
        "mean_alignment_score": round(float(np.mean(scores)), 2) if scores else 0.0,
        "std_alignment_score": round(float(np.std(scores, ddof=0)), 2) if scores else 0.0,
        "min_alignment_score": min(scores) if scores else 0.0,
        "max_alignment_score": max(scores) if scores else 0.0,
        "verdict_counts": verdict_counts,
        "verdict_stability_pct": stability_pct,
        "runs": runs_out,
    }


async def _main() -> int:
    parser = argparse.ArgumentParser(description="Run Market Mirror multi-run consistency suite.")
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--out-dir", default=str(REPO_ROOT / "evals" / "results"))
    args = parser.parse_args()

    os.environ["APP_ENVIRONMENT"] = "development"
    load_dotenv(BACKEND_DIR / ".env")
    keys = BYOKKeys(
        gemini_api_key=os.getenv("GEMINI_DEV_API_KEY", "").strip(),
        groq_api_key=os.getenv("GROQ_API_KEY", "").strip(),
    )
    if not keys.gemini_api_key and not keys.groq_api_key:
        print("ERROR: Set GEMINI_DEV_API_KEY or GROQ_API_KEY to run live consistency eval.", file=sys.stderr)
        return 1

    out_dir = Path(args.out_dir)
    reports_dir = REPO_ROOT / "evals" / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    report = await run_consistency_suite(work_dir=str(out_dir), n_runs=args.runs, keys=keys)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = out_dir / f"consistency_{ts}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    committed_path = reports_dir / "consistency_netflix.json"
    committed_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Saved: {out_path} & {committed_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))
