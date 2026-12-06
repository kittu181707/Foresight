import {
  createLiveRun,
  fetchRunCompare,
  fetchRunDetail,
  getApiBase,
  getStreamUrl,
  isBackendConfiguredForHost,
  waitForServerWakeup,
  type BYOKHeaders,
} from "./client";
import { groupSavedReactions, useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type {
  ActivityEvent,
  BudgetSummary,
  CompanyProfile,
  CompareResponse,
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
const PENDING_RUN_KEY = "market_mirror_pending_run";
const RECOVERY_WINDOW_MS = 300_000;
const RECOVERY_INTERVAL_MS = 4_000;
const STATUS_REQUEST_MS = 8_000;
const COMPARE_REQUEST_MS = 90_000;
const COMPARE_BACKOFF_MS = [1_000, 2_000];

function rememberRun(runId: string | null) {
  try {
    if (runId) sessionStorage.setItem(PENDING_RUN_KEY, JSON.stringify({ runId, backend: getApiBase() }));
    else sessionStorage.removeItem(PENDING_RUN_KEY);
  } catch { /* Same-tab recovery still works when storage is unavailable. */ }
}

export function cancelActiveRunConnection(): void {
  activeRunController?.abort();
  activeRunController = null;
  activeEventSource?.close();
  activeEventSource = null;
  rememberRun(null);
}

function savedStatus(detail: Record<string, unknown> | null): unknown {
  return (detail?.run as { status?: unknown } | undefined)?.status;
}

async function readRun(runId: string, signal: AbortSignal) {
  return fetchRunDetail(runId, AbortSignal.any([signal, AbortSignal.timeout(STATUS_REQUEST_MS)])).catch(() => null);
}

async function readCompare(runId: string, signal: AbortSignal) {
  for (let attempt = 0; attempt <= COMPARE_BACKOFF_MS.length && !signal.aborted; attempt += 1) {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), COMPARE_REQUEST_MS);
    try {
      return await fetchRunCompare(runId, AbortSignal.any([signal, timeout.signal]));
    } catch {
      // Failed comparison requests never qualify the simulation's result.
    } finally {
      clearTimeout(timer);
    }
    const backoff = COMPARE_BACKOFF_MS[attempt];
    if (backoff != null) await waitForNextCheck(signal, backoff);
  }
  return null;
}

async function finishComparison(runId: string, signal: AbortSignal, finish: (compare: CompareResponse) => Promise<void> | void) {
  const store = useMarketMirrorStore;
  store.setState({ runRecovery: "comparing" });
  const compare = await readCompare(runId, signal);
  if (signal.aborted) return;
  if (!compare) {
    store.setState({ runRecovery: "comparison-paused" });
    return;
  }
  await finish(compare);
  if (!signal.aborted) rememberRun(null);
}

async function finishSavedRun(runId: string, detail: Record<string, unknown>, signal: AbortSignal) {
  if (signal.aborted) return;
  const store = useMarketMirrorStore.getState();
  if (savedStatus(detail) === "completed") {
    await finishComparison(runId, signal, (compare) => store.hydrateLoadedRun(detail, compare));
    return;
  }
  store.hydrateLoadedRun(detail, null);
  if (savedStatus(detail) === "failed" && !useMarketMirrorStore.getState().errorMessage) {
    store.setFailed("The analysis server reported that this run failed.");
  }
  rememberRun(null);
}

function waitForNextCheck(signal: AbortSignal, delay = RECOVERY_INTERVAL_MS): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, delay);
    signal.addEventListener("abort", done, { once: true });
  });
}

async function recoverRun(
  runId: string,
  signal: AbortSignal,
  finish: (detail: Record<string, unknown>) => Promise<void>,
  isSettled: () => boolean = () => false,
) {
  const comparing = useMarketMirrorStore.getState().runRecovery === "comparing";
  if (!comparing) useMarketMirrorStore.setState({ runRecovery: "checking" });
  const until = Date.now() + RECOVERY_WINDOW_MS;
  while (!signal.aborted && !isSettled() && Date.now() < until) {
    const detail = await readRun(runId, signal);
    if (signal.aborted || isSettled()) return;
    const status = savedStatus(detail);
    if (detail && (status === "completed" || status === "failed")) {
      await finish(detail);
      return;
    }
    if (detail && status === "running" && !useMarketMirrorStore.getState().companyName) {
      useMarketMirrorStore.getState().hydrateLoadedRun(detail, null);
      useMarketMirrorStore.setState({ runRecovery: comparing ? "comparing" : "checking" });
    }
    await waitForNextCheck(signal);
  }
  if (!signal.aborted && !isSettled()) useMarketMirrorStore.setState({ runRecovery: comparing ? "comparison-paused" : "paused" });
}

export async function checkExistingAnalysis(runId: string, comparing = false) {
  if (!isBackendConfiguredForHost()) return;
  cancelActiveRunConnection();
  const controller = new AbortController();
  activeRunController = controller;
  rememberRun(runId);
  useMarketMirrorStore.setState({ screen: "analysis", status: "running", runId, runRecovery: comparing ? "comparing" : "checking" });
  await recoverRun(runId, controller.signal, (detail) => finishSavedRun(runId, detail, controller.signal));
}

export function resumePendingAnalysis() {
  if (useMarketMirrorStore.getState().status !== "idle") return;
  let saved: { runId?: string; backend?: string } | null;
  try {
    saved = JSON.parse(sessionStorage.getItem(PENDING_RUN_KEY) ?? "null");
  } catch {
    return;
  }
  if (typeof saved?.runId === "string" && saved.runId && saved.backend === getApiBase()) {
    useMarketMirrorStore.setState({ companyName: "", ticker: null, logoUrl: null, events: [] });
    void checkExistingAnalysis(saved.runId);
  }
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
  if (!isBackendConfiguredForHost()) {
    store.setWaking(0, req);
    store.setFailed("The live FastAPI backend is not configured for this deployment.");
    return;
  }

  store.setWaking(0, req);
  const wake = await waitForServerWakeup({
    baseOverride: getApiBase(),
    onTick: (seconds) => store.setWaking(seconds, req),
    signal,
  });
  if (signal.aborted) return;
  if (!wake.ready) {
    store.setBackendStatus("unreachable");
    store.setFailed(wake.reason || "Unable to reach the analysis service. Please try again.");
    return;
  }
  store.setBackendStatus("connected");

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

  rememberRun(created.run_id);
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
  let settled = false;
  let checking = false;

  function closeStream() {
    es.close();
    if (activeEventSource === es) activeEventSource = null;
  }

  function claimOutcome() {
    if (settled || signal.aborted) return false;
    settled = true;
    closeStream();
    return true;
  }

  function recover() {
    if (checking || settled || signal.aborted) return;
    checking = true;
    void recoverRun(created.run_id, signal, async (detail) => {
      if (claimOutcome()) await finishSavedRun(created.run_id, detail, signal);
    }, () => settled).finally(() => { checking = false; });
  }

  es.addEventListener("open", () => {
    if (!settled && !signal.aborted) useMarketMirrorStore.setState({ runRecovery: null });
  });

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
    if (!Array.isArray(d.all_variants)) {
      closeStream();
      recover();
      return;
    }
    if (!claimOutcome()) return;
    const detailRequest = readRun(created.run_id, signal);
    await finishComparison(created.run_id, signal, async (compareData) => {
      const detail = await detailRequest;
      if (signal.aborted) return;
      const winner = (d.winner as StrategyVariant | null) || null;
      const streamedFeedback = d.reactions_by_strategy as Record<string, PersonaReaction[]> | undefined;
      store.setCompleted({
        winner,
        allVariants: (d.all_variants as StrategyVariant[]) || [],
        confirmation: (d.confirmation as ConfirmationResult | null) || null,
        constraintWarning: String(d.constraint_warning || ""),
        budget: (d.budget as BudgetSummary | null) || null,
        traceId: d.trace_id ? String(d.trace_id) : undefined,
        compareData,
        personas: Array.isArray(d.personas) ? d.personas as Persona[] : Array.isArray(detail?.personas) ? detail.personas as Persona[] : undefined,
        reactionsByStrategy: { ...groupSavedReactions(detail?.reactions, winner?.id), ...streamedFeedback },
        agentSteps: detail?.agent_steps,
      });
      store.pushEvent(mkEvent("complete", "Run finished", "The result and evidence are ready.", "Orchestrator"));
    });
  });

  es.addEventListener("error", (ev) => {
    if (signal.aborted || settled) return;
    const data = safeParse(ev as MessageEvent);
    if (typeof data.message === "string" && data.message.trim()) {
      if (!claimOutcome()) return;
      const msg = data.message;
      rememberRun(null);
      store.setFailed(msg);
      store.pushEvent(mkEvent("error", "Run Failed", msg, "Orchestrator"));
    } else {
      recover();
    }
  });
}
