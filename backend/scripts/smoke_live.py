"""Live end-to-end smoke test against real Gemini / Groq APIs and yfinance (no mocks).

Usage:
    cd backend
    python scripts/smoke_live.py --provider auto|gemini|groq|compat
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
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
from app.telemetry import scrub_secrets  # noqa: E402


def _scrub_obj(value: object, secrets_to_strip: list[str]) -> object:
    if isinstance(value, str):
        cleaned = scrub_secrets(value)
        cleaned = re.sub(r"org_[0-9A-Za-z]{8,}", "org_[REDACTED]", cleaned)
        for sec in secrets_to_strip:
            if sec and sec in cleaned:
                cleaned = cleaned.replace(sec, "[REDACTED]")
        return cleaned
    if isinstance(value, list):
        return [_scrub_obj(v, secrets_to_strip) for v in value]
    if isinstance(value, dict):
        return {k: _scrub_obj(v, secrets_to_strip) for k, v in value.items()}
    return value


async def main() -> int:
    parser = argparse.ArgumentParser(description="Live end-to-end smoke test against real LLM providers.")
    parser.add_argument(
        "--provider",
        choices=["auto", "gemini", "groq", "compat"],
        default="auto",
        help="Run with auto failover (default) or isolate a single provider (gemini, groq, compat).",
    )
    args = parser.parse_args()

    load_dotenv(BACKEND_DIR / ".env")
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    compat_key = os.getenv("OPENAI_COMPAT_API_KEY", "").strip()
    compat_base_url = os.getenv("OPENAI_COMPAT_BASE_URL", "").strip()
    all_raw_secrets = [gemini_key, groq_key, compat_key]

    if args.provider == "gemini":
        if not gemini_key:
            print("ERROR: --provider gemini requested but GEMINI_API_KEY is missing.", file=sys.stderr)
            return 1
        groq_key = ""
        compat_key = ""
        os.environ["GROQ_API_KEY"] = ""
        os.environ["OPENAI_COMPAT_API_KEY"] = ""
    elif args.provider == "groq":
        if not groq_key:
            print("ERROR: --provider groq requested but GROQ_API_KEY is missing.", file=sys.stderr)
            return 1
        gemini_key = ""
        compat_key = ""
        os.environ["GEMINI_API_KEY"] = ""
        os.environ["OPENAI_COMPAT_API_KEY"] = ""
    elif args.provider == "compat":
        if not compat_key or not compat_base_url:
            print(
                "ERROR: --provider compat requested but OPENAI_COMPAT_API_KEY / OPENAI_COMPAT_BASE_URL is missing.",
                file=sys.stderr,
            )
            return 1
        gemini_key = ""
        groq_key = ""
        os.environ["GEMINI_API_KEY"] = ""
        os.environ["GROQ_API_KEY"] = ""
    elif not gemini_key and not groq_key and not compat_key:
        print(
            "ERROR: Set GEMINI_API_KEY, GROQ_API_KEY, and/or OPENAI_COMPAT_API_KEY in environment or backend/.env.",
            file=sys.stderr,
        )
        return 1

    get_settings.cache_clear()

    results_dir = REPO_ROOT / "evals" / "results"
    reports_dir = REPO_ROOT / "evals" / "reports"
    results_dir.mkdir(parents=True, exist_ok=True)
    reports_dir.mkdir(parents=True, exist_ok=True)
    db_path = results_dir / f"smoke_live_{args.provider}.db"
    if db_path.exists():
        db_path.unlink()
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
    keys = BYOKKeys(
        gemini_api_key=gemini_key,
        groq_api_key=groq_key,
        openai_compat_api_key=compat_key,
        openai_compat_base_url=compat_base_url,
    )
    llm = LLMRouter(keys=keys, budget=budget)

    settings = get_settings()
    report_name = "smoke_ant.json" if args.provider == "auto" else f"smoke_ant_{args.provider}_only.json"
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_file = results_dir / f"smoke_ant_{args.provider}_{ts}.json"
    committed_report = reports_dir / report_name

    t0 = time.perf_counter()
    try:
        out = await execute_run(run_id=run_id, req=req, keys=keys, db=db, llm_override=llm)
    except Exception as exc:
        wall_sec = round(time.perf_counter() - t0, 2)
        err_report = _scrub_obj(
            {
                "run_id": run_id,
                "status": "failed",
                "error": f"{type(exc).__name__}: {exc}",
                "provider_mode": args.provider,
                "configured_providers": llm.available_providers(),
                "company_name": req.company_name,
                "ticker": req.ticker,
                "scenario_text": req.scenario_text,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "default_models": {
                    "gemini_primary": settings.gemini_primary_model,
                    "gemini_fast": settings.gemini_fast_model,
                    "groq_primary": settings.groq_primary_model,
                    "groq_fast": settings.groq_fast_model,
                    "compat_primary": settings.openai_compat_primary_model,
                    "compat_fast": settings.openai_compat_fast_model,
                },
                "models_used": llm.budget.models_used,
                "wall_clock_sec": wall_sec,
                "calls_used_total": llm.budget.calls_used,
                "calls_per_provider": llm.provider_calls,
                "tokens_used": llm.budget.tokens_used,
                "rate_limit_429s": llm.rate_limit_hits,
                "failover_count": llm.failover_count,
                "llm_call_logs": llm.call_logs,
            },
            all_raw_secrets,
        )
        out_file.write_text(json.dumps(err_report, indent=2), encoding="utf-8")
        committed_report.write_text(json.dumps(err_report, indent=2), encoding="utf-8")
        print(f"SMOKE TEST FAILED ({args.provider}): {type(exc).__name__}: {exc} (saved {committed_report})", file=sys.stderr)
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

    report = {
        "run_id": run_id,
        "status": "completed",
        "provider_mode": args.provider,
        "configured_providers": llm.available_providers(),
        "company_name": req.company_name,
        "ticker": req.ticker,
        "scenario_text": req.scenario_text,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "default_models": {
            "gemini_primary": settings.gemini_primary_model,
            "gemini_fast": settings.gemini_fast_model,
            "groq_primary": settings.groq_primary_model,
            "groq_fast": settings.groq_fast_model,
            "compat_primary": settings.openai_compat_primary_model,
            "compat_fast": settings.openai_compat_fast_model,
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
    sanitized_report = _scrub_obj(report, all_raw_secrets)
    out_file.write_text(json.dumps(sanitized_report, indent=2), encoding="utf-8")
    committed_report.write_text(json.dumps(sanitized_report, indent=2), encoding="utf-8")

    print(f"=== LIVE SMOKE TEST REPORT (Anthropic / ANT | provider={args.provider}) ===")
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
