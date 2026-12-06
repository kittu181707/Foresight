import { create } from "zustand";
import { ENV_API_BASE, setApiBase as setClientApiBase } from "../api/client";
import type {
  ActivityEvent,
  BudgetSummary,
  CompareResponse,
  CompanyProfile,
  ConfirmationResult,
  CreateRunRequest,
  FinancialBaseline,
  OptimizeFor,
  Persona,
  PersonaArchetype,
  PersonaReaction,
  RunSummary,
  SimulationMode,
  StrategyVariant,
} from "../types/api";

export type AppScreen = "home" | "analysis" | "analyses" | "methodology";
export type DashboardTab = "overview" | "compare";
export const FREE_QUOTA_MESSAGE = "Daily free quota reached. Add your own key under Backend & Keys or try again tomorrow.";

interface MarketMirrorState {
  screen: AppScreen;
  activeTab: DashboardTab;

  // Live backend URL & health status (initialized from VITE_API_BASE_URL if provided)
  apiBaseUrl: string;
  backendStatus: "unknown" | "connected" | "waking" | "unreachable";
  settingsModalOpen: boolean;

  // Form / Edit-and-rerun draft fields (never hardcoded)
  draftCompanyName: string;
  draftTicker: string;
  draftLogoUrl: string;
  draftMode: SimulationMode;
  draftOptimizeFor: OptimizeFor;
  draftScenarioText: string;
  draftUserConstraint: string;
  draftPastedContext: string;
  draftPopulationSize: number;
  draftMaxRounds: number;
  draftUseSkeptic: boolean;
  draftBlindPersonas: boolean;

  // BYOK kept strictly in memory (never localStorage)
  geminiKey: string;
  groqKey: string;

  // Active run state
  lastRequest: CreateRunRequest | null;
  runId: string | null;
  runCreatedAt: string | null;
  runRecovery: "checking" | "paused" | null;
  status: "idle" | "pulling" | "selecting_lens" | "waking" | "running" | "completed" | "failed";
  wakeupSeconds: number;
  mode: SimulationMode;
  optimizeFor: OptimizeFor;
  companyName: string;
  ticker: string | null;
  logoUrl: string | null;
  scenarioText: string;
  userConstraint: string;
  traceId: string;
  errorMessage: string | null;
  constraintWarning: string;

  companyProfile: CompanyProfile | null;
  financialBaseline: FinancialBaseline | null;
  archetypes: PersonaArchetype[];
  personas: Persona[];
  reactionsByStrategy: Record<string, PersonaReaction[]>;
  variants: StrategyVariant[];
  winner: StrategyVariant | null;
  confirmation: ConfirmationResult | null;
  compareData: CompareResponse | null;
  budgetSummary: BudgetSummary | null;

  events: ActivityEvent[];
  warnings: string[];
  history: RunSummary[];

  // Actions
  setScreen: (screen: AppScreen) => void;
  setActiveTab: (tab: DashboardTab) => void;
  setApiBaseUrl: (url: string) => void;
  setBackendStatus: (status: "unknown" | "connected" | "waking" | "unreachable") => void;
  setSettingsModalOpen: (open: boolean) => void;
  setDraftTarget: (companyName: string, ticker: string, logoUrl?: string) => void;
  setDraftForm: (patch: Partial<{
    draftCompanyName: string;
    draftTicker: string;
    draftLogoUrl: string;
    draftMode: SimulationMode;
    draftOptimizeFor: OptimizeFor;
    draftScenarioText: string;
    draftUserConstraint: string;
    draftPastedContext: string;
    draftPopulationSize: number;
    draftMaxRounds: number;
    draftUseSkeptic: boolean;
    draftBlindPersonas: boolean;
  }>) => void;
  setBYOKKeys: (geminiKey: string, groqKey: string) => void;
  beginDataPull: (params: {
    companyName: string;
    ticker: string | null;
    logoUrl: string | null;
    scenarioText: string;
  }) => void;
  setSelectingLens: () => void;
  setWaking: (seconds: number, req: CreateRunRequest) => void;
  startNewRunState: (params: {
    runId: string;
    req?: CreateRunRequest;
    mode: SimulationMode;
    optimizeFor?: OptimizeFor;
    companyName: string;
    ticker: string | null;
    logoUrl?: string | null;
    scenarioText: string;
    userConstraint: string;
  }) => void;
  setTraceId: (traceId: string) => void;
  setCompanyIntel: (profile: CompanyProfile, baseline: FinancialBaseline) => void;
  setPersonasReady: (archetypes: PersonaArchetype[], personas: Persona[]) => void;
  upsertVariant: (variant: StrategyVariant) => void;
  setRoundComplete: (variants: StrategyVariant[]) => void;
  setCompleted: (payload: {
    winner: StrategyVariant | null;
    allVariants: StrategyVariant[];
    confirmation: ConfirmationResult | null;
    constraintWarning?: string;
    budget: BudgetSummary | null;
    traceId?: string;
    compareData?: CompareResponse | null;
    personas?: Persona[];
    reactionsByStrategy?: Record<string, PersonaReaction[]>;
    agentSteps?: unknown;
  }) => void;
  setCompareData: (compare: CompareResponse) => void;
  setFailed: (message: string) => void;
  pushEvent: (event: ActivityEvent) => void;
  pushWarning: (msg: string) => void;
  setHistory: (runs: RunSummary[]) => void;
  hydrateLoadedRun: (detail: Record<string, unknown>, compare: CompareResponse | null) => void;
  editAndRerun: () => void;
  resetToSetup: () => void;
  resetToLanding: () => void;
}

export function groupSavedReactions(records: unknown, legacyStrategyId?: string): Record<string, PersonaReaction[]> {
  const reactions = Array.isArray(records) ? records as (PersonaReaction & { strategy_id?: string })[] : [];
  const fallbackId = reactions.some((reaction) => reaction.strategy_id) ? undefined : legacyStrategyId;
  const groups: Record<string, PersonaReaction[]> = Object.create(null);
  for (const reaction of reactions) {
    const strategyId = reaction.strategy_id || fallbackId;
    if (strategyId) (groups[strategyId] ??= []).push(reaction);
  }
  return groups;
}

function savedAgentEvents(records: unknown): ActivityEvent[] {
  const steps = Array.isArray(records) ? records as Array<Record<string, unknown>> : [];
  return steps.map((step, index) => ({
    id: String(step.id || index),
    timestamp: String(step.created_at || new Date().toISOString()),
    type: step.tool_name ? "tool_result" : "agent_finished",
    agent: String(step.agent_name || "Agent"),
    tool: step.tool_name ? String(step.tool_name) : undefined,
    round: Number(step.round_num || 0),
    title: step.tool_name ? `${String(step.agent_name)} → ${String(step.tool_name)}` : String(step.agent_name || "Agent"),
    detail: String(step.output_summary || ""),
    payload: { latency_ms: Number(step.latency_ms || 0) },
  }));
}

export const useMarketMirrorStore = create<MarketMirrorState>((set) => ({
  screen: "home",
  activeTab: "overview",

  apiBaseUrl: ENV_API_BASE,
  backendStatus: "unknown",
  settingsModalOpen: false,

  draftCompanyName: "",
  draftTicker: "",
  draftLogoUrl: "",
  draftMode: "dual",
  draftOptimizeFor: "balanced",
  draftScenarioText: "",
  draftUserConstraint: "",
  draftPastedContext: "",
  draftPopulationSize: 16,
  draftMaxRounds: 2,
  draftUseSkeptic: true,
  draftBlindPersonas: true,

  geminiKey: "",
  groqKey: "",

  lastRequest: null,
  runId: null,
  runCreatedAt: null,
  runRecovery: null,
  status: "idle",
  wakeupSeconds: 0,
  mode: "dual",
  optimizeFor: "balanced",
  companyName: "",
  ticker: null,
  logoUrl: null,
  scenarioText: "",
  userConstraint: "",
  traceId: "",
  errorMessage: null,
  constraintWarning: "",

  companyProfile: null,
  financialBaseline: null,
  archetypes: [],
  personas: [],
  reactionsByStrategy: {},
  variants: [],
  winner: null,
  confirmation: null,
  compareData: null,
  budgetSummary: null,

  events: [],
  warnings: [],
  history: [],

  setScreen: (screen) => set({ screen }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setApiBaseUrl: (url) => {
    const clean = url.trim().replace(/\/+$/, "");
    setClientApiBase(clean);
    set({ apiBaseUrl: clean, backendStatus: "unknown" });
  },
  setBackendStatus: (backendStatus) => set({ backendStatus }),
  setSettingsModalOpen: (settingsModalOpen) => set({ settingsModalOpen }),
  setDraftTarget: (draftCompanyName, draftTicker, draftLogoUrl = "") =>
    set({ draftCompanyName, draftTicker, draftLogoUrl }),
  setDraftForm: (patch) => set((s) => ({ ...s, ...patch })),
  setBYOKKeys: (geminiKey, groqKey) => set({ geminiKey, groqKey }),

  beginDataPull: ({ companyName, ticker, logoUrl, scenarioText }) =>
    set({
      screen: "analysis",
      activeTab: "overview",
      status: "pulling",
      runId: null,
      companyName,
      ticker,
      logoUrl,
      scenarioText,
      draftCompanyName: companyName,
      draftTicker: ticker || "",
      draftLogoUrl: logoUrl || "",
      draftScenarioText: scenarioText,
      errorMessage: null,
      events: [],
      variants: [],
      winner: null,
      compareData: null,
      confirmation: null,
      companyProfile: null,
      financialBaseline: null,
      archetypes: [],
      personas: [],
      reactionsByStrategy: {},
    }),

  setSelectingLens: () =>
    set((s) => (s.status === "pulling" ? { status: "selecting_lens" } : {})),

  setWaking: (wakeupSeconds, lastRequest) =>
    set((s) => ({
      screen: "analysis",
      backendStatus: "waking",
      status: "waking",
      runRecovery: null,
      runId: null,
      wakeupSeconds,
      lastRequest,
      companyName: lastRequest.company_name,
      ticker: lastRequest.ticker ?? null,
      logoUrl: s.draftLogoUrl || null,
      mode: lastRequest.mode,
      optimizeFor: lastRequest.optimize_for || "balanced",
      scenarioText: lastRequest.scenario_text,
      userConstraint: lastRequest.user_constraint || "",
      errorMessage: null,
    })),

  startNewRunState: ({ runId, req, mode, optimizeFor = "balanced", companyName, ticker, logoUrl, scenarioText, userConstraint }) =>
    set((s) => ({
      screen: "analysis",
      activeTab: "overview",
      backendStatus: "connected",
      runId,
      lastRequest: req ?? {
        company_name: companyName,
        ticker,
        mode,
        scenario_text: scenarioText,
        user_constraint: userConstraint || null,
        population_size: 16,
        max_rounds: 2,
        use_skeptic: true,
        blind_personas: true,
        optimize_for: optimizeFor,
      },
      runCreatedAt: new Date().toISOString(),
      status: "running",
      runRecovery: null,
      wakeupSeconds: 0,
      mode,
      optimizeFor,
      companyName,
      ticker,
      logoUrl: logoUrl !== undefined ? logoUrl : s.draftLogoUrl || null,
      scenarioText,
      userConstraint,
      traceId: "",
      errorMessage: null,
      constraintWarning: "",
      companyProfile: null,
      financialBaseline: null,
      archetypes: [],
      personas: [],
      reactionsByStrategy: {},
      variants: [],
      winner: null,
      confirmation: null,
      compareData: null,
      budgetSummary: null,
      events: [],
      warnings: [],
    })),

  setTraceId: (traceId) => set((s) => ({ traceId: traceId || s.traceId })),

  setCompanyIntel: (companyProfile, financialBaseline) =>
    set({
      companyProfile,
      financialBaseline,
      ticker: companyProfile.ticker || financialBaseline.ticker,
    }),

  setPersonasReady: (archetypes, personas) => set({ archetypes, personas }),

  upsertVariant: (variant) =>
    set((s) => {
      const idx = s.variants.findIndex((v) => v.id === variant.id);
      if (idx === -1) return { variants: [...s.variants, variant] };
      const copy = [...s.variants];
      copy[idx] = variant;
      return { variants: copy };
    }),

  setRoundComplete: (variants) =>
    set((s) => {
      const map = new Map(s.variants.map((v) => [v.id, v]));
      for (const v of variants) map.set(v.id, v);
      return { variants: Array.from(map.values()).sort((a, b) => a.round_num - b.round_num) };
    }),

  setCompleted: ({ winner, allVariants, confirmation, constraintWarning, budget, traceId, compareData, personas, reactionsByStrategy, agentSteps }) =>
    set((s) => ({
      status: "completed",
      runRecovery: null,
      activeTab: "compare",
      winner,
      variants: allVariants,
      confirmation,
      constraintWarning: constraintWarning ?? s.constraintWarning,
      budgetSummary: budget,
      traceId: traceId || s.traceId,
      compareData: compareData !== undefined ? compareData : s.compareData,
      personas: personas ?? s.personas,
      reactionsByStrategy: reactionsByStrategy ?? {},
      events: Array.isArray(agentSteps) && agentSteps.length ? savedAgentEvents(agentSteps) : s.events,
    })),

  setCompareData: (compareData) => set({ compareData }),

  setFailed: (errorMessage) => set((state) => ({
    status: "failed",
    runRecovery: null,
    errorMessage,
    settingsModalOpen: state.settingsModalOpen || errorMessage === FREE_QUOTA_MESSAGE,
  })),

  pushEvent: (event) => set((s) => ({ events: [...s.events, event] })),

  pushWarning: (msg) =>
    set((s) => ({
      warnings: s.warnings.includes(msg) ? s.warnings : [...s.warnings, msg],
    })),

  setHistory: (history) => set({ history }),

  hydrateLoadedRun: (detail, compare) => {
    const run = detail.run as Record<string, unknown>;
    const strategies = (detail.strategies as StrategyVariant[]) || [];
    const winner = strategies.find((v) => v.is_winner) || strategies[strategies.length - 1] || null;

    set({
      screen: "analysis",
      activeTab: "compare",
      runId: String(run.id),
      runCreatedAt: run.created_at ? String(run.created_at) : null,
      status: (run.status as "completed" | "failed" | "running") || "completed",
      runRecovery: null,
      mode: (run.mode as SimulationMode) || "dual",
      optimizeFor: (run.optimize_for as OptimizeFor) || "balanced",
      companyName: String(run.company_name || ""),
      ticker: (run.ticker as string | null) || null,
      logoUrl: null,
      scenarioText: String(run.scenario_text || ""),
      userConstraint: String(run.user_constraint || ""),
      lastRequest: {
        company_name: String(run.company_name || ""),
        ticker: (run.ticker as string | null) || null,
        mode: (run.mode as SimulationMode) || "dual",
        scenario_text: String(run.scenario_text || ""),
        user_constraint: String(run.user_constraint || "") || null,
        population_size: 16,
        max_rounds: Math.max(1, strategies.length > 1 ? 2 : 1),
        use_skeptic: true,
        blind_personas: true,
        optimize_for: (run.optimize_for as OptimizeFor) || "balanced",
      },
      traceId: String(run.trace_id || ""),
      constraintWarning: String(run.constraint_warning || ""),
      errorMessage: (run.error_message as string | null) || null,
      settingsModalOpen: run.status === "failed" && run.error_message === FREE_QUOTA_MESSAGE,
      companyProfile: (run.company_profile as CompanyProfile | null) || null,
      financialBaseline: (run.financial_baseline as FinancialBaseline | null) || null,
      budgetSummary: (run.budget_summary as BudgetSummary | null) || null,
      confirmation: (run.confirmation as ConfirmationResult | null) || null,
      personas: (detail.personas as Persona[]) || [],
       reactionsByStrategy: groupSavedReactions(detail.reactions, winner?.id),
      variants: strategies,
      winner,
      compareData: compare,
       events: savedAgentEvents(detail.agent_steps),
      warnings: [],
    });
  },

  editAndRerun: () =>
    set((s) => ({
      screen: "home",
      status: "idle",
      errorMessage: null,
      draftCompanyName: s.lastRequest?.company_name || s.companyName || s.draftCompanyName,
      draftTicker: (s.lastRequest?.ticker ?? s.ticker ?? s.draftTicker) || "",
      draftLogoUrl: s.logoUrl || s.draftLogoUrl,
      draftMode: s.lastRequest?.mode || s.mode || s.draftMode,
      draftOptimizeFor: s.lastRequest?.optimize_for || s.optimizeFor || s.draftOptimizeFor,
      draftScenarioText: s.lastRequest?.scenario_text || s.scenarioText || s.draftScenarioText,
      draftUserConstraint: (s.lastRequest?.user_constraint ?? s.userConstraint) || s.draftUserConstraint,
      draftPastedContext: s.lastRequest?.pasted_context ?? s.draftPastedContext,
      draftPopulationSize: s.lastRequest?.population_size ?? s.draftPopulationSize,
      draftMaxRounds: s.lastRequest?.max_rounds ?? s.draftMaxRounds,
      draftUseSkeptic: s.lastRequest?.use_skeptic ?? s.draftUseSkeptic,
      draftBlindPersonas: s.lastRequest?.blind_personas ?? s.draftBlindPersonas,
    })),

  resetToSetup: () =>
    set({
      screen: "home",
      status: "idle",
      errorMessage: null,
    }),

  resetToLanding: () =>
    set({
      screen: "home",
      status: "idle",
      errorMessage: null,
    }),
}));
