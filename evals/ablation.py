"""Ablation study runner: measures the effect of Skeptic auditing and Blind Persona generation.

Usage:
    cd backend
    python ../evals/ablation.py
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.analyst import cluster_themes  # noqa: E402
from app.agents.orchestrator import event_bus, execute_run  # noqa: E402
from app.db import get_db  # noqa: E402
from app.providers.budget import BudgetManager  # noqa: E402
from app.providers.llm import BYOKKeys, LLMRouter  # noqa: E402
from app.schemas import CreateRunRequest, PersonaReaction  # noqa: E402

ABLATION_CONFIGS = [
    {"name": "full_system", "use_skeptic": True, "blind_personas": True},
    {"name": "no_skeptic", "use_skeptic": False, "blind_personas": True},
    {"name": "non_blind_personas", "use_skeptic": True, "blind_personas": False},
    {"name": "naive_baseline", "use_skeptic": False, "blind_personas": False},
]

DEFAULT_SCENARIO = CreateRunRequest(
    company_name="Spotify",
    ticker="SPOT",
    mode="dual",
    scenario_text="Increase Individual Premium price by $3/month immediately with no legacy grandfathering.",
    population_size=16,
    max_rounds=1,
)


async def run_ablation_suite(
    *,
    db_path: str,
    scenario: CreateRunRequest = DEFAULT_SCENARIO,
    repeats: int = 3,
    keys: BYOKKeys | None = None,
    llm_factory: Any | None = None,
    tools_override: Any | None = None,
) -> dict[str, Any]:
    """Run identical scenario N times across the 2x2 (Skeptic x Blind Personas) ablation matrix."""
    db_root = Path(db_path)
    cells: list[dict[str, Any]] = []
    summaries: list[dict[str, Any]] = []

    for cfg in ABLATION_CONFIGS:
        cfg_runs: list[dict[str, Any]] = []
        for rep_idx in range(max(1, repeats)):
            # Use isolated DB per repeat so blind persona/research caches do not leak across repeats
            rep_db_file = db_root.with_name(f"{db_root.stem}_{cfg['name']}_{rep_idx}.db")
            if rep_db_file.exists():
                rep_db_file.unlink()
            db = get_db(str(rep_db_file))
            await db.init()

            run_id = str(uuid.uuid4())
            req = scenario.model_copy(
                update={"use_skeptic": cfg["use_skeptic"], "blind_personas": cfg["blind_personas"], "max_rounds": 1}
            )
            await db.execute(
                """
                INSERT INTO runs
                    (id, created_at, company_name, ticker, mode, scenario_text, status, use_skeptic, blind_personas)
                VALUES (?, ?, ?, ?, ?, ?, 'running', ?, ?)
                """,
                (
                    run_id,
                    datetime.now(timezone.utc).isoformat(),
                    req.company_name,
                    req.ticker,
                    req.mode,
                    req.scenario_text,
                    1 if req.use_skeptic else 0,
                    1 if req.blind_personas else 0,
                ),
            )
            llm = llm_factory(cfg) if llm_factory else LLMRouter(keys=keys or BYOKKeys(), budget=BudgetManager())
            out = await execute_run(
                run_id=run_id,
                req=req,
                keys=keys or BYOKKeys(),
                db=db,
                llm_override=llm,
                tools_override=tools_override,
                confirm_winner=False,
            )
            r0 = out["variants"][0]
            rx_rows = await db.fetchall(
                "SELECT persona_id, panel_type, sentiment_score, sentiment_label, action_intent, reasoning_text, cited_metrics_json "
                "FROM reactions WHERE run_id = ? AND strategy_id = ?",
                (run_id, r0.id),
            )
            inv_rows = [r for r in rx_rows if r["panel_type"] == "investor"]
            cited_inv = sum(1 for r in inv_rows if len(json.loads(r["cited_metrics_json"] or "[]")) > 0)
            citation_pct = round((cited_inv / len(inv_rows)) * 100.0, 1) if inv_rows else 100.0

            objections = [
                PersonaReaction(
                    persona_id=r["persona_id"],
                    panel_type=r["panel_type"],
                    sentiment_score=float(r["sentiment_score"]),
                    sentiment_label=r["sentiment_label"],
                    action_intent=r["action_intent"],
                    reasoning=r["reasoning_text"] or "",
                )
                for r in rx_rows
                if r["sentiment_label"] == "negative" or r["action_intent"] == "churn_or_sell"
            ]
            cust_obj_clusters = len(cluster_themes(objections, "customer"))
            inv_obj_clusters = len(cluster_themes(objections, "investor"))
            distinct_objection_clusters = cust_obj_clusters + inv_obj_clusters

            crit_events = [e["data"] for e in event_bus._history.get(run_id, []) if e["event"] == "critique"]
            rejections = sum(1 for c in crit_events if not c.get("passed", True))

            entry = {
                "config": cfg["name"],
                "repeat": rep_idx + 1,
                "run_id": run_id,
                "use_skeptic": cfg["use_skeptic"],
                "blind_personas": cfg["blind_personas"],
                "customer_polarization": r0.customer_metrics.polarization_index if r0.customer_metrics else None,
                "customer_indifferent_pct": r0.customer_metrics.indifferent_pct if r0.customer_metrics else None,
                "investor_polarization": r0.investor_metrics.polarization_index if r0.investor_metrics else None,
                "investor_citation_compliance_pct": citation_pct,
                "distinct_objection_clusters": distinct_objection_clusters,
                "customer_objection_clusters": cust_obj_clusters,
                "investor_objection_clusters": inv_obj_clusters,
                "combined_alignment_score": r0.alignment.combined_alignment_score if r0.alignment else None,
                "skeptic_rejections": rejections,
                "verdict": r0.alignment.verdict if r0.alignment else None,
            }
            cells.append(entry)
            cfg_runs.append(entry)

        def _mean_sd(field: str) -> dict[str, float]:
            vals = [float(r[field]) for r in cfg_runs if r.get(field) is not None]
            if not vals:
                return {"mean": 0.0, "sd": 0.0}
            ddof = 1 if len(vals) >= 2 else 0
            return {
                "mean": round(float(np.mean(vals)), 3),
                "sd": round(float(np.std(vals, ddof=ddof)), 3),
            }

        verdict_counts: dict[str, int] = {}
        for r in cfg_runs:
            v = str(r.get("verdict") or "Unknown")
            verdict_counts[v] = verdict_counts.get(v, 0) + 1

        summaries.append(
            {
                "config": cfg["name"],
                "repeats": len(cfg_runs),
                "use_skeptic": cfg["use_skeptic"],
                "blind_personas": cfg["blind_personas"],
                "customer_polarization": _mean_sd("customer_polarization"),
                "customer_indifferent_pct": _mean_sd("customer_indifferent_pct"),
                "investor_polarization": _mean_sd("investor_polarization"),
                "investor_citation_compliance_pct": _mean_sd("investor_citation_compliance_pct"),
                "distinct_objection_clusters": _mean_sd("distinct_objection_clusters"),
                "combined_alignment_score": _mean_sd("combined_alignment_score"),
                "skeptic_rejections_total": sum(int(r["skeptic_rejections"]) for r in cfg_runs),
                "verdict_counts": verdict_counts,
            }
        )

    return {
        "eval_type": "ablation",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "company": scenario.company_name,
        "ticker": scenario.ticker,
        "scenario_text": scenario.scenario_text,
        "repeats_per_config": repeats,
        "summaries": summaries,
        "cells": cells,
    }


async def _main() -> int:
    parser = argparse.ArgumentParser(description="Run Market Mirror ablation suite.")
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--out-dir", default=str(REPO_ROOT / "evals" / "results"))
    args = parser.parse_args()

    load_dotenv(BACKEND_DIR / ".env")
    keys = BYOKKeys(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        groq_api_key=os.getenv("GROQ_API_KEY", "").strip(),
        openai_compat_api_key=os.getenv("OPENAI_COMPAT_API_KEY", "").strip(),
        openai_compat_base_url=os.getenv("OPENAI_COMPAT_BASE_URL", "").strip(),
    )
    if not keys.gemini_api_key and not keys.groq_api_key and not keys.openai_compat_api_key:
        print("ERROR: Set GEMINI_API_KEY, GROQ_API_KEY, and/or OPENAI_COMPAT_API_KEY to run live ablation.", file=sys.stderr)
        return 1

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    reports_dir = REPO_ROOT / "evals" / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)

    report = await run_ablation_suite(db_path=str(out_dir / "ablation.db"), repeats=args.repeats, keys=keys)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = out_dir / f"ablation_{ts}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    committed_path = reports_dir / "ablation_spotify.json"
    committed_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Saved: {out_path} & {committed_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))
