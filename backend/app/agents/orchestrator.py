"""Autonomous multi-agent Orchestrator state machine for Market Mirror."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

from app.agents.analyst import (
    cluster_themes,
    compute_alignment_score,
    compute_panel_metrics,
)
from app.agents.panels import get_cached_fundamentals_summary, simulate_panel_batches
from app.agents.persona_architect import run_persona_architect
from app.agents.researcher import run_researcher
from app.agents.skeptic import audit_reactions
from app.agents.strategist import propose_strategy_variants, select_winning_variant
from app.db import Database
from app.providers.budget import BudgetManager
from app.providers.llm import BYOKKeys, LLMRouter
from app.schemas import (
    AgentStepRecord,
    CreateRunRequest,
    FinancialBaseline,
    Persona,
    PersonaReaction,
    StrategyVariant,
    ThemeCluster,
)
from app.telemetry import current_trace_id, scrub_secrets, traced_span
from app.tools.market import fetch_fundamentals, fetch_peer_multiples
from app.tools.registry import ToolRegistry
from app.tools.search import retrieve_context_chunks, web_search


class RunEventBus:
    """In-memory per-run pub/sub queue for live SSE streaming."""

    def __init__(self) -> None:
        self._queues: dict[str, list[asyncio.Queue[dict[str, Any]]]] = {}
        self._history: dict[str, list[dict[str, Any]]] = {}

    def subscribe(self, run_id: str) -> tuple[list[dict[str, Any]], asyncio.Queue[dict[str, Any]]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._queues.setdefault(run_id, []).append(q)
        past = list(self._history.get(run_id, []))
        return past, q

    def unsubscribe(self, run_id: str, q: asyncio.Queue[dict[str, Any]]) -> None:
        subs = self._queues.get(run_id, [])
        if q in subs:
            subs.remove(q)

    async def publish(self, run_id: str, event_type: str, data: dict[str, Any]) -> None:
        payload = {"event": event_type, "data": data}
        self._history.setdefault(run_id, []).append(payload)
        for q in list(self._queues.get(run_id, [])):
            await q.put(payload)


event_bus = RunEventBus()


def build_tool_registry() -> ToolRegistry:
    """Instantiate and register all agent tools."""
    reg = ToolRegistry()
    reg.register("web_search", web_search)
    reg.register("retrieve_context_chunks", retrieve_context_chunks)
    reg.register("fetch_fundamentals", fetch_fundamentals)
    reg.register("fetch_peer_multiples", fetch_peer_multiples)
    reg.register("get_cached_fundamentals", get_cached_fundamentals_summary)
    reg.register("compute_analytics", _analyst_tool_wrapper)
    return reg


def _analyst_tool_wrapper(
    reactions: list[PersonaReaction],
    personas: list[Persona],
    mode: str,
    embeddings: list[list[float]] | None = None,
) -> dict[str, Any]:
    cust = compute_panel_metrics(reactions, personas, "customer") if mode in ("customer", "dual") else None
    inv = compute_panel_metrics(reactions, personas, "investor") if mode in ("investor", "dual") else None
    alignment = compute_alignment_score(cust, inv)
    themes: list[ThemeCluster] = []
    if cust and cust.sample_size > 0:
        themes.extend(cluster_themes(reactions, "customer", embeddings=embeddings))
    if inv and inv.sample_size > 0:
        themes.extend(cluster_themes(reactions, "investor", embeddings=embeddings))
    return {"customer": cust, "investor": inv, "alignment": alignment, "themes": themes}


async def execute_run(
    *,
    run_id: str,
    req: CreateRunRequest,
    keys: BYOKKeys,
    db: Database,
    llm_override: LLMRouter | None = None,
    tools_override: ToolRegistry | None = None,
) -> dict[str, Any]:
    """Execute the full closed-loop multi-agent strategy review and persist all artifacts."""
    budget = BudgetManager(max_calls=36, max_tokens=180_000, max_duration_sec=180.0)
    llm = llm_override or LLMRouter(keys=keys, budget=budget)
    tools = tools_override or build_tool_registry()

    async def emit(ev: str, data: dict[str, Any]) -> None:
        await event_bus.publish(run_id, ev, data)

    async def persist_step(step: AgentStepRecord) -> None:
        await db.execute(
            """
            INSERT INTO agent_steps
                (id, run_id, round_num, agent_name, tool_name, input_summary, output_summary,
                 latency_ms, tokens_used, model_used, trace_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                step.id,
                step.run_id,
                step.round_num,
                step.agent_name,
                step.tool_name,
                step.input_summary,
                step.output_summary,
                step.latency_ms,
                step.tokens_used,
                step.model_used,
                step.trace_id,
                step.created_at,
            ),
        )

    async def log_agent(
        agent_name: str,
        round_num: int,
        input_summary: str,
        output_summary: str,
        latency_ms: float,
        tokens_used: int = 0,
        model_used: str = "",
    ) -> None:
        await persist_step(
            AgentStepRecord(
                id=str(uuid.uuid4()),
                run_id=run_id,
                round_num=round_num,
                agent_name=agent_name,
                tool_name=None,
                input_summary=scrub_secrets(input_summary)[:280],
                output_summary=scrub_secrets(output_summary)[:320],
                latency_ms=round(latency_ms, 2),
                tokens_used=tokens_used,
                model_used=model_used,
                trace_id=current_trace_id(),
            )
        )

    with traced_span("orchestrator.run", {"run.id": run_id, "company": req.company_name, "mode": req.mode}):
        trace_id = current_trace_id()
        await db.execute("UPDATE runs SET trace_id = ? WHERE id = ?", (trace_id, run_id))

        try:
            # 1. Researcher
            await emit("agent_started", {"agent": "Researcher", "round": 0, "trace_id": trace_id})
            t0 = time.perf_counter()
            company_profile, baseline = await run_researcher(
                run_id=run_id,
                company_name=req.company_name,
                ticker=req.ticker,
                pasted_context=req.pasted_context,
                as_of_date=req.as_of_date,
                llm=llm,
                tools=tools,
                db=db,
                emit_event=emit,
                persist_step=persist_step,
            )
            await log_agent(
                "Researcher",
                0,
                f"company={req.company_name}, ticker={req.ticker}",
                f"is_public={company_profile.is_public}, ticker={company_profile.ticker}, history_days={baseline.history_days}",
                (time.perf_counter() - t0) * 1000.0,
            )
            await db.execute(
                "UPDATE runs SET ticker = ?, company_profile_json = ?, financial_baseline_json = ? WHERE id = ?",
                (
                    company_profile.ticker,
                    company_profile.model_dump_json(),
                    baseline.model_dump_json(),
                    run_id,
                ),
            )
            await emit(
                "tool_result",
                {
                    "agent": "Researcher",
                    "tool": "company_intel_ready",
                    "round": 0,
                    "company_profile": company_profile.model_dump(),
                    "financial_baseline": baseline.model_dump(),
                },
            )

            # 2. Persona Architect (blind to scenario by default)
            await emit(
                "agent_started",
                {"agent": "PersonaArchitect", "round": 0, "blind_personas": req.blind_personas},
            )
            t0 = time.perf_counter()
            archetypes, personas = await run_persona_architect(
                company_profile=company_profile,
                mode=req.mode,
                population_size=req.population_size,
                blind_personas=req.blind_personas,
                scenario_text=req.scenario_text,
                llm=llm,
                db=db,
            )
            await log_agent(
                "PersonaArchitect",
                0,
                f"mode={req.mode}, size={req.population_size}, blind={req.blind_personas}",
                f"Generated {len(personas)} personas across {len(archetypes)} archetypes",
                (time.perf_counter() - t0) * 1000.0,
            )
            await db.executemany(
                """
                INSERT INTO personas (id, run_id, panel_type, archetype_name, name, demographics_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        p.id,
                        run_id,
                        p.panel_type,
                        p.archetype_name,
                        p.name,
                        p.model_dump_json(),
                    )
                    for p in personas
                ],
            )
            await emit(
                "tool_result",
                {
                    "agent": "PersonaArchitect",
                    "tool": "personas_ready",
                    "round": 0,
                    "count": len(personas),
                    "archetypes": [a.model_dump() for a in archetypes],
                    "personas": [p.model_dump() for p in personas],
                },
            )

            # 3. Round 0 Simulation + Skeptic Audit + Deterministic Analysis
            all_variants: list[StrategyVariant] = []
            round0_variant = StrategyVariant(
                id=str(uuid.uuid4()),
                round_num=0,
                label="Original Strategy (Round 0)",
                strategy_text=req.scenario_text,
                rationale="Baseline decision submitted by user.",
            )
            round0_variant = await _evaluate_variant(
                run_id=run_id,
                variant=round0_variant,
                personas=personas,
                mode=req.mode,
                company_profile=company_profile,
                baseline=baseline,
                use_skeptic=req.use_skeptic,
                llm=llm,
                tools=tools,
                db=db,
                emit=emit,
                persist_step=persist_step,
                log_agent=log_agent,
            )
            all_variants.append(round0_variant)
            await emit("round_complete", {"round": 0, "variants": [round0_variant.model_dump()]})

            best_so_far = round0_variant.alignment.combined_alignment_score if round0_variant.alignment else 0.0
            current_best_variant = round0_variant

            # 4. Closed-Loop Revision Rounds (up to max_rounds - 1, capped at 3 total rounds)
            # Stratified subset of personas for fast, budget-safe revision testing
            stratified_personas = _stratify_subset(personas, max_per_panel=10)
            total_rounds = min(req.max_rounds, 3)

            for round_num in range(1, total_rounds):
                if not llm.budget.has_budget(min_calls=4):
                    break
                if (
                    current_best_variant.alignment
                    and current_best_variant.alignment.quadrant == "Win-Win"
                    and current_best_variant.alignment.combined_alignment_score >= 35.0
                ):
                    break

                await emit("agent_started", {"agent": "Strategist", "round": round_num})
                t0 = time.perf_counter()
                proposed = await propose_strategy_variants(
                    round_num=round_num,
                    company_profile=company_profile,
                    baseline=baseline,
                    current_strategy=current_best_variant.strategy_text,
                    alignment=current_best_variant.alignment,  # type: ignore[arg-type]
                    customer_metrics=current_best_variant.customer_metrics,
                    investor_metrics=current_best_variant.investor_metrics,
                    themes=current_best_variant.themes,
                    user_constraint=req.user_constraint,
                    llm=llm,
                    num_variants=2,
                )
                await log_agent(
                    "Strategist",
                    round_num,
                    f"best_score={best_so_far}",
                    f"Proposed {len(proposed)} variant(s): {[v.label for v in proposed]}",
                    (time.perf_counter() - t0) * 1000.0,
                )
                await emit(
                    "revision",
                    {"round": round_num, "variants": [v.model_dump() for v in proposed]},
                )

                round_evaluated: list[StrategyVariant] = []
                for variant in proposed:
                    if not llm.budget.has_budget(min_calls=2):
                        break
                    evaluated = await _evaluate_variant(
                        run_id=run_id,
                        variant=variant,
                        personas=stratified_personas,
                        mode=req.mode,
                        company_profile=company_profile,
                        baseline=baseline,
                        use_skeptic=req.use_skeptic,
                        llm=llm,
                        tools=tools,
                        db=db,
                        emit=emit,
                        persist_step=persist_step,
                        log_agent=log_agent,
                    )
                    round_evaluated.append(evaluated)
                    all_variants.append(evaluated)

                await emit(
                    "round_complete",
                    {"round": round_num, "variants": [v.model_dump() for v in round_evaluated]},
                )

                if not round_evaluated:
                    break

                round_best = max(
                    round_evaluated,
                    key=lambda v: v.alignment.combined_alignment_score if v.alignment else -999.0,
                )
                round_best_score = round_best.alignment.combined_alignment_score if round_best.alignment else -999.0
                if round_best_score <= best_so_far + 0.5:
                    # Score stopped improving meaningfully -> early stop loop
                    break
                best_so_far = round_best_score
                current_best_variant = round_best

            # 5. Final Judge Step
            winner = select_winning_variant(all_variants)
            for v in all_variants:
                await db.execute(
                    "UPDATE strategies SET is_winner = ?, alignment_json = ? WHERE id = ?",
                    (1 if v.id == winner.id else 0, v.alignment.model_dump_json() if v.alignment else None, v.id),
                )

            budget_summary = llm.budget.summary()
            await db.execute(
                "UPDATE runs SET status = ?, budget_summary_json = ? WHERE id = ?",
                ("completed", json.dumps(budget_summary), run_id),
            )
            await emit(
                "complete",
                {
                    "run_id": run_id,
                    "winner": winner.model_dump(),
                    "all_variants": [v.model_dump() for v in all_variants],
                    "budget": budget_summary,
                    "trace_id": trace_id,
                },
            )
            return {"run_id": run_id, "winner": winner, "variants": all_variants, "budget": budget_summary}

        except Exception as exc:
            err_msg = scrub_secrets(str(exc))
            await db.execute("UPDATE runs SET status = ?, error_message = ? WHERE id = ?", ("failed", err_msg, run_id))
            await emit("error", {"run_id": run_id, "message": err_msg})
            raise


async def _evaluate_variant(
    *,
    run_id: str,
    variant: StrategyVariant,
    personas: list[Persona],
    mode: str,
    company_profile: Any,
    baseline: FinancialBaseline,
    use_skeptic: bool,
    llm: LLMRouter,
    tools: ToolRegistry,
    db: Database,
    emit: Callable[[str, dict[str, Any]], Awaitable[None]],
    persist_step: Callable[[AgentStepRecord], Awaitable[None]],
    log_agent: Callable[..., Awaitable[None]],
) -> StrategyVariant:
    """Run panels in parallel, audit via Skeptic (re-running rejected items once), and run deterministic Analyst."""
    panels_to_run = ["customer", "investor"] if mode == "dual" else [mode]

    await emit("agent_started", {"agent": "Panels", "round": variant.round_num, "variant": variant.label})
    t0 = time.perf_counter()
    panel_tasks = [
        simulate_panel_batches(
            run_id=run_id,
            round_num=variant.round_num,
            panel_type=p_type,  # type: ignore[arg-type]
            personas=personas,
            company_profile=company_profile,
            baseline=baseline,
            strategy_text=variant.strategy_text,
            llm=llm,
            tools=tools,
            emit_event=emit,
            persist_step=persist_step,
        )
        for p_type in panels_to_run
    ]
    panel_results = await asyncio.gather(*panel_tasks)
    reactions: list[PersonaReaction] = [r for batch in panel_results for r in batch]
    await log_agent(
        "Panels",
        variant.round_num,
        f"variant={variant.label}",
        f"Collected {len(reactions)} reactions",
        (time.perf_counter() - t0) * 1000.0,
    )

    # Skeptic Audit (optional for ablation)
    if use_skeptic:
        await emit("agent_started", {"agent": "Skeptic", "round": variant.round_num, "variant": variant.label})
        t0 = time.perf_counter()
        critique = await audit_reactions(reactions, baseline, llm=llm, use_llm_critique=False)
        await log_agent(
            "Skeptic",
            variant.round_num,
            f"auditing {len(reactions)} reactions",
            critique.summary,
            (time.perf_counter() - t0) * 1000.0,
        )
        await emit("critique", {"round": variant.round_num, "variant": variant.label, **critique.model_dump()})

        if not critique.passed and llm.budget.has_budget(min_calls=1):
            rejected_set = set(critique.rejected_persona_ids)
            retry_personas = [p for p in personas if p.id in rejected_set] if rejected_set else personas[:6]
            retry_panels = sorted({p.panel_type for p in retry_personas})
            for p_type in retry_panels:
                fixed = await simulate_panel_batches(
                    run_id=run_id,
                    round_num=variant.round_num,
                    panel_type=p_type,
                    personas=retry_personas,
                    company_profile=company_profile,
                    baseline=baseline,
                    strategy_text=variant.strategy_text,
                    llm=llm,
                    tools=tools,
                    emit_event=emit,
                    persist_step=persist_step,
                    extra_guidance=critique.summary,
                )
                fixed_map = {r.persona_id: r for r in fixed}
                reactions = [fixed_map.get(r.persona_id, r) for r in reactions]

    # Deterministic Analyst (via logged ToolRegistry)
    await emit("agent_started", {"agent": "Analyst", "round": variant.round_num, "variant": variant.label})
    embeddings = await llm.embed_texts([r.reasoning for r in reactions])
    analytics = await tools.call(
        run_id=run_id,
        round_num=variant.round_num,
        agent_name="Analyst",
        tool_name="compute_analytics",
        kwargs={"reactions": reactions, "personas": personas, "mode": mode, "embeddings": embeddings},
        emit_event=emit,
        persist_step=persist_step,
    )
    variant.customer_metrics = analytics["customer"]
    variant.investor_metrics = analytics["investor"]
    variant.alignment = analytics["alignment"]
    variant.themes = analytics["themes"]

    # Persist StrategyVariant & Reactions
    await db.execute(
        """
        INSERT INTO strategies
            (id, run_id, round_num, label, strategy_text, rationale,
             customer_metrics_json, investor_metrics_json, alignment_json, themes_json, is_winner)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            variant.id,
            run_id,
            variant.round_num,
            variant.label,
            variant.strategy_text,
            variant.rationale,
            variant.customer_metrics.model_dump_json() if variant.customer_metrics else None,
            variant.investor_metrics.model_dump_json() if variant.investor_metrics else None,
            variant.alignment.model_dump_json() if variant.alignment else None,
            json.dumps([t.model_dump() for t in variant.themes]),
            0,
        ),
    )
    await db.executemany(
        """
        INSERT INTO reactions
            (id, run_id, round_num, strategy_id, persona_id, panel_type,
             sentiment_score, sentiment_label, action_intent, willingness_to_pay_delta_pct,
             cited_metrics_json, reasoning_text)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                str(uuid.uuid4()),
                run_id,
                variant.round_num,
                variant.id,
                r.persona_id,
                r.panel_type,
                r.sentiment_score,
                r.sentiment_label,
                r.action_intent,
                r.willingness_to_pay_delta_pct,
                json.dumps(r.cited_metrics),
                r.reasoning,
            )
            for r in reactions
        ],
    )
    return variant


def _stratify_subset(personas: list[Persona], max_per_panel: int = 10) -> list[Persona]:
    """Select an even archetype-stratified subset for Round 1/2 revision re-testing."""
    subset: list[Persona] = []
    for panel in ("customer", "investor"):
        panel_list = [p for p in personas if p.panel_type == panel]
        if len(panel_list) <= max_per_panel:
            subset.extend(panel_list)
            continue
        by_arch: dict[str, list[Persona]] = {}
        for p in panel_list:
            by_arch.setdefault(p.archetype_name, []).append(p)
        idx = 0
        picked: list[Persona] = []
        while len(picked) < max_per_panel:
            progressed = False
            for arch_list in by_arch.values():
                if idx < len(arch_list) and len(picked) < max_per_panel:
                    picked.append(arch_list[idx])
                    progressed = True
            if not progressed:
                break
            idx += 1
        subset.extend(picked)
    return subset
