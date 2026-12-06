"""Autonomous multi-agent Orchestrator state machine for Market Mirror."""

from __future__ import annotations

import asyncio
import json
import math
import time
import uuid
from collections import OrderedDict
from typing import Any, Awaitable, Callable

from app.agents.analyst import (
    cluster_themes,
    compute_alignment_score,
    compute_paired_delta,
    compute_panel_metrics,
)
from app.agents.panels import get_cached_fundamentals_summary, simulate_panel_batches
from app.agents.persona_architect import run_persona_architect
from app.agents.researcher import run_researcher
from app.agents.skeptic import audit_reactions
from app.agents.strategist import (
    propose_strategy_variants,
    select_winning_variant,
    verify_constraint_satisfaction,
)
from app.config import get_settings
from app.db import Database
from app.providers.budget import BudgetExceeded, BudgetManager
from app.providers.llm import BYOKKeys, DailyQuotaReached, LLMRouter
from app.report_evidence import build_comparison, observed_objections
from app.schemas import (
    AgentStepRecord,
    ConfirmationResult,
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
    """Bounded in-memory per-run pub/sub queue for live SSE streaming."""

    def __init__(self, max_runs: int = 50, ttl_after_done_sec: float = 300.0) -> None:
        self._queues: dict[str, list[asyncio.Queue[dict[str, Any]]]] = {}
        self._history: OrderedDict[str, list[dict[str, Any]]] = OrderedDict()
        self._max_runs = max_runs
        self._ttl_after_done_sec = ttl_after_done_sec
        self._cleanup_tasks: set[asyncio.Task[Any]] = set()

    def subscribe(self, run_id: str) -> tuple[list[dict[str, Any]], asyncio.Queue[dict[str, Any]]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._queues.setdefault(run_id, []).append(q)
        past = list(self._history.get(run_id, []))
        return past, q

    def unsubscribe(self, run_id: str, q: asyncio.Queue[dict[str, Any]]) -> None:
        subs = self._queues.get(run_id, [])
        if q in subs:
            subs.remove(q)
        if not subs and run_id in self._queues:
            del self._queues[run_id]

    async def publish(self, run_id: str, event_type: str, data: dict[str, Any]) -> None:
        payload = {"event": event_type, "data": data}
        if run_id not in self._history:
            while len(self._history) >= self._max_runs:
                self._history.popitem(last=False)
            self._history[run_id] = []
        else:
            self._history.move_to_end(run_id)
        self._history[run_id].append(payload)

        for q in list(self._queues.get(run_id, [])):
            await q.put(payload)

        if event_type in ("complete", "error"):
            task = asyncio.create_task(self._cleanup_later(run_id))
            self._cleanup_tasks.add(task)
            task.add_done_callback(self._cleanup_tasks.discard)

    async def _cleanup_later(self, run_id: str) -> None:
        await asyncio.sleep(self._ttl_after_done_sec)
        if not self._queues.get(run_id):
            self._history.pop(run_id, None)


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
    alignment = compute_alignment_score(cust, inv, reactions=reactions, personas=personas)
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
    confirm_winner: bool = True,
) -> dict[str, Any]:
    """Execute the closed-loop multi-agent strategy review and persist all artifacts."""
    budget = BudgetManager(max_calls=48, max_tokens=220_000, max_duration_sec=210.0)
    llm = llm_override or LLMRouter(keys=keys, budget=budget)
    tools = tools_override or build_tool_registry()
    settings = get_settings()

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
        await emit("agent_finished", {
            "agent": agent_name, "round": round_num, "output": scrub_secrets(output_summary)[:320],
            "latency_ms": round(latency_ms, 2),
        })

    with traced_span("orchestrator.run", {"run.id": run_id, "company": req.company_name, "mode": req.mode}):
        trace_id = current_trace_id()
        await db.execute("UPDATE runs SET trace_id = ? WHERE id = ?", (trace_id, run_id))

        all_variants: list[StrategyVariant] = []
        variant_reactions: dict[str, list[PersonaReaction]] = {}
        personas: list[Persona] = []
        phase_timings_sec: dict[str, float] = {}
        run_t0 = time.perf_counter()

        def report_feedback(variants: list[StrategyVariant]) -> dict[str, Any]:
            return {
                "personas": [persona.model_dump() for persona in personas],
                "reactions_by_strategy": {
                    variant.id: [reaction.model_dump() for reaction in variant_reactions.get(variant.id, [])]
                    for variant in variants if variant.round_num == 0 or variant.is_winner
                },
            }

        def begin_phase(name: str) -> float:
            if isinstance(llm, LLMRouter):
                llm.stage = name
            return time.perf_counter()

        def run_summary() -> dict[str, Any]:
            phase_timings_sec["total_wall_clock_sec"] = round(time.perf_counter() - run_t0, 2)
            summary = {**llm.budget.summary(), "phase_timings_sec": phase_timings_sec}
            if isinstance(llm, LLMRouter):
                summary.update(
                    calls_per_provider=dict(llm.provider_calls),
                    request_attempts_by_stage={name: dict(counts) for name, counts in llm.request_attempts_by_stage.items()},
                    failover_count=llm.failover_count,
                    rate_limit_hits=llm.rate_limit_hits,
                )
            return summary

        try:
            # 1. Researcher
            if not llm.budget.has_budget(min_calls=1, min_seconds=3.0):
                raise BudgetExceeded("Time or call budget exhausted before Researcher.")
            await emit("agent_started", {"agent": "Researcher", "round": 0, "trace_id": trace_id})
            t0 = begin_phase("researcher")
            company_profile, baseline = await run_researcher(
                run_id=run_id,
                company_name=req.company_name,
                ticker=req.ticker,
                scenario_text=req.scenario_text,
                pasted_context=req.pasted_context,
                as_of_date=req.as_of_date,
                llm=llm,
                tools=tools,
                db=db,
                emit_event=emit,
                persist_step=persist_step,
            )
            phase_timings_sec["researcher"] = round(time.perf_counter() - t0, 2)
            await log_agent(
                "Researcher",
                0,
                f"company={req.company_name}, ticker={req.ticker}",
                f"is_public={company_profile.is_public}, ticker={company_profile.ticker}, history_days={baseline.history_days}",
                phase_timings_sec["researcher"] * 1000.0,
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
            if not llm.budget.has_budget(min_calls=1, min_seconds=3.0):
                raise BudgetExceeded("Time or call budget exhausted before PersonaArchitect.")
            await emit(
                "agent_started",
                {"agent": "PersonaArchitect", "round": 0, "blind_personas": req.blind_personas},
            )
            t0 = begin_phase("persona_architect")
            archetypes, personas = await run_persona_architect(
                company_profile=company_profile,
                mode=req.mode,
                population_size=req.population_size,
                blind_personas=req.blind_personas,
                scenario_text=req.scenario_text,
                llm=llm,
                db=db,
            )
            phase_timings_sec["persona_architect"] = round(time.perf_counter() - t0, 2)
            await log_agent(
                "PersonaArchitect",
                0,
                f"mode={req.mode}, size={req.population_size}, blind={req.blind_personas}",
                f"Generated {len(personas)} personas across {len(archetypes)} archetypes",
                phase_timings_sec["persona_architect"] * 1000.0,
            )
            await db.executemany(
                """
                INSERT INTO personas (id, run_id, panel_type, archetype_name, name, demographics_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (p.id, run_id, p.panel_type, p.archetype_name, p.name, p.model_dump_json())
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

            # 3. Round 0 Baseline Simulation (evaluated on FULL persona population)
            if not llm.budget.has_budget(min_calls=1, min_seconds=3.0):
                raise BudgetExceeded("Time or call budget exhausted before Round 0 panels.")
            round0_variant = StrategyVariant(
                id=str(uuid.uuid4()),
                round_num=0,
                label="Original Strategy (Round 0)",
                strategy_text=req.scenario_text,
                rationale="Baseline decision submitted by user.",
            )
            r0_t0 = begin_phase("round_0")
            round0_variant = await verify_constraint_satisfaction(
                variant=round0_variant,
                user_constraint=req.user_constraint,
                llm=llm if llm.budget.has_budget(min_calls=1, min_seconds=3.0) else None,
            )
            round0_variant, r0_rx = await _evaluate_variant(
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
            phase_timings_sec["round_0"] = round(time.perf_counter() - r0_t0, 2)
            all_variants.append(round0_variant)
            variant_reactions[round0_variant.id] = r0_rx
            await emit("round_complete", {"round": 0, "variants": [round0_variant.model_dump()]})

            current_best_variant = round0_variant

            # Compute exact call cost per evaluation from real batch counts + Skeptic + constraint checks
            panels_to_run = ["customer", "investor"] if req.mode == "dual" else [req.mode]
            panel_batch_calls = sum(
                math.ceil(sum(1 for p in personas if p.panel_type == pt) / 8)
                for pt in panels_to_run
            )
            skeptic_calls = len(panels_to_run) if req.use_skeptic else 0
            constraint_calls = 1 if (req.user_constraint and req.user_constraint.strip()) else 0
            calls_per_eval = panel_batch_calls + skeptic_calls + constraint_calls
            confirm_reserve = calls_per_eval * 2

            # 4. Closed-Loop Revision Rounds (evaluated on the EXACT SAME personas + paired CI early-stop)
            total_rounds = min(req.max_rounds, 3)

            for round_num in range(1, total_rounds):
                if not llm.budget.has_budget(min_calls=confirm_reserve + calls_per_eval + 1, min_seconds=20.0):
                    await emit(
                        "warning",
                        {
                            "agent": "Orchestrator",
                            "round": round_num,
                            "message": "Stopped revision loop early to reserve budget for confirmation or respect time/call cutoff.",
                        },
                    )
                    break
                if (
                    current_best_variant.alignment
                    and current_best_variant.alignment.quadrant in ("Win-Win", "Customer Favorable", "Investor Favorable")
                    and current_best_variant.alignment.combined_alignment_score >= 35.0
                ):
                    break

                await emit("agent_started", {"agent": "Strategist", "round": round_num})
                t0 = begin_phase(f"strategist_r{round_num}")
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
                    optimize_for=req.optimize_for,
                    source_variant_id=current_best_variant.id,
                    objections=observed_objections(variant_reactions[current_best_variant.id], personas),
                    original_decision=req.scenario_text,
                )
                strat_sec = round(time.perf_counter() - t0, 2)
                phase_timings_sec[f"strategist_r{round_num}"] = strat_sec
                await log_agent(
                    "Strategist",
                    round_num,
                    f"best_variant={current_best_variant.label}",
                    f"Proposed {len(proposed)} variant(s): {[v.label for v in proposed]}",
                    strat_sec * 1000.0,
                )
                await emit(
                    "revision",
                    {"round": round_num, "variants": [v.model_dump() for v in proposed]},
                )

                round_evaluated: list[StrategyVariant] = []
                r_eval_t0 = begin_phase(f"round_{round_num}_panels")
                for variant in proposed:
                    if not llm.budget.has_budget(min_calls=confirm_reserve + calls_per_eval, min_seconds=12.0):
                        await emit(
                            "warning",
                            {
                                "agent": "Orchestrator",
                                "round": round_num,
                                "message": "Skipped remaining variant in round to preserve confirmation budget.",
                            },
                        )
                        break
                    evaluated, v_rx = await _evaluate_variant(
                        run_id=run_id,
                        variant=variant,
                        personas=personas,  # Same population as Round 0!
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
                    variant_reactions[evaluated.id] = v_rx

                phase_timings_sec[f"round_{round_num}_panels"] = round(time.perf_counter() - r_eval_t0, 2)
                await emit(
                    "round_complete",
                    {"round": round_num, "variants": [v.model_dump() for v in round_evaluated]},
                )

                if not round_evaluated:
                    break

                round_best = select_winning_variant(
                    round_evaluated,
                    min_effect_points=settings.min_effect_points,
                    optimize_for=req.optimize_for,
                )
                paired = compute_paired_delta(r0_rx, variant_reactions[round_best.id], personas)
                if not (paired["paired_ci_low"] > 0 and paired["paired_delta"] >= settings.min_effect_points):
                    # Gain did not beat paired CI noise threshold vs Round 0 -> stop early
                    break
                current_best_variant = round_best

            # 5. Pure Objective-Aware Winner Selection + Final Single-Pass Labeling + Like-for-Like Confirmation Pass
            chosen = select_winning_variant(
                all_variants,
                min_effect_points=settings.min_effect_points,
                optimize_for=req.optimize_for,
            )
            paired_vs_r0 = compute_paired_delta(r0_rx, variant_reactions[chosen.id], personas)
            improved_beyond_noise = (
                chosen.id != round0_variant.id
                and paired_vs_r0["paired_ci_low"] > 0
                and paired_vs_r0["paired_delta"] >= settings.min_effect_points
            )

            labeled_variants: list[StrategyVariant] = []
            for v in all_variants:
                vc = v.model_copy(deep=True)
                vc.is_winner = vc.id == chosen.id
                if vc.is_winner and vc.alignment:
                    # Never overwrite "Abandon"; only upgrade "Pivot" -> "Best Trade-Off" if improved beyond noise
                    if vc.alignment.verdict == "Pivot" and improved_beyond_noise:
                        vc.alignment.verdict = "Best Trade-Off"
                labeled_variants.append(vc)

            winner = next(v for v in labeled_variants if v.is_winner)

            # Winner Confirmation Pass (like-for-like panels + Skeptic + targeted re-run) isolated in its own BudgetExceeded guard
            confirmation: ConfirmationResult | None = None
            eval_count = 2 if winner.id != round0_variant.id else 1
            needed_calls = calls_per_eval * eval_count
            if confirm_winner and llm.budget.has_budget(min_calls=needed_calls, min_seconds=12.0):
                conf_t0 = begin_phase("confirmation_pass")
                try:
                    await emit("agent_started", {"agent": "ConfirmationPass", "round": winner.round_num})
                    r0_score_1 = round0_variant.alignment.combined_alignment_score if round0_variant.alignment else 0.0
                    win_score_1 = winner.alignment.combined_alignment_score if winner.alignment else 0.0

                    r0_rx_2, baseline_audit_unresolved = await _simulate_and_audit_panels(
                        run_id=run_id,
                        round_num=round0_variant.round_num,
                        variant_label=f"{round0_variant.label} [Confirmation]",
                        personas=personas,
                        mode=req.mode,
                        company_profile=company_profile,
                        baseline=baseline,
                        strategy_text=round0_variant.strategy_text,
                        use_skeptic=req.use_skeptic,
                        llm=llm,
                        tools=tools,
                        emit=emit,
                        persist_step=persist_step,
                        log_agent=log_agent,
                        shuffle_seed=2,
                    )
                    r0_a2 = _analyst_tool_wrapper(r0_rx_2, personas, req.mode)["alignment"]
                    r0_score_2 = r0_a2.combined_alignment_score

                    if winner.id == round0_variant.id:
                        win_score_2 = r0_score_2
                        winner_repeat_complete = False
                    else:
                        win_rx_2, winner_audit_unresolved = await _simulate_and_audit_panels(
                            run_id=run_id,
                            round_num=winner.round_num,
                            variant_label=f"{winner.label} [Confirmation]",
                            personas=personas,
                            mode=req.mode,
                            company_profile=company_profile,
                            baseline=baseline,
                            strategy_text=winner.strategy_text,
                            use_skeptic=req.use_skeptic,
                            llm=llm,
                            tools=tools,
                            emit=emit,
                            persist_step=persist_step,
                            log_agent=log_agent,
                            shuffle_seed=2,
                        )
                        win_a2 = _analyst_tool_wrapper(win_rx_2, personas, req.mode)["alignment"]
                        win_score_2 = win_a2.combined_alignment_score
                        winner_repeat_complete = (
                            not baseline_audit_unresolved
                            and not winner_audit_unresolved
                            and {r.persona_id for r in r0_rx_2} == {r.persona_id for r in win_rx_2}
                            and len(win_rx_2) >= 0.85 * len(personas)
                        )

                    r0_mean = round((r0_score_1 + r0_score_2) / 2.0, 2)
                    win_mean = round((win_score_1 + win_score_2) / 2.0, 2)
                    conf_delta = round(win_mean - r0_mean, 2)
                    repeat_delta = round(win_score_2 - r0_score_2, 2)
                    confirmation = ConfirmationResult(
                        run_count=2,
                        round0_mean=r0_mean,
                        winner_mean=win_mean,
                        confirmed_delta=conf_delta,
                        repeat_delta=repeat_delta,
                        confirmed=(winner_repeat_complete and repeat_delta >= settings.min_effect_points and conf_delta >= settings.min_effect_points),
                    )
                    await log_agent("ConfirmationPass", winner.round_num, winner.label,
                                    f"Repeat-pass lift {repeat_delta:+.2f}; confirmed={confirmation.confirmed}",
                                    (time.perf_counter() - conf_t0) * 1000)
                    await emit(
                        "tool_result",
                        {
                            "agent": "ConfirmationPass",
                            "tool": "confirmation_pass",
                            "round": winner.round_num,
                            "confirmation": confirmation.model_dump(),
                        },
                    )
                except DailyQuotaReached:
                    raise
                except (RuntimeError, TimeoutError) as conf_exc:
                    confirmation = None
                    await emit(
                        "warning",
                        {
                            "agent": "ConfirmationPass",
                            "round": winner.round_num,
                            "message": f"Confirmation pass stopped ({scrub_secrets(str(conf_exc))}); proceeding with unconfirmed (single run) completion.",
                        },
                    )
                finally:
                    phase_timings_sec["confirmation_pass"] = round(time.perf_counter() - conf_t0, 2)
            else:
                await emit(
                    "warning",
                    {
                        "agent": "ConfirmationPass",
                        "round": winner.round_num,
                        "message": "Confirmation pass skipped due to insufficient remaining budget; result is unconfirmed (single run).",
                    },
                )

            for v in labeled_variants:
                await db.execute(
                    "UPDATE strategies SET is_winner = ?, alignment_json = ? WHERE id = ?",
                    (1 if v.is_winner else 0, v.alignment.model_dump_json() if v.alignment else None, v.id),
                )

            constraint_warning = ""
            if req.user_constraint and req.user_constraint.strip():
                if all(v.constraint_status == "violated" for v in labeled_variants):
                    constraint_warning = "No variant satisfied the constraint"
                elif winner.constraint_status == "unverified":
                    constraint_warning = "Winner's constraint could not be verified"
                if constraint_warning:
                    await emit("warning", {"agent": "Orchestrator", "message": constraint_warning})

            comparison = build_comparison(
                [variant.model_dump() for variant in labeled_variants], variant_reactions, personas,
                confirmation.model_dump() if confirmation else None, constraint_warning, settings.min_effect_points,
                paired=paired_vs_r0,
            )
            budget_summary = run_summary()
            await db.execute(
                "UPDATE runs SET status = ?, budget_summary_json = ?, confirmation_json = ?, constraint_warning = ?, comparison_json = ? WHERE id = ?",
                (
                    "completed",
                    json.dumps(budget_summary),
                    confirmation.model_dump_json() if confirmation else None,
                    constraint_warning,
                    json.dumps(comparison),
                    run_id,
                ),
            )
            await emit(
                "complete",
                {
                    "run_id": run_id,
                    "winner": winner.model_dump(),
                    "all_variants": [v.model_dump() for v in labeled_variants],
                    "confirmation": confirmation.model_dump() if confirmation else None,
                    "constraint_warning": constraint_warning,
                    "budget": budget_summary,
                    "trace_id": trace_id,
                    **report_feedback(labeled_variants),
                },
            )
            return {
                "run_id": run_id,
                "winner": winner,
                "variants": labeled_variants,
                "confirmation": confirmation,
                "constraint_warning": constraint_warning,
                "budget": budget_summary,
                "phase_timings_sec": phase_timings_sec,
            }

        except BudgetExceeded as exc:
            llm.budget.partial = True
            msg = scrub_secrets(str(exc))
            await emit("warning", {"agent": "Orchestrator", "message": f"Completed partially on budget cutoff: {msg}"})

            partial_winner: StrategyVariant | None = None
            labeled_partial: list[StrategyVariant] = []
            constraint_warning = ""
            if all_variants:
                chosen = select_winning_variant(
                    all_variants,
                    min_effect_points=settings.min_effect_points,
                    optimize_for=req.optimize_for,
                )
                for v in all_variants:
                    vc = v.model_copy(deep=True)
                    vc.is_winner = vc.id == chosen.id
                    labeled_partial.append(vc)
                    await db.execute("UPDATE strategies SET is_winner = ? WHERE id = ?", (1 if vc.is_winner else 0, vc.id))
                partial_winner = next(v for v in labeled_partial if v.is_winner)
                if req.user_constraint and req.user_constraint.strip():
                    if all(v.constraint_status == "violated" for v in labeled_partial):
                        constraint_warning = "No variant satisfied the constraint"
                    elif partial_winner.constraint_status == "unverified":
                        constraint_warning = "Winner's constraint could not be verified"

            comparison = await asyncio.to_thread(
                build_comparison, [variant.model_dump() for variant in labeled_partial], variant_reactions, personas,
                None, constraint_warning, settings.min_effect_points,
            )
            budget_summary = run_summary()
            await db.execute(
                "UPDATE runs SET status = ?, budget_summary_json = ?, constraint_warning = ?, error_message = ?, comparison_json = ? WHERE id = ?",
                ("completed", json.dumps(budget_summary), constraint_warning, msg, json.dumps(comparison), run_id),
            )
            await emit(
                "complete",
                {
                    "run_id": run_id,
                    "winner": partial_winner.model_dump() if partial_winner else None,
                    "all_variants": [v.model_dump() for v in labeled_partial],
                    "confirmation": None,
                    "constraint_warning": constraint_warning,
                    "budget": budget_summary,
                    "trace_id": trace_id,
                    **report_feedback(labeled_partial),
                },
            )
            return {
                "run_id": run_id,
                "winner": partial_winner,
                "variants": labeled_partial,
                "confirmation": None,
                "constraint_warning": constraint_warning,
                "budget": budget_summary,
            }

        except Exception as exc:
            err_msg = scrub_secrets(str(exc))
            await db.execute(
                "UPDATE runs SET status = ?, error_message = ?, budget_summary_json = ? WHERE id = ?",
                ("failed", err_msg, json.dumps(run_summary()), run_id),
            )
            await emit("error", {"run_id": run_id, "message": err_msg})
            raise


async def _run_panels_only(
    *,
    run_id: str,
    round_num: int,
    personas: list[Persona],
    mode: str,
    company_profile: Any,
    baseline: FinancialBaseline,
    strategy_text: str,
    llm: LLMRouter,
    tools: ToolRegistry,
    emit: Callable[[str, dict[str, Any]], Awaitable[None]],
    persist_step: Callable[[AgentStepRecord], Awaitable[None]],
    shuffle_seed: int | None = None,
) -> list[PersonaReaction]:
    panels_to_run = ["customer", "investor"] if mode == "dual" else [mode]
    panel_tasks = [
        asyncio.create_task(
            simulate_panel_batches(
                run_id=run_id,
                round_num=round_num,
                panel_type=p_type,  # type: ignore[arg-type]
                personas=personas,
                company_profile=company_profile,
                baseline=baseline,
                strategy_text=strategy_text,
                llm=llm,
                tools=tools,
                emit_event=emit,
                persist_step=persist_step,
                shuffle_seed=shuffle_seed,
            )
        )
        for p_type in panels_to_run
    ]
    try:
        panel_results = await asyncio.gather(*panel_tasks)
    finally:
        for task in panel_tasks:
            task.cancel()
        await asyncio.gather(*panel_tasks, return_exceptions=True)
    return [r for batch in panel_results for r in batch]


async def _simulate_and_audit_panels(
    *,
    run_id: str,
    round_num: int,
    variant_label: str,
    personas: list[Persona],
    mode: str,
    company_profile: Any,
    baseline: FinancialBaseline,
    strategy_text: str,
    use_skeptic: bool,
    llm: LLMRouter,
    tools: ToolRegistry,
    emit: Callable[[str, dict[str, Any]], Awaitable[None]],
    persist_step: Callable[[AgentStepRecord], Awaitable[None]],
    log_agent: Callable[..., Awaitable[None]],
    shuffle_seed: int | None = None,
) -> tuple[list[PersonaReaction], bool]:
    """Run panels in parallel, audit each panel separately via Skeptic + targeted re-run + re-audit."""
    panels_to_run = ["customer", "investor"] if mode == "dual" else [mode]

    await emit("agent_started", {"agent": "Panels", "round": round_num, "variant": variant_label})
    t0 = time.perf_counter()
    reactions = await _run_panels_only(
        run_id=run_id, round_num=round_num, personas=personas, mode=mode,
        company_profile=company_profile, baseline=baseline, strategy_text=strategy_text,
        llm=llm, tools=tools, emit=emit, persist_step=persist_step, shuffle_seed=shuffle_seed,
    )
    await log_agent(
        "Panels",
        round_num,
        f"variant={variant_label}",
        f"Collected {len(reactions)}/{len(personas)} reactions",
        (time.perf_counter() - t0) * 1000.0,
    )

    audit_unresolved = False
    if use_skeptic:
        await emit("agent_started", {"agent": "Skeptic", "round": round_num, "variant": variant_label})
        for p_type in panels_to_run:
            t0 = time.perf_counter()
            panel_rx = [r for r in reactions if r.panel_type == p_type]
            critique = await audit_reactions(
                panel_rx,
                baseline,
                panel_type=p_type,  # type: ignore[arg-type]
                llm=llm,
                use_llm_critique=True,
                emit_event=emit,
                round_num=round_num,
            )

            if not critique.passed and llm.budget.has_budget(min_calls=1, min_seconds=5.0):
                rejected_set = set(critique.rejected_persona_ids)
                panel_personas = [p for p in personas if p.panel_type == p_type]
                retry_personas = [p for p in panel_personas if p.id in rejected_set] or panel_personas[:6]
                fixed = await simulate_panel_batches(
                    run_id=run_id,
                    round_num=round_num,
                    panel_type=p_type,  # type: ignore[arg-type]
                    personas=retry_personas,
                    company_profile=company_profile,
                    baseline=baseline,
                    strategy_text=strategy_text,
                    llm=llm,
                    tools=tools,
                    emit_event=emit,
                    persist_step=persist_step,
                    extra_guidance=critique.summary,
                    shuffle_seed=shuffle_seed,
                )
                fixed_map = {r.persona_id: r for r in fixed}
                reactions = [fixed_map.get(r.persona_id, r) for r in reactions]

                patched_rx = [r for r in reactions if r.panel_type == p_type]
                re_critique = await audit_reactions(
                    patched_rx,
                    baseline,
                    panel_type=p_type,  # type: ignore[arg-type]
                    llm=llm,
                    use_llm_critique=False,
                )
                critique.re_audit_passed = re_critique.passed
                if not re_critique.passed:
                    audit_unresolved = True
                critique.summary = f"{critique.summary} | Re-audit: {'PASSED' if re_critique.passed else re_critique.summary}"

            await log_agent(
                "Skeptic",
                round_num,
                f"panel={p_type}, count={len(panel_rx)}",
                critique.summary,
                (time.perf_counter() - t0) * 1000.0,
            )
            await emit(
                "critique",
                {
                    "round": round_num,
                    "variant": variant_label,
                    "audit_unresolved": audit_unresolved,
                    **critique.model_dump(),
                },
            )

    return reactions, audit_unresolved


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
) -> tuple[StrategyVariant, list[PersonaReaction]]:
    """Run panels + Skeptic audit and deterministic Analyst, then persist variant and reactions."""
    reactions, audit_unresolved = await _simulate_and_audit_panels(
        run_id=run_id,
        round_num=variant.round_num,
        variant_label=variant.label,
        personas=personas,
        mode=mode,
        company_profile=company_profile,
        baseline=baseline,
        strategy_text=variant.strategy_text,
        use_skeptic=use_skeptic,
        llm=llm,
        tools=tools,
        emit=emit,
        persist_step=persist_step,
        log_agent=log_agent,
    )

    # Track coverage per variant (B1)
    covered_ids = sorted({r.persona_id for r in reactions})
    variant.covered_persona_ids = covered_ids
    variant.coverage_pct = round((len(covered_ids) / max(len(personas), 1)) * 100.0, 1)
    variant.audit_unresolved = audit_unresolved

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

    await db.execute(
        """
        INSERT INTO strategies
            (id, run_id, round_num, label, strategy_text, rationale,
             constraint_satisfied, constraint_status, constraint_note,
             covered_persona_ids_json, coverage_pct, audit_unresolved,
             customer_metrics_json, investor_metrics_json, alignment_json, themes_json, revision_evidence_json, is_winner)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            variant.id,
            run_id,
            variant.round_num,
            variant.label,
            variant.strategy_text,
            variant.rationale,
            1 if variant.constraint_status == "satisfied" else 0,
            variant.constraint_status,
            variant.constraint_note,
            json.dumps(variant.covered_persona_ids),
            variant.coverage_pct,
            1 if variant.audit_unresolved else 0,
            variant.customer_metrics.model_dump_json() if variant.customer_metrics else None,
            variant.investor_metrics.model_dump_json() if variant.investor_metrics else None,
            variant.alignment.model_dump_json() if variant.alignment else None,
            json.dumps([t.model_dump() for t in variant.themes]),
            variant.revision_evidence.model_dump_json() if variant.revision_evidence else None,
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
    return variant, reactions
