"""FastAPI entrypoint for Market Mirror with SSE streaming, BYOK security, and comparison APIs."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, AsyncIterator

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, StreamingResponse

from app.agents.analyst import compute_paired_delta
from app.agents.orchestrator import event_bus, execute_run
from app.config import get_settings
from app.db import get_db
from app.providers.llm import BYOKKeys
from app.report_evidence import suggested_pilot
from app.schemas import (
    CreateRunRequest, CreateRunResponse, DecisionResearchPreview, DecisionResearchRequest, Persona, PersonaReaction, RunSummary,
)
from app.telemetry import setup_telemetry
from app.tools.decision_research import PREVIEW_TTL_SECONDS, fetch_decision_research, preview_key
from app.tools.market import search_market_symbols
from app.verdict_reliability import RUN_VARIANCE_REFERENCE, assess_verdict_reliability


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    setup_telemetry()
    await get_db().init()
    yield


app = FastAPI(title="Market Mirror API", version="0.2.0", lifespan=lifespan)
_ACTIVE_TASKS: set[asyncio.Task[Any]] = set()
_IP_RUN_TIMESTAMPS: dict[str, list[float]] = defaultdict(list)
MAX_CONCURRENT_RUNS = 3
MAX_SERVER_RUNS_PER_IP_HOUR = 10
MAX_BYOK_RUNS_PER_IP_HOUR = 30
_RESEARCH_SLOTS = asyncio.Semaphore(3)

settings = get_settings()
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip() and o.strip() != "*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.api_route("/api/health", methods=["GET", "HEAD"])
async def health() -> dict[str, Any]:
    """Lightweight health probe suitable for uptime monitors (supports GET and HEAD)."""
    return {"status": "ok", "service": "market-mirror", "version": "0.2.0"}


@app.get("/api/symbols")
async def search_symbols(
    q: str = Query(..., min_length=1, max_length=60),
    limit: int = Query(default=8, ge=1, le=15),
) -> list[dict[str, str]]:
    """Live TradingView-style company/ticker autocomplete backed by Yahoo Finance search."""
    db = get_db()
    await db.init()
    cache_key = f"symbols:v2:{q.strip().lower()}:{limit}"
    cached = await db.get_cache(cache_key)
    if isinstance(cached, list):
        return cached
    matches = await search_market_symbols(q, limit=limit)
    if matches:
        await db.set_cache(cache_key, matches, ttl_seconds=3600)
    return matches


@app.post("/api/research-preview", response_model=DecisionResearchPreview)
async def research_preview(req: DecisionResearchRequest) -> DecisionResearchPreview:
    """Fetch decision-specific public evidence before starting any model calls."""
    if not req.company_name.strip() or len(req.scenario_text.strip()) < 5:
        raise HTTPException(status_code=422, detail="A company and a decision are required.")
    if _RESEARCH_SLOTS.locked():
        raise HTTPException(status_code=503, detail="Research is busy. Try again shortly.")
    async with _RESEARCH_SLOTS:
        preview = await fetch_decision_research(req)
        if preview.company_overview or preview.product_sources or preview.sales_sources or preview.recent_news or preview.financial_baseline is not None:
            db = get_db()
            await db.set_cache(preview_key(req), preview.model_dump(mode="json"), ttl_seconds=PREVIEW_TTL_SECONDS)
        return preview


_DUMMY_KEY_TOKENS = {"dummy", "test", "changeme", "none", "null", "placeholder", "fake", "xxx"}


def get_client_ip(request: Request) -> str:
    """Resolve client IP from the RIGHT of X-Forwarded-For using trusted_proxy_hops.

    Never trusts the leftmost client-spoofable entry. Falls back to request.client.host.
    """
    cfg = get_settings()
    if cfg.trust_proxy_headers:
        xff = request.headers.get("x-forwarded-for", "")
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        hops = max(1, int(cfg.trusted_proxy_hops))
        if len(parts) >= hops:
            return parts[-hops]
    return request.client.host if request.client else "unknown"


def _is_usable_key(key: str | None) -> bool:
    val = (key or "").strip()
    if len(val) < 8:
        return False
    low = val.lower()
    return low not in _DUMMY_KEY_TOKENS and not low.startswith("dummy")


def is_full_byok(x_gemini_key: str | None, x_groq_key: str | None) -> bool:
    """Grant higher BYOK tier only when caller provides usable keys for BOTH Gemini and Groq."""
    return _is_usable_key(x_gemini_key) and _is_usable_key(x_groq_key)


def _prune_ip_timestamps(now: float) -> None:
    """Remove timestamps >= 1h old and delete IP keys whose lists become empty."""
    for ip in list(_IP_RUN_TIMESTAMPS.keys()):
        fresh = [ts for ts in _IP_RUN_TIMESTAMPS[ip] if now - ts < 3600.0]
        if fresh:
            _IP_RUN_TIMESTAMPS[ip] = fresh
        else:
            del _IP_RUN_TIMESTAMPS[ip]


@app.post("/api/runs", response_model=CreateRunResponse)
async def create_run(
    req: CreateRunRequest,
    request: Request,
    x_gemini_key: str | None = Header(default=None),
    x_groq_key: str | None = Header(default=None),
    x_session_id: str | None = Header(default=None),
) -> CreateRunResponse:
    """Create a new simulation run with proxy-aware per-IP rate limiting and concurrency caps."""
    if len(_ACTIVE_TASKS) >= MAX_CONCURRENT_RUNS:
        raise HTTPException(
            status_code=429,
            detail=f"Server busy ({len(_ACTIVE_TASKS)}/{MAX_CONCURRENT_RUNS} active simulations). Please wait a moment.",
        )

    now = time.time()
    _prune_ip_timestamps(now)
    client_ip = get_client_ip(request)
    full_byok = is_full_byok(x_gemini_key, x_groq_key)
    limit = MAX_BYOK_RUNS_PER_IP_HOUR if full_byok else MAX_SERVER_RUNS_PER_IP_HOUR
    recent = _IP_RUN_TIMESTAMPS.get(client_ip, [])
    if len(recent) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Hourly simulation limit reached for this IP. Pass both BYOK API keys or try again later.",
        )
    recent.append(now)
    _IP_RUN_TIMESTAMPS[client_ip] = recent

    db = get_db()
    await db.init()

    run_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    session_id = (x_session_id or "").strip()[:64]
    await db.execute(
        """
        INSERT INTO runs
            (id, created_at, company_name, ticker, mode, scenario_text, pasted_context,
             status, session_id, use_skeptic, blind_personas, as_of_date, optimize_for)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            run_id,
            created_at,
            req.company_name,
            req.ticker.upper() if req.ticker else None,
            req.mode,
            req.scenario_text,
            req.pasted_context,
            "running",
            session_id,
            1 if req.use_skeptic else 0,
            1 if req.blind_personas else 0,
            req.as_of_date,
            req.optimize_for,
        ),
    )

    # BYOK keys stay strictly in memory for this background task
    keys = BYOKKeys(
        gemini_api_key=(x_gemini_key or "").strip(),
        groq_api_key=(x_groq_key or "").strip(),
    )
    task = asyncio.create_task(execute_run(run_id=run_id, req=req, keys=keys, db=db))
    _ACTIVE_TASKS.add(task)
    task.add_done_callback(_ACTIVE_TASKS.discard)

    return CreateRunResponse(
        run_id=run_id,
        status="running",
        stream_url=f"/api/runs/{run_id}/stream",
    )


@app.get("/api/runs/{run_id}/stream")
async def stream_run(run_id: str) -> StreamingResponse:
    """Stream live SSE events (agent_started, tool_call, critique, revision, round_complete, complete)."""
    db = get_db()
    row = await db.fetchone("SELECT id, status FROM runs WHERE id = ?", (run_id,))
    if not row:
        raise HTTPException(status_code=404, detail="Run not found")

    async def _event_generator() -> AsyncIterator[str]:
        past, queue = event_bus.subscribe(run_id)
        try:
            for item in past:
                yield f"event: {item['event']}\ndata: {json.dumps(item['data'])}\n\n"
                if item["event"] in ("complete", "error"):
                    return

            if row["status"] in ("completed", "failed") and not past:
                yield f"event: complete\ndata: {json.dumps({'run_id': run_id, 'status': row['status']})}\n\n"
                return

            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"event: {item['event']}\ndata: {json.dumps(item['data'])}\n\n"
                    if item["event"] in ("complete", "error"):
                        break
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            event_bus.unsubscribe(run_id, queue)

    return StreamingResponse(
        _event_generator(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/runs", response_model=list[RunSummary])
async def list_runs(
    x_session_id: str | None = Header(default=None),
    session_id: str | None = Query(default=None),
) -> list[RunSummary]:
    """List saved live runs ordered newest first (scoped to session_id when provided)."""
    sid = (session_id or x_session_id or "").strip()[:64]
    if not sid:
        return []
    db = get_db()
    await db.init()
    rows = await db.fetchall(
        "SELECT * FROM runs WHERE session_id = ? ORDER BY created_at DESC LIMIT 50",
        (sid,),
    )
    summaries: list[RunSummary] = []
    for r in rows:
        winner = await db.fetchone(
            "SELECT alignment_json FROM strategies WHERE run_id = ? AND is_winner = 1 LIMIT 1",
            (r["id"],),
        )
        score = None
        verdict = None
        if winner and winner.get("alignment_json"):
            align = json.loads(winner["alignment_json"])
            score = align.get("combined_alignment_score")
            verdict = align.get("verdict")

        summaries.append(
            RunSummary(
                id=r["id"],
                created_at=r["created_at"],
                company_name=r["company_name"],
                ticker=r["ticker"],
                mode=r["mode"],
                scenario_text=r["scenario_text"],
                status=r["status"],
                winning_alignment_score=score,
                verdict=verdict,
            )
        )
    return summaries


@app.get("/api/runs/{run_id}")
async def get_run_detail(run_id: str) -> dict[str, Any]:
    """Fetch complete persisted run including personas, strategies, reactions, and agent_steps."""
    db = get_db()
    run = await db.fetchone("SELECT * FROM runs WHERE id = ?", (run_id,))
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")

    personas = await db.fetchall("SELECT * FROM personas WHERE run_id = ?", (run_id,))
    strategies = await db.fetchall(
        "SELECT * FROM strategies WHERE run_id = ? ORDER BY round_num ASC",
        (run_id,),
    )
    reactions = await db.fetchall("SELECT * FROM reactions WHERE run_id = ?", (run_id,))
    steps = await db.fetchall(
        "SELECT * FROM agent_steps WHERE run_id = ? ORDER BY created_at ASC",
        (run_id,),
    )

    return {
        "disclaimer": "Synthetic simulation — hypothesis, not a forecast. Not investment advice.",
        "run": {
            "id": run["id"],
            "created_at": run["created_at"],
            "company_name": run["company_name"],
            "ticker": run["ticker"],
            "mode": run["mode"],
            "scenario_text": run["scenario_text"],
            "status": run["status"],
            "trace_id": run["trace_id"],
            "company_profile": json.loads(run["company_profile_json"]) if run["company_profile_json"] else None,
            "financial_baseline": json.loads(run["financial_baseline_json"]) if run["financial_baseline_json"] else None,
            "budget_summary": json.loads(run["budget_summary_json"]) if run["budget_summary_json"] else None,
            "confirmation": json.loads(run["confirmation_json"]) if run.get("confirmation_json") else None,
            "constraint_warning": run.get("constraint_warning", ""),
            "optimize_for": run.get("optimize_for", "balanced"),
            "error_message": run["error_message"],
        },
        "personas": [json.loads(p["demographics_json"]) for p in personas],
        "strategies": [_hydrate_strategy(s) for s in strategies],
        "reactions": [
            {
                "id": rx["id"],
                "round_num": rx["round_num"],
                "strategy_id": rx["strategy_id"],
                "persona_id": rx["persona_id"],
                "panel_type": rx["panel_type"],
                "sentiment_score": rx["sentiment_score"],
                "sentiment_label": rx["sentiment_label"],
                "action_intent": rx["action_intent"],
                "willingness_to_pay_delta_pct": rx["willingness_to_pay_delta_pct"],
                "cited_metrics": json.loads(rx["cited_metrics_json"] or "[]"),
                "reasoning": rx["reasoning_text"],
            }
            for rx in reactions
        ],
        "agent_steps": steps,
    }


@app.get("/api/runs/{run_id}/compare")
async def compare_round0_vs_winner(run_id: str) -> dict[str, Any]:
    """Compute paired Round 0 vs. Winning Variant deltas on shared persona IDs."""
    db = get_db()
    run_row = await db.fetchone("SELECT status, confirmation_json, constraint_warning FROM runs WHERE id = ?", (run_id,))
    if not run_row:
        raise HTTPException(status_code=404, detail="Run not found")
    if run_row["status"] != "completed":
        raise HTTPException(status_code=409, detail="This run did not complete; no finalized comparison is available.")
    strategies = await db.fetchall(
        "SELECT * FROM strategies WHERE run_id = ? ORDER BY round_num ASC",
        (run_id,),
    )
    if not strategies:
        raise HTTPException(status_code=404, detail="No strategies found for run")

    hydrated = [_hydrate_strategy(s) for s in strategies]
    round0 = hydrated[0]
    winner = next((s for s in hydrated if s["is_winner"]), hydrated[-1])

    personas_rows = await db.fetchall("SELECT demographics_json FROM personas WHERE run_id = ?", (run_id,))
    personas = [Persona.model_validate_json(p["demographics_json"]) for p in personas_rows]

    r0_rx_rows = await db.fetchall(
        "SELECT * FROM reactions WHERE run_id = ? AND strategy_id = ?",
        (run_id, round0["id"]),
    )
    win_rx_rows = await db.fetchall(
        "SELECT * FROM reactions WHERE run_id = ? AND strategy_id = ?",
        (run_id, winner["id"]),
    )
    r0_rx = [_row_to_reaction(r) for r in r0_rx_rows]
    win_rx = [_row_to_reaction(r) for r in win_rx_rows]

    paired = compute_paired_delta(r0_rx, win_rx, personas)
    has_paired_comparison = winner["id"] != round0["id"] and paired["paired_n"] > 0
    cfg = get_settings()
    improved_beyond_noise = bool(
        winner["id"] != round0["id"]
        and paired["paired_ci_low"] > 0
        and paired["paired_delta"] >= cfg.min_effect_points
    )

    r0_align = round0.get("alignment") or {}
    win_align = winner.get("alignment") or {}

    r0_cust = round0.get("customer_metrics") or {}
    win_cust = winner.get("customer_metrics") or {}
    r0_inv = round0.get("investor_metrics") or {}
    win_inv = winner.get("investor_metrics") or {}

    align_delta = round(
        (win_align.get("combined_alignment_score", 0.0) - r0_align.get("combined_alignment_score", 0.0)),
        2,
    )
    confirmation = json.loads(run_row["confirmation_json"]) if run_row.get("confirmation_json") else None
    constraint_warning = run_row.get("constraint_warning", "")

    reliability = assess_verdict_reliability(
        winner_is_round0=winner["id"] == round0["id"],
        improved_beyond_noise=improved_beyond_noise,
        confirmation=confirmation,
        audit_unresolved=bool(winner.get("audit_unresolved", False)),
        constraint_status=winner.get("constraint_status"),
    )

    return {
        "round_0": round0,
        "winner": winner,
        "winner_audit_unresolved": bool(winner.get("audit_unresolved", False)),
        "confirmation": confirmation,
        "constraint_warning": constraint_warning,
        "verdict_reliability": reliability,
        "run_variance_reference": RUN_VARIANCE_REFERENCE,
        "pilot_plan": suggested_pilot(winner, win_rx, personas),
        "deltas": {
            "paired_n": paired["paired_n"] if has_paired_comparison else 0,
            "paired_delta": paired["paired_delta"] if has_paired_comparison else None,
            "paired_ci_low": paired["paired_ci_low"] if has_paired_comparison else None,
            "paired_ci_high": paired["paired_ci_high"] if has_paired_comparison else None,
            "paired_customer_sentiment_delta": paired["customer_sentiment_delta"] if has_paired_comparison else None,
            "paired_investor_sentiment_delta": paired["investor_sentiment_delta"] if has_paired_comparison else None,
            "min_effect_points": cfg.min_effect_points,
            "alignment_delta": align_delta,
            "improved_beyond_noise": improved_beyond_noise,
            "customer_nps_style_delta": round(
                (win_cust.get("nps_style_score", 0.0) - r0_cust.get("nps_style_score", 0.0)),
                2,
            ),
            "customer_churn_delta_pct": round(
                (win_cust.get("churn_or_sell_risk_pct", 0.0) - r0_cust.get("churn_or_sell_risk_pct", 0.0)),
                2,
            ),
            "investor_sentiment_delta": round(
                (win_inv.get("weighted_sentiment", 0.0) - r0_inv.get("weighted_sentiment", 0.0)),
                3,
            ),
            "improved": paired["paired_delta"] > 0 if paired["paired_n"] > 0 else align_delta > 0,
        },
    }


@app.get("/api/runs/{run_id}/export", response_class=PlainTextResponse)
async def export_markdown_brief(run_id: str) -> PlainTextResponse:
    """Export an executive Markdown brief with honest simulation disclaimers."""
    detail = await get_run_detail(run_id)
    compare = await compare_round0_vs_winner(run_id)
    run = detail["run"]
    winner = compare["winner"]
    deltas = compare["deltas"]
    confirmation = compare.get("confirmation")
    conf_line = (
        f"Two-pass average delta: {confirmation['confirmed_delta']:+.2f} "
        f"(R0 mean={confirmation['round0_mean']:.2f}, Winner mean={confirmation['winner_mean']:.2f}, "
        f"confirmed={confirmation['confirmed']})"
        if confirmation
        else "unconfirmed (single run)"
    )
    if winner["id"] == compare["round_0"]["id"] and confirmation:
        conf_line = "Only the original strategy was repeated; no revised strategy was confirmed."
    elif confirmation and confirmation.get("repeat_delta") is not None:
        conf_line += f"; second-pass delta: {confirmation['repeat_delta']:+.2f}"
    paired_line = (
        f"{deltas['paired_delta']:+.2f} (95% bootstrap CI: [{deltas['paired_ci_low']:+.2f}, {deltas['paired_ci_high']:+.2f}]; n={deltas['paired_n']})"
        if deltas["paired_delta"] is not None else "Not available; no paired comparison of distinct strategies was recorded."
    )

    md = [
        f"# Market Mirror Strategy Brief — {run['company_name']}",
        "",
        "> **Disclaimer:** Synthetic simulation — hypothesis, not a forecast. Not investment advice.",
        "",
    ]
    if str(run['ticker']).upper() == "ANT" or "anthropic" in run['company_name'].lower():
        md.extend(["> **Hypothetical scenario, not an Anthropic plan.**", ""])
    md.extend([
        f"- **Run ID:** `{run['id']}`",
        f"- **OTel Trace ID:** `{run['trace_id'] or 'N/A'}`",
        f"- **Mode:** `{run['mode']}` | **Ticker:** `{run['ticker'] or 'Private'}`",
    ])
    if compare.get("constraint_warning"):
        md.append(f"- **Constraint Warning:** {compare['constraint_warning']}")
    if winner.get("audit_unresolved"):
        md.append("- **Audit Warning:** Skeptic re-audit remained unresolved on this variant.")
    reliability = compare.get("verdict_reliability") or {}
    alignment = winner.get("alignment") or {}
    verdict = "Inconclusive"
    if reliability.get("status") == "confirmed":
        verdict = "Trade-off: choose by objective" if "Risky" in alignment.get("quadrant", "") else alignment.get("verdict", "N/A")
    if reliability:
        md.append(f"- **Verdict reliability:** {str(reliability.get('status', '')).upper()} — {reliability.get('summary', '')}")
        for reason in reliability.get("reasons", []):
            md.append(f"  - {reason}")
    variance_ref = compare.get("run_variance_reference") or {}
    if variance_ref:
        md.append(
            f"- **Run-to-run noise reference:** {variance_ref.get('company')} n={variance_ref.get('n_runs')}: "
            f"alignment SD {variance_ref.get('std_alignment_score')} pts, verdict stability {variance_ref.get('verdict_stability_pct')}% "
            f"({variance_ref.get('source')})"
        )

    revisions = [item for item in detail["strategies"] if item["round_num"] > 0]
    if revisions:
        md.extend(["", "## Evidence Trail"])
        by_id = {item["id"]: item for item in detail["strategies"]}
        for revision in revisions:
            evidence = revision.get("revision_evidence") or {}
            source = by_id.get(evidence.get("source_variant_id"))
            objection = evidence.get("objection")
            md.extend(["", f"### {revision['label']}"])
            if source:
                md.append(f"- **Revised from:** {source['label']}")
            md.append(f"- **Recorded synthetic objection:** {objection['quote']} ({objection['panel_type']} · {objection['archetype_name']})" if objection else "- **Recorded synthetic objection:** No verified link was recorded for this revision.")
            md.append(f"- **Strategist’s change:** {revision['strategy_text']}")
            if revision.get("rationale"):
                md.append(f"- **Rationale:** {revision['rationale']}")
            repeat = "Not repeated"
            if revision["id"] == winner["id"] and confirmation:
                repeat = "Passed against the original" if confirmation.get("confirmed") else "Did not pass against the original"
            md.append(f"- **Repeat check:** {repeat}")

    md.extend([
        "",
        "## Original Strategy (Round 0)",
        run["scenario_text"],
        "",
        f"## Winning Strategy: {winner['label']} (Round {winner['round_num']})",
        winner["strategy_text"],
        "",
        "### Round 0 vs. Winner Paired Comparison",
        f"- **Paired Alignment Delta:** {paired_line}",
        f"- **Improved Beyond Noise:** {deltas['improved_beyond_noise']}",
        f"- **Confirmation Pass:** {conf_line}",
        f"- **Customer NPS-Style Delta:** {deltas['customer_nps_style_delta']:+.2f}",
        f"- **Customer Churn Risk Delta:** {deltas['customer_churn_delta_pct']:+.2f}%",
        f"- **Investor Weighted Sentiment Delta:** {deltas['investor_sentiment_delta']:+.3f}",
        f"- **Final Verdict:** {verdict}",
        "- **What would change the decision:** A pricing pilot measuring segment-level retention, uptake and contribution margin.",
    ])
    pilot = compare.get("pilot_plan")
    md.extend(["", "## Pilot Plan", "", "Suggested pilot — hypothesis."])
    if pilot:
        md.extend([
            f"- **Strategy:** {pilot['strategy_label']}",
            f"- **Cohort:** {pilot['cohort']}",
        ])
        if pilot["basis"]:
            md.append(f"- **Synthetic objection to test:** {pilot['basis']['quote']}")
        elif pilot["sample_size"] is not None:
            md.append(f"- **Basis:** Segment scores from {pilot['sample_size']} synthetic panel responses.")
        md.extend(["- **Measure:**", *(f"  - {metric}" for metric in pilot["metrics"]),
                   f"- **Proposed stop rule:** {pilot['stop_rule']}"])
    else:
        md.append("No pilot was suggested because this run did not produce usable reactions for the selected strategy.")
    return PlainTextResponse(
        content="\n".join(md),
        headers={"Content-Disposition": f'attachment; filename="market-mirror-{run_id[:8]}.md"'},
    )


def _row_to_reaction(rx: dict[str, Any]) -> PersonaReaction:
    return PersonaReaction(
        persona_id=rx["persona_id"],
        panel_type=rx["panel_type"],
        sentiment_score=rx["sentiment_score"],
        sentiment_label=rx["sentiment_label"],
        action_intent=rx["action_intent"],
        willingness_to_pay_delta_pct=rx.get("willingness_to_pay_delta_pct", 0.0),
        cited_metrics=json.loads(rx.get("cited_metrics_json") or "[]"),
        reasoning=rx["reasoning_text"],
    )


def _hydrate_strategy(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "round_num": row["round_num"],
        "label": row["label"],
        "strategy_text": row["strategy_text"],
        "rationale": row["rationale"],
        "constraint_status": row.get("constraint_status", "unverified"),
        "constraint_note": row.get("constraint_note", ""),
        "covered_persona_ids": json.loads(row.get("covered_persona_ids_json") or "[]"),
        "coverage_pct": float(row.get("coverage_pct", 100.0)),
        "audit_unresolved": bool(row.get("audit_unresolved", 0)),
        "customer_metrics": json.loads(row["customer_metrics_json"]) if row["customer_metrics_json"] else None,
        "investor_metrics": json.loads(row["investor_metrics_json"]) if row["investor_metrics_json"] else None,
        "alignment": json.loads(row["alignment_json"]) if row["alignment_json"] else None,
        "themes": json.loads(row["themes_json"]) if row["themes_json"] else [],
        "revision_evidence": json.loads(row["revision_evidence_json"]) if row.get("revision_evidence_json") else None,
        "is_winner": bool(row["is_winner"]),
    }
