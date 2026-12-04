import {
  checkBackendHealth,
  createLiveRun,
  fetchRunCompare,
  fetchRunDetail,
  getApiBase,
  getStreamUrl,
  runServerlessAnalyze,
  waitForServerWakeup,
  type BYOKHeaders,
} from "./client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type {
  ActivityEvent,
  BudgetSummary,
  CompanyProfile,
  ConfirmationResult,
  CreateRunRequest,
  FinancialBaseline,
  Persona,
  PersonaArchetype,
  PersonaReaction,
  StrategyVariant,
} from "../types/api";

let activeRunController: AbortController | null = null;
let activeEventSource: EventSource | null = null;

export function cancelActiveRunConnection(): void {
  activeRunController?.abort();
  activeRunController = null;
  activeEventSource?.close();
  activeEventSource = null;
}

function mkEvent(
  type: ActivityEvent["type"],
  title: string,
  detail: string,
  agent?: string,
  round?: number,
  tool?: string
): ActivityEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    type,
    agent,
    tool,
    round,
    title,
    detail,
  };
}

export async function runLiveSimulation(
  req: CreateRunRequest,
  byok?: BYOKHeaders
): Promise<void> {
  const store = useMarketMirrorStore.getState();
  cancelActiveRunConnection();
  const controller = new AbortController();
  activeRunController = controller;
  const { signal } = controller;

  const quickHealth = await checkBackendHealth(getApiBase(), 4500);
  if (signal.aborted) return;

  // If Vercel serverless API is answering on same origin, run directly via /api/analyze
  if (quickHealth.ok && quickHealth.runtime === "vercel-serverless") {
    store.startNewRunState({
      runId: `mm-${Date.now().toString(36)}`,
      req,
      mode: req.mode,
      optimizeFor: req.optimize_for,
      companyName: req.company_name,
      ticker: req.ticker?.trim().toUpperCase() || null,
      scenarioText: req.scenario_text,
      userConstraint: req.user_constraint || "",
    });
    try {
      const { detail, compare } = await runServerlessAnalyze(req, signal);
      if (!signal.aborted) store.hydrateLoadedRun(detail, compare);
    } catch (err) {
      if (signal.aborted) return;
      useMarketMirrorStore
        .getState()
        .setFailed(err instanceof Error ? err.message : "Analysis could not complete.");
    }
    return;
  }

  // External FastAPI backend: wake up sleeping container if needed
  if (!quickHealth.ok) {
    store.setWaking(0, req);
    const wake = await waitForServerWakeup({
      baseOverride: getApiBase(),
      maxWaitMs: 60_000,
      pollIntervalMs: 2_500,
      onTick: (sec) => {
        if (!signal.aborted && useMarketMirrorStore.getState().status === "waking") {
          useMarketMirrorStore.getState().setWaking(sec, req);
        }
      },
      signal,
    });
    if (signal.aborted) return;
    if (!wake.ready) {
      store.setBackendStatus("unreachable");
      store.setFailed(wake.reason || "Unable to reach the analysis service. Please try again.");
      return;
    }
    store.setBackendStatus("connected");
  }

  let created: { run_id: string; status: string; stream_url: string };
  try {
    created = await createLiveRun(req, byok, signal);
  } catch (err) {
    if (signal.aborted) return;
    const msg = err instanceof Error ? err.message : "Failed to start analysis";
    store.setWaking(0, req);
    store.setFailed(msg);
    return;
  }
  if (signal.aborted) return;

  store.startNewRunState({
    runId: created.run_id,
    req,
    mode: req.mode,
    optimizeFor: req.optimize_for,
    companyName: req.company_name,
    ticker: req.ticker?.trim().toUpperCase() || null,
    scenarioText: req.scenario_text,
    userConstraint: req.user_constraint || "",
  });

  const es = new EventSource(getStreamUrl(created.run_id));
  activeEventSource = es;

  const safeParse = (ev: MessageEvent): Record<string, unknown> => {
    try {
      return JSON.parse(ev.data) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  es.addEventListener("agent_started", (ev) => {
    const d = safeParse(ev as MessageEvent);
    if (d.trace_id) store.setTraceId(String(d.trace_id));
    store.pushEvent(
      mkEvent(
        "agent_started",
        `${String(d.agent)} started`,
        d.variant ? `Evaluating ${String(d.variant)}` : `Round ${Number(d.round ?? 0)}`,
        String(d.agent),
        Number(d.round ?? 0)
      )
    );
  });

  es.addEventListener("agent_finished", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const agent = String(d.agent);
    store.pushEvent({
      ...mkEvent("agent_finished", `${agent} finished`, String(d.output || "Completed"), agent, Number(d.round ?? 0)),
      payload: { latency_ms: d.latency_ms },
    });
  });

  es.addEventListener("tool_call", (ev) => {
    const d = safeParse(ev as MessageEvent);
    store.pushEvent(
      mkEvent(
        "tool_call",
        `Tool call: ${String(d.tool)}`,
        String(d.input || ""),
        String(d.agent),
        Number(d.round ?? 0),
        String(d.tool)
      )
    );
  });

  es.addEventListener("tool_result", (ev) => {
    const d = safeParse(ev as MessageEvent);
    if (d.trace_id) store.setTraceId(String(d.trace_id));
    if (d.tool === "company_intel_ready" && d.company_profile && d.financial_baseline) {
      store.setCompanyIntel(
        d.company_profile as CompanyProfile,
        d.financial_baseline as FinancialBaseline
      );
    }
    if (d.tool === "personas_ready" && d.personas) {
      store.setPersonasReady(
        (d.archetypes as PersonaArchetype[]) || [],
        d.personas as Persona[]
      );
    }
    store.pushEvent(
      mkEvent(
        "tool_result",
        `Tool result: ${String(d.tool)}`,
        d.latency_ms ? `${String(d.latency_ms)}ms — ${String(d.output || "")}` : String(d.output || "Completed"),
        String(d.agent),
        Number(d.round ?? 0),
        String(d.tool)
      )
    );
  });

  es.addEventListener("reaction_batch", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const batch = (d.reactions as PersonaReaction[]) || [];
    store.appendReactions(batch);
    store.pushEvent(
      mkEvent(
        "reaction_batch",
        `${String(d.agent)} batch (${batch.length})`,
        `Round ${Number(d.round ?? 0)} — ${String(d.panel_type)} reactions streamed`,
        String(d.agent),
        Number(d.round ?? 0)
      )
    );
  });

  es.addEventListener("warning", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const msg = String(d.message || "Warning");
    store.pushWarning(msg);
    store.pushEvent(
      mkEvent("warning", `Warning (${String(d.agent || "System")})`, msg, String(d.agent || "System"), Number(d.round ?? 0))
    );
  });

  es.addEventListener("critique", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const status = d.passed ? "PASSED" : d.re_audit_passed ? "FIXED & PASSED" : "FLAGGED";
    store.pushEvent(
      mkEvent(
        "critique",
        `Skeptic [${String(d.panel_type || "panel")}]: ${status}`,
        String(d.summary || ""),
        "Skeptic",
        Number(d.round ?? 0)
      )
    );
  });

  es.addEventListener("revision", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const vars = (d.variants as StrategyVariant[]) || [];
    for (const v of vars) store.upsertVariant(v);
    store.pushEvent(
      mkEvent(
        "revision",
        `Strategist proposed ${vars.length} variant(s)`,
        vars.map((v) => v.label).join(" | "),
        "Strategist",
        Number(d.round ?? 1)
      )
    );
  });

  es.addEventListener("round_complete", (ev) => {
    const d = safeParse(ev as MessageEvent);
    const vars = (d.variants as StrategyVariant[]) || [];
    store.setRoundComplete(vars);
    store.pushEvent(
      mkEvent(
        "round_complete",
        `Round ${Number(d.round ?? 0)} complete`,
        `${vars.length} variant(s) scored`,
        "Orchestrator",
        Number(d.round ?? 0)
      )
    );
  });

  es.addEventListener("complete", async (ev) => {
    const d = safeParse(ev as MessageEvent);
    es.close();
    if (activeEventSource === es) activeEventSource = null;
    if (signal.aborted) return;
    const [compareData, detail] = await Promise.all([
      fetchRunCompare(created.run_id).catch(() => null), fetchRunDetail(created.run_id).catch(() => null),
    ]);
    if (signal.aborted) return;
    if (!Array.isArray(d.all_variants) && detail) {
      store.hydrateLoadedRun(detail, compareData);
      return;
    }
    const winner = (d.winner as StrategyVariant | null) || null;
    const savedReactions = detail?.reactions as (PersonaReaction & { strategy_id: string })[] | undefined;
    store.setCompleted({
      winner,
      allVariants: (d.all_variants as StrategyVariant[]) || [],
      confirmation: (d.confirmation as ConfirmationResult | null) || null,
      constraintWarning: String(d.constraint_warning || ""),
      budget: (d.budget as BudgetSummary | null) || null,
      traceId: d.trace_id ? String(d.trace_id) : undefined,
      compareData,
      reactions: savedReactions?.filter((reaction) => reaction.strategy_id === winner?.id),
    });
    store.pushEvent(
      mkEvent("complete", "Run finished", compareData ? "The result and evidence are ready." : "A paired comparison was not available.", "Orchestrator")
    );
  });

  es.addEventListener("error", (ev) => {
    if (signal.aborted) return;
    const me = ev as MessageEvent;
    if (me.data) {
      const d = safeParse(me);
      const msg = String(d.message || "Simulation failed");
      store.setFailed(msg);
      store.pushEvent(mkEvent("error", "Run Failed", msg, "Orchestrator"));
    } else if (useMarketMirrorStore.getState().status === "running") {
      const msg = "Live SSE connection interrupted before completion. Check server health or retry.";
      store.setFailed(msg);
      store.pushEvent(mkEvent("error", "Connection Lost", msg, "Orchestrator"));
    }
    if (activeEventSource === es) activeEventSource = null;
    es.close();
  });
}
