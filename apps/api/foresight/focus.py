"""FastAPI routes for the focus-group simulation pipeline and saved run history."""

import time

from fastapi import HTTPException, Request
from sqlalchemy import JSON, Column, String, Table, delete, func, insert, select, update

from . import focus_analysis as analysis
from . import focus_pipeline as pipeline
from .focus_llm import FocusError, meta_from
from .focus_math import calculate_market_metrics
from .focus_schemas import (
    Actuals,
    AdvisorRequest,
    AdvisorResponse,
    AnalyzeRequest,
    AnalyzeResponse,
    BaselineRequest,
    BaselineResponse,
    CompanyIntelRequest,
    CompanyIntelResponse,
    GeneratePersonasRequest,
    GeneratePersonasResponse,
    RunPayload,
    SimulateRequest,
    SimulateResponse,
)

MAX_SAVED_RUNS = 200


def runs_table(metadata) -> Table:
    return Table(
        "focus_runs",
        metadata,
        Column("id", String(40), primary_key=True),
        Column("owner", String(64), index=True, nullable=False),
        Column("created", String(40), nullable=False),
        Column("updated", String(40), nullable=False),
        Column("company", String(200), nullable=False),
        Column("scenario", String(4000), nullable=False),
        Column("verdict", String(24), nullable=True),
        Column("parent", String(40), nullable=True),
        Column("data", JSON, nullable=False),
    )


def _http(exc: FocusError) -> HTTPException:
    return HTTPException(status_code=exc.status, detail=str(exc))


def _verdict_of(data: dict):
    plan = data.get("strategic_plan")
    if not isinstance(plan, dict):
        return None
    overall = plan.get("overall_strategy")
    if not isinstance(overall, dict):
        return None
    return overall.get("strategic_verdict")


def _summary(row: dict) -> dict:
    data = row.get("data") or {}
    metrics = data.get("metrics") or {}
    global_metrics = metrics.get("global_metrics") if isinstance(metrics, dict) else {}
    plan = data.get("strategic_plan") if isinstance(data.get("strategic_plan"), dict) else {}
    actuals = data.get("actuals")
    has_actuals = bool(
        isinstance(actuals, dict)
        and (
            actuals.get("observed_churn") is not None
            or actuals.get("observed_nps") is not None
            or str(actuals.get("notes") or "").strip()
        )
    )
    return {
        "id": row.get("id"),
        "created": row.get("created"),
        "updated": row.get("updated"),
        "company_name": data.get("company_name") or row.get("company") or "",
        "scenario": data.get("scenario") or row.get("scenario") or "",
        "persona_count": data.get("persona_count") or len(data.get("personas") or []),
        "verdict": _verdict_of(data) or row.get("verdict"),
        "revised_scenario": plan.get("revised_scenario") if isinstance(plan, dict) else None,
        "parent_id": data.get("parent_id"),
        "parent_label": data.get("parent_label"),
        "has_actuals": has_actuals,
        "actuals": actuals if isinstance(actuals, dict) else None,
        "global_metrics": global_metrics or {},
    }


def _detail(rid: str, data: dict, created: str, updated: str) -> dict:
    return dict(data, id=rid, created=created, updated=updated)


def install(app, engine, table, now, identifier):
    def find_row(conn, owner: str, rid: str) -> dict:
        row = (
            conn.execute(select(table).where(table.c.owner == owner, table.c.id == rid))
            .mappings()
            .first()
        )
        if not row:
            raise HTTPException(404, "Saved simulation not found in this workspace.")
        return dict(row)

    def validate_parent(conn, owner: str, rid: str | None, parent_id: str | None):
        if not parent_id:
            return
        if rid is not None and parent_id == rid:
            raise HTTPException(422, "A simulation cannot be its own parent.")
        exists = conn.execute(
            select(table.c.id).where(table.c.owner == owner, table.c.id == parent_id)
        ).first()
        if not exists:
            raise HTTPException(422, "The parent simulation was not found in this workspace.")

    # ------------------------------------------------------------------
    # Pipeline endpoints
    # ------------------------------------------------------------------

    @app.post("/api/focus/company_intel", response_model=CompanyIntelResponse)
    def focus_company_intel(body: CompanyIntelRequest):
        start = time.perf_counter()
        try:
            profile, demographics, usage = pipeline.company_intel(body.company_name)
        except FocusError as exc:
            raise _http(exc) from exc
        return {
            "company_profile": profile,
            "demographic_map": demographics,
            "meta": meta_from(start, usage),
        }

    @app.post("/api/focus/generate_personas", response_model=GeneratePersonasResponse)
    def focus_generate_personas(body: GeneratePersonasRequest):
        start = time.perf_counter()
        try:
            archetypes, personas, usage = pipeline.generate_personas(
                company_profile=body.company_profile,
                demographic_map=body.demographic_map,
                scenario=body.scenario,
                persona_count=body.persona_count,
                custom_archetypes=body.custom_archetypes,
            )
        except FocusError as exc:
            raise _http(exc) from exc
        return {
            "archetypes": {"archetypes": archetypes},
            "personas": personas,
            "meta": meta_from(start, usage),
        }

    @app.post("/api/focus/simulate", response_model=SimulateResponse)
    def focus_simulate(body: SimulateRequest):
        try:
            return pipeline.simulate_personas(body.personas, body.company_profile, body.scenario)
        except FocusError as exc:
            raise _http(exc) from exc

    @app.post("/api/focus/analyze", response_model=AnalyzeResponse)
    def focus_analyze(body: AnalyzeRequest):
        start = time.perf_counter()
        reactions = [item.model_dump() for item in body.reactions]
        metrics = calculate_market_metrics(reactions)
        if not metrics:
            raise HTTPException(422, "No simulated reactions were available to analyze.")
        voices = pipeline.extract_representative_voices(reactions)
        try:
            report, usage = analysis.generate_diagnostic_report(body.scenario, metrics, voices)
        except FocusError as exc:
            raise _http(exc) from exc
        return {
            "metrics": metrics,
            "voices": voices,
            "diagnostic_report": report,
            "meta": meta_from(start, usage),
        }

    @app.post("/api/focus/baseline", response_model=BaselineResponse)
    def focus_baseline(body: BaselineRequest):
        start = time.perf_counter()
        try:
            baseline, usage = analysis.fetch_baseline_context(body.company_name)
        except FocusError as exc:
            raise _http(exc) from exc
        return {"baseline": baseline, "meta": meta_from(start, usage)}

    @app.post("/api/focus/advisor", response_model=AdvisorResponse)
    def focus_advisor(body: AdvisorRequest):
        start = time.perf_counter()
        try:
            plan, usage = analysis.generate_strategic_plan(
                body.scenario, body.baseline, body.diagnostic_report
            )
        except FocusError as exc:
            raise _http(exc) from exc
        return {"strategic_plan": plan, "meta": meta_from(start, usage)}

    # ------------------------------------------------------------------
    # Saved run history
    # ------------------------------------------------------------------

    @app.get("/api/focus/runs")
    def focus_list_runs(request: Request):
        owner = request.state.owner
        with engine.connect() as conn:
            rows = (
                conn.execute(
                    select(table)
                    .where(table.c.owner == owner)
                    .order_by(table.c.updated.desc(), table.c.id.desc())
                )
                .mappings()
                .all()
            )
        return [_summary(dict(row)) for row in rows]

    @app.post("/api/focus/runs", status_code=201)
    def focus_save_run(request: Request, body: RunPayload):
        owner = request.state.owner
        data = body.model_dump(mode="json")
        stamp = now()
        with engine.begin() as conn:
            validate_parent(conn, owner, None, data.get("parent_id"))
            count = conn.execute(
                select(func.count()).select_from(table).where(table.c.owner == owner)
            ).scalar_one()
            if count >= MAX_SAVED_RUNS:
                raise HTTPException(
                    422,
                    f"This workspace already holds {MAX_SAVED_RUNS} simulations. Delete older "
                    "simulations before saving another.",
                )
            rid = identifier()
            conn.execute(
                insert(table).values(
                    id=rid,
                    owner=owner,
                    created=stamp,
                    updated=stamp,
                    company=data["company_name"][:200],
                    scenario=data["scenario"][:4000],
                    verdict=_verdict_of(data),
                    parent=data.get("parent_id"),
                    data=data,
                )
            )
        return _detail(rid, data, stamp, stamp)

    @app.get("/api/focus/runs/{rid}")
    def focus_get_run(request: Request, rid: str):
        owner = request.state.owner
        with engine.connect() as conn:
            row = find_row(conn, owner, rid)
        return _detail(rid, row["data"] or {}, row["created"], row["updated"])

    @app.put("/api/focus/runs/{rid}")
    def focus_update_run(request: Request, rid: str, body: RunPayload):
        owner = request.state.owner
        data = body.model_dump(mode="json")
        stamp = now()
        with engine.begin() as conn:
            row = find_row(conn, owner, rid)
            validate_parent(conn, owner, rid, data.get("parent_id"))
            previous = row.get("data") or {}
            if data.get("actuals") is None and previous.get("actuals"):
                data["actuals"] = previous["actuals"]
            result = conn.execute(
                update(table)
                .where(table.c.id == rid, table.c.owner == owner)
                .values(
                    updated=stamp,
                    company=data["company_name"][:200],
                    scenario=data["scenario"][:4000],
                    verdict=_verdict_of(data),
                    parent=data.get("parent_id"),
                    data=data,
                )
            )
            if not result.rowcount:
                raise HTTPException(404, "Saved simulation not found in this workspace.")
        return _detail(rid, data, row["created"], stamp)

    @app.delete("/api/focus/runs/{rid}")
    def focus_delete_run(request: Request, rid: str):
        owner = request.state.owner
        with engine.begin() as conn:
            result = conn.execute(delete(table).where(table.c.id == rid, table.c.owner == owner))
            if not result.rowcount:
                raise HTTPException(404, "Saved simulation not found in this workspace.")
        return {"deleted": True, "id": rid}

    @app.put("/api/focus/runs/{rid}/actuals")
    def focus_record_actuals(request: Request, rid: str, body: Actuals):
        owner = request.state.owner
        record = body.model_dump(mode="json")
        has_value = (
            record.get("observed_churn") is not None or record.get("observed_nps") is not None
        )
        has_notes = bool(str(record.get("notes") or "").strip())
        record["recorded_at"] = now() if (has_value or has_notes) else None
        stamp = now()
        with engine.begin() as conn:
            row = find_row(conn, owner, rid)
            data = dict(row.get("data") or {})
            if has_value or has_notes:
                data["actuals"] = record
            else:
                data.pop("actuals", None)
            result = conn.execute(
                update(table)
                .where(table.c.id == rid, table.c.owner == owner)
                .values(updated=stamp, data=data)
            )
            if not result.rowcount:
                raise HTTPException(404, "Saved simulation not found in this workspace.")
        return _detail(rid, data, row["created"], stamp)
