"""Historical pre-announcement backtest suite (6 cases including ANT short-history & explicit misses).

Usage:
    cd backend
    python ../evals/backtest.py
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.orchestrator import execute_run  # noqa: E402
from app.db import get_db  # noqa: E402
from app.providers.budget import BudgetManager  # noqa: E402
from app.providers.llm import BYOKKeys, LLMRouter  # noqa: E402
from app.schemas import CreateRunRequest  # noqa: E402


@dataclass(frozen=True)
class BacktestCase:
    """Historical decision bounded strictly by pre-announcement as_of_date."""

    case_id: str
    company_name: str
    ticker: str
    as_of_date: str
    scenario_text: str
    expected_customer_direction: str | None  # "positive" | "negative" | "mixed" | None (excluded)
    expected_investor_direction: str | None  # "positive" | "negative" | "mixed" | None (excluded)
    actual_outcome_summary: str
    source_citation: str
    short_history_check_only: bool = False


BACKTEST_CASES: list[BacktestCase] = [
    BacktestCase(
        case_id="nflx-2023-sharing",
        company_name="Netflix",
        ticker="NFLX",
        as_of_date="2023-05-22",
        scenario_text="Restrict password sharing outside primary household in the US and charge $7.99/mo per extra member.",
        expected_customer_direction="negative",
        expected_investor_direction="positive",
        actual_outcome_summary="Announced May 23, 2023 ($7.99/mo extra member); sharer backlash occurred alongside net subscriber growth and share rally.",
        source_citation="Netflix US Paid Sharing launch, May 23, 2023 (about.netflix.com / Washington Post)",
    ),
    BacktestCase(
        case_id="spot-2023-hike",
        company_name="Spotify",
        ticker="SPOT",
        as_of_date="2023-07-23",
        scenario_text="Raise Spotify Premium Individual price from $9.99 to $10.99/month in the US.",
        expected_customer_direction="mixed",
        expected_investor_direction="positive",
        actual_outcome_summary="Announced July 24, 2023 ($9.99 -> $10.99/mo US Individual); low churn and expanding ARPU/gross margin.",
        source_citation="Spotify Newsroom, July 24, 2023 (newsroom.spotify.com)",
    ),
    BacktestCase(
        case_id="unity-2023-runtime",
        company_name="Unity Software",
        ticker="U",
        as_of_date="2023-09-11",
        scenario_text="Introduce a retroactive per-install Runtime Fee on games exceeding revenue and install thresholds.",
        expected_customer_direction="negative",
        expected_investor_direction="negative",
        actual_outcome_summary="Announced Sept 12, 2023; severe developer boycott forced policy revision/cancellation and CEO departure.",
        source_citation="Unity Blog / Pricing Policy Update, Sept 12, 2023 (blog.unity.com)",
    ),
    BacktestCase(
        case_id="tsla-2023-cuts",
        company_name="Tesla",
        ticker="TSLA",
        as_of_date="2023-01-11",
        scenario_text="Cut Model 3 and Model Y prices by up to 20% in the US and Europe to defend delivery volume and qualify for EV tax credits.",
        expected_customer_direction="positive",
        expected_investor_direction="negative",
        actual_outcome_summary="Implemented Jan 12-13, 2023 (up to 20% off Model Y Long Range); boosted buyer demand while pressuring automotive gross margin.",
        source_citation="Tesla US Configurator Cuts, Jan 12-13, 2023 (Reuters / Business Insider / TechCrunch)",
    ),
    BacktestCase(
        case_id="pton-2022-repricing",
        company_name="Peloton Interactive",
        ticker="PTON",
        as_of_date="2022-04-13",
        scenario_text="Cut original Peloton Bike price by $300 (from $1,745 to $1,445 including delivery) while raising monthly All-Access membership fee from $39 to $44.",
        expected_customer_direction="negative",
        expected_investor_direction="negative",
        actual_outcome_summary="Announced April 14, 2022 (effective June 1 for subscription); turnaround remained pressured with weak hardware demand and churn concerns.",
        source_citation="Peloton Pricing Announcement, April 14, 2022 (onepeloton.com / TechCrunch)",
    ),
    BacktestCase(
        case_id="ant-2026-short-history",
        company_name="Anthropic",
        ticker="ANT",
        as_of_date="2026-11-28",
        scenario_text="Raise Claude Pro from $20/mo to $35/mo immediately and restrict flagship Opus model access exclusively to Enterprise seat contracts.",
        expected_customer_direction=None,
        expected_investor_direction=None,
        actual_outcome_summary="Short-history handling check only: Nasdaq IPO Nov 19, 2026 (<30 trading days); no historical ground truth label.",
        source_citation="Anthropic Nasdaq IPO (ANT), Nov 19, 2026 (anthropic.com / nasdaq.com)",
        short_history_check_only=True,
    ),
]


def _direction_from_score(score: float | None) -> str:
    if score is None:
        return "mixed"
    if score >= 8.0:
        return "positive"
    if score <= -8.0:
        return "negative"
    return "mixed"


def _strict_majority(preds: list[str]) -> str:
    counts = Counter(preds)
    top, cnt = counts.most_common(1)[0]
    return top if cnt > (len(preds) / 2.0) else "no_majority"


async def run_backtest_suite(
    *,
    db_path: str,
    cases: list[BacktestCase] | None = None,
    repeats: int = 3,
    keys: BYOKKeys | None = None,
    llm_factory: Any | None = None,
    tools_override: Any | None = None,
) -> dict[str, Any]:
    """Run each historical backtest N times under strict pre-announcement as_of_date cutoffs and report majority direction."""
    selected = cases or BACKTEST_CASES
    n_repeats = max(1, repeats)
    db_root = Path(db_path)

    results: list[dict[str, Any]] = []
    short_history_checks: list[dict[str, Any]] = []
    hits = 0
    customer_hits = 0
    investor_hits = 0
    short_history_handled = 0

    for case in selected:
        case_runs: list[dict[str, Any]] = []
        cust_preds: list[str] = []
        inv_preds: list[str] = []
        cust_scores: list[float] = []
        inv_scores: list[float] = []
        last_baseline_json: dict[str, Any] = {}

        for rep_idx in range(n_repeats):
            rep_db_file = db_root.with_name(f"{db_root.stem}_{case.case_id}_{rep_idx}.db")
            if rep_db_file.exists():
                rep_db_file.unlink()
            db = get_db(str(rep_db_file))
            await db.init()

            run_id = str(uuid.uuid4())
            req = CreateRunRequest(
                company_name=case.company_name,
                ticker=case.ticker,
                mode="dual",
                scenario_text=case.scenario_text,
                population_size=16,
                max_rounds=1,
                as_of_date=case.as_of_date,
            )
            await db.execute(
                """
                INSERT INTO runs
                    (id, created_at, company_name, ticker, mode, scenario_text, status, as_of_date)
                VALUES (?, ?, ?, ?, ?, ?, 'running', ?)
                """,
                (
                    run_id,
                    datetime.now(timezone.utc).isoformat(),
                    req.company_name,
                    req.ticker,
                    req.mode,
                    req.scenario_text,
                    req.as_of_date,
                ),
            )
            llm = llm_factory(case) if llm_factory else LLMRouter(keys=keys or BYOKKeys(), budget=BudgetManager())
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
            rep_cust_score = r0.alignment.customer_score if r0.alignment else None
            rep_inv_score = r0.alignment.investor_score if r0.alignment else None
            rep_cust_dir = _direction_from_score(rep_cust_score)
            rep_inv_dir = _direction_from_score(rep_inv_score)
            cust_preds.append(rep_cust_dir)
            inv_preds.append(rep_inv_dir)
            if rep_cust_score is not None:
                cust_scores.append(rep_cust_score)
            if rep_inv_score is not None:
                inv_scores.append(rep_inv_score)

            run_row = await db.fetchone("SELECT financial_baseline_json FROM runs WHERE id = ?", (run_id,))
            last_baseline_json = (
                json.loads(run_row["financial_baseline_json"]) if (run_row and run_row["financial_baseline_json"]) else {}
            )
            case_runs.append(
                {
                    "repeat": rep_idx + 1,
                    "run_id": run_id,
                    "predicted_customer_direction": rep_cust_dir,
                    "predicted_investor_direction": rep_inv_dir,
                    "customer_score": rep_cust_score,
                    "investor_score": rep_inv_score,
                    "verdict": r0.alignment.verdict if r0.alignment else None,
                }
            )

        pred_cust = _strict_majority(cust_preds)
        pred_inv = _strict_majority(inv_preds)
        mean_cust_score = round(sum(cust_scores) / len(cust_scores), 2) if cust_scores else None
        mean_inv_score = round(sum(inv_scores) / len(inv_scores), 2) if inv_scores else None
        if last_baseline_json.get("is_short_history"):
            short_history_handled += 1

        if case.short_history_check_only:
            short_history_checks.append(
                {
                    "case_id": case.case_id,
                    "company_name": case.company_name,
                    "ticker": case.ticker,
                    "as_of_date": case.as_of_date,
                    "label": "short-history handling check only",
                    "repeats": n_repeats,
                    "majority_customer_direction": pred_cust,
                    "majority_investor_direction": pred_inv,
                    "predicted_customer_direction": pred_cust,
                    "predicted_investor_direction": pred_inv,
                    "mean_customer_score": mean_cust_score,
                    "mean_investor_score": mean_inv_score,
                    "customer_score": case_runs[-1]["customer_score"],
                    "investor_score": case_runs[-1]["investor_score"],
                    "verdict": case_runs[-1]["verdict"],
                    "history_days": last_baseline_json.get("history_days"),
                    "is_short_history": bool(last_baseline_json.get("is_short_history")),
                    "short_history_note": last_baseline_json.get("short_history_note"),
                    "runs": case_runs,
                    "source_citation": case.source_citation,
                }
            )
            continue

        cust_hit = pred_cust == case.expected_customer_direction
        inv_hit = pred_inv == case.expected_investor_direction
        is_hit = cust_hit and inv_hit
        if cust_hit:
            customer_hits += 1
        if inv_hit:
            investor_hits += 1
        if is_hit:
            hits += 1

        results.append(
            {
                "case_id": case.case_id,
                "company_name": case.company_name,
                "ticker": case.ticker,
                "as_of_date": case.as_of_date,
                "repeats": n_repeats,
                "majority_customer_direction": pred_cust,
                "predicted_customer_direction": pred_cust,
                "expected_customer_direction": case.expected_customer_direction,
                "customer_hit": cust_hit,
                "majority_investor_direction": pred_inv,
                "predicted_investor_direction": pred_inv,
                "expected_investor_direction": case.expected_investor_direction,
                "investor_hit": inv_hit,
                "mean_customer_score": mean_cust_score,
                "mean_investor_score": mean_inv_score,
                "customer_score": case_runs[-1]["customer_score"],
                "investor_score": case_runs[-1]["investor_score"],
                "verdict": case_runs[-1]["verdict"],
                "is_short_history": bool(last_baseline_json.get("is_short_history")),
                "hit": is_hit,
                "runs": case_runs,
                "actual_outcome_summary": case.actual_outcome_summary,
                "source_citation": case.source_citation,
            }
        )

    evaluated_total = len(results)
    return {
        "eval_type": "backtest",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "repeats_per_case": n_repeats,
        "note": (
            f"Sanity check across 5 historical announcements ({n_repeats}x majority vote per case); "
            "excluded ANT from hit-rate math because post-IPO Nov 2026 outcome has no ground truth."
        ),
        "total_cases": evaluated_total,
        "hits": hits,
        "misses": evaluated_total - hits,
        "hit_rate_pct": round((hits / max(evaluated_total, 1)) * 100.0, 1),
        "customer_hits": customer_hits,
        "customer_hit_rate_pct": round((customer_hits / max(evaluated_total, 1)) * 100.0, 1),
        "investor_hits": investor_hits,
        "investor_hit_rate_pct": round((investor_hits / max(evaluated_total, 1)) * 100.0, 1),
        "short_history_cases_handled": short_history_handled,
        "short_history_checks": short_history_checks,
        "leakage_caveat": (
            "Pre-announcement yfinance price windows were enforced via as_of_date, "
            "but pre-trained LLMs may still retain parametric knowledge of historical public events."
        ),
        "cases": results,
    }


async def _main() -> int:
    parser = argparse.ArgumentParser(description="Run Market Mirror historical backtest suite.")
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
        print("ERROR: Set GEMINI_API_KEY, GROQ_API_KEY, and/or OPENAI_COMPAT_API_KEY to run live backtest.", file=sys.stderr)
        return 1

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    reports_dir = REPO_ROOT / "evals" / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    report = await run_backtest_suite(db_path=str(out_dir / "backtest.db"), repeats=args.repeats, keys=keys)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = out_dir / f"backtest_{ts}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    committed_path = reports_dir / "backtest_historical.json"
    committed_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Saved: {out_path} & {committed_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))
