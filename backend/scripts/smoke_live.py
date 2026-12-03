"""Live end-to-end smoke test against real Gemini / Groq APIs and yfinance (no mocks).

Usage:
    cd backend
    python scripts/smoke_live.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.agents.analyst import compute_paired_delta  # noqa: E402
from app.agents.orchestrator import event_bus, execute_run  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import get_db  # noqa: E402
from app.providers.budget import BudgetManager  # noqa: E402
from app.providers.llm import BYOKKeys, LLMRouter  # noqa: E402
from app.schemas import CreateRunRequest, Persona, PersonaReaction  # noqa: E402


async def main() -> int:
    load_dotenv(BACKEND_DIR / ".env")
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    groq_key = os.getenv("GROQ_API_KEY", "").strip()

    if not gemini_key and not groq_key:
        print("ERROR: Set GEMINI_API_KEY and/or GROQ_API_KEY in environment or backend/.env.", file=sys.stderr)
        return 1

    results_dir = REPO_ROOT / "evals" / "results"
    reports_dir = REPO_ROOT / "evals" / "reports"
    results_dir.mkdir(parents=True, exist_ok=True)
    reports_dir.mkdir(parents=True, exist_ok=True)
    db_path = results_dir / "smoke_live.db"
    db = get_db(str(db_path))
    await db.init()

    run_id = str(uuid.uuid4())
    req = CreateRunRequest(
        company_name="Anthropic",
        ticker="ANT",
        mode="dual",
        scenario_text=(
            "Raise Claude Pro from $20/mo to $35/mo immediately and restrict flagship Opus model access exclusively to Enterprise seat contracts."
        ),
        population_size=16,
        max_rounds=2,
        use_skeptic=True,
        blind_personas=True,
    )
    await db.execute(
        """
        INSERT INTO runs
            (id, created_at, company_name, ticker, mode, scenario_text, status, use_skeptic, blind_personas)
        VALUES (?, ?, ?, ?, ?, ?, 'running', 1, 1)
        """,
        (run_id, datetime.now(timezone.utc).isoformat(), req.company_name, req.ticker, req.mode, req.scenario_text),
    )

    budget = BudgetManager(max_calls=48, max_tokens=220_000, max_duration_sec=210.0)
    keys = BYOKKeys(gemini_api_key=gemini_key, groq_api_key=groq_key)
    llm = LLMRouter(keys=keys, budget=budget)

    t0 = time.perf_counter()
    try:
        out = await execute_run(run_id=run_id, req=req, keys=keys, db=db, llm_override=llm)
    except Exception as exc:
        print(f"SMOKE TEST FAILED: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    wall_sec = round(time.perf_counter() - t0, 2)

    winner = out.get("winner")
    variants = out.get("variants") or []
    confirmation = out.get("confirmation")
    if not winner or not variants:
        print("SMOKE TEST FAILED: No winner or variants produced.", file=sys.stderr)
        return 1

    # Inspect logged events & DB reactions for paired delta + Skeptic summary
    events = event_bus._history.get(run_id, [])
    critiques = [e["data"] for e in events if e["event"] == "critique"]
    warnings = [e["data"] for e in events if e["event"] == "warning"]

    personas_rows = await db.fetchall("SELECT demographics_json FROM personas WHERE run_id = ?", (run_id,))
    personas = [Persona.model_validate_json(r["demographics_json"]) for r in personas_rows]
    r0_rows = await db.fetchall("SELECT * FROM reactions WHERE run_id = ? AND strategy_id = ?", (run_id, variants[0].id))
    win_rows = await db.fetchall("SELECT * FROM reactions WHERE run_id = ? AND strategy_id = ?", (run_id, winner.id))
    r0_rx = [
        PersonaReaction(
            persona_id=r["persona_id"], panel_type=r["panel_type"],
            sentiment_score=r["sentiment_score"], sentiment_label=r["sentiment_label"],
            action_intent=r["action_intent"], reasoning=r["reasoning_text"],
        )
        for r in r0_rows
    ]
    win_rx = [
        PersonaReaction(
            persona_id=r["persona_id"], panel_type=r["panel_type"],
            sentiment_score=r["sentiment_score"], sentiment_label=r["sentiment_label"],
            action_intent=r["action_intent"], reasoning=r["reasoning_text"],
        )
        for r in win_rows
    ]
    paired = compute_paired_delta(r0_rx, win_rx, personas)

    settings = get_settings()
    report = {
        "run_id": run_id,
        "company_name": req.company_name,
        "ticker": req.ticker,
        "scenario_text": req.scenario_text,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "default_models": {
            "gemini_primary": settings.gemini_primary_model,
            "gemini_fast": settings.gemini_fast_model,
            "groq_primary": settings.groq_primary_model,
            "groq_fast": settings.groq_fast_model,
        },
        "models_used": llm.budget.models_used,
        "wall_clock_sec": wall_sec,
        "phase_timings_sec": out.get("phase_timings_sec", {}),
        "calls_used_total": llm.budget.calls_used,
        "calls_per_provider": llm.provider_calls,
        "tokens_used": llm.budget.tokens_used,
        "rate_limit_429s": llm.rate_limit_hits,
        "failover_count": llm.failover_count,
        "llm_call_logs": llm.call_logs,
        "partial": llm.budget.partial,
        "variants_coverage": [
            {
                "round": v.round_num,
                "label": v.label,
                "coverage_pct": v.coverage_pct,
                "audit_unresolved": v.audit_unresolved,
                "constraint_status": v.constraint_status,
                "alignment_score": v.alignment.combined_alignment_score if v.alignment else None,
            }
            for v in variants
        ],
        "skeptic_critiques": critiques,
        "warnings": warnings,
        "confirmation": confirmation.model_dump() if confirmation else None,
        "paired_vs_round0": paired,
        "winner_label": winner.label,
        "winner_constraint_status": winner.constraint_status,
        "final_verdict": winner.alignment.verdict if winner.alignment else None,
        "min_effect_points": settings.min_effect_points,
    }

    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_file = results_dir / f"smoke_ant_{ts}.json"
    out_file.write_text(json.dumps(report, indent=2), encoding="utf-8")
    committed_report = reports_dir / "smoke_ant.json"
    committed_report.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print("=== LIVE SMOKE TEST REPORT (Anthropic / ANT) ===")
    print(f"Wall-clock seconds : {report['wall_clock_sec']}s | phases={report['phase_timings_sec']}")
    print(f"Models used        : {report['models_used']}")
    print(f"Calls per provider : {report['calls_per_provider']} (total={report['calls_used_total']})")
    print(f"Tokens used        : {report['tokens_used']}")
    print(f"429s / Failovers   : {report['rate_limit_429s']} / {report['failover_count']}")
    failed_calls = [c for c in llm.call_logs if c["outcome"] != "success"]
    print(f"LLM Call Attempts  : {len(llm.call_logs)} total, {len(failed_calls)} failed")
    for fc in failed_calls:
        print(f"  [FAILED ATTEMPT] {fc}")
    print("Coverage / Variant :")
    for vc in report["variants_coverage"]:
        print(f"  - R{vc['round']} {vc['label']}: {vc['coverage_pct']}% | score={vc['alignment_score']} | audit_unresolved={vc['audit_unresolved']}")
    print(f"Skeptic Critiques  : {len(critiques)} (rejections={sum(1 for c in critiques if not c['passed'])}, re_audit_failed={sum(1 for c in critiques if c.get('re_audit_passed') is False)})")
    print(f"Confirmation Pass  : {report['confirmation'] or 'SKIPPED (unconfirmed single run)'}")
    print(f"Paired Delta & CI  : {paired['paired_delta']:+.2f} (n={paired['paired_n']}, 95% CI [{paired['paired_ci_low']:+.2f}, {paired['paired_ci_high']:+.2f}])")
    print(f"Constraint Status  : {report['winner_constraint_status']}")
    print(f"Final Verdict      : {report['final_verdict']}")
    print(f"Saved JSON report  : {out_file} & {committed_report}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
