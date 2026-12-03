import { create } from "zustand";
import type {
  ActivityEvent,
  BudgetSummary,
  CompareResponse,
  CompanyProfile,
  ConfirmationResult,
  FinancialBaseline,
  OptimizeFor,
  Persona,
  PersonaArchetype,
  PersonaReaction,
  RunSummary,
  SimulationMode,
  StrategyVariant,
} from "../types/api";

export type AppScreen = "landing" | "setup" | "dashboard";
export type DashboardTab = "intel" | "landscape" | "panels" | "metrics" | "analysis" | "compare";

interface MarketMirrorState {
  screen: AppScreen;
  activeTab: DashboardTab;
  engineMode: "sandbox" | "live";

  // Draft values handed from Screen 1 Landing -> Screen 2 Setup
  draftCompanyName: string;
  draftTicker: string;
  draftPresetId: string | null;

  // BYOK kept strictly in memory (never localStorage)
  geminiKey: string;
  groqKey: string;
  compatKey: string;

  // Active run state
  runId: string | null;
  isPrebaked: boolean;
  runCreatedAt: string | null;
  status: "idle" | "running" | "completed" | "failed";
  mode: SimulationMode;
  optimizeFor: OptimizeFor;
  companyName: string;
  ticker: string | null;
  scenarioText: string;
  userConstraint: string;
  traceId: string;
  errorMessage: string | null;
  constraintWarning: string;

  companyProfile: CompanyProfile | null;
  financialBaseline: FinancialBaseline | null;
  archetypes: PersonaArchetype[];
  personas: Persona[];
  reactions: PersonaReaction[];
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
  setEngineMode: (engineMode: "sandbox" | "live") => void;
  setDraftTarget: (companyName: string, ticker: string, presetId?: string | null) => void;
  setBYOKKeys: (geminiKey: string, groqKey: string, compatKey?: string) => void;
  startNewRunState: (params: {
    runId: string;
    mode: SimulationMode;
    optimizeFor?: OptimizeFor;
    companyName: string;
    ticker: string | null;
    scenarioText: string;
    userConstraint: string;
  }) => void;
  setTraceId: (traceId: string) => void;
  setCompanyIntel: (profile: CompanyProfile, baseline: FinancialBaseline) => void;
  setPersonasReady: (archetypes: PersonaArchetype[], personas: Persona[]) => void;
  appendReactions: (batch: PersonaReaction[]) => void;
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
  }) => void;
  setCompareData: (compare: CompareResponse) => void;
  setFailed: (message: string) => void;
  pushEvent: (event: ActivityEvent) => void;
  pushWarning: (msg: string) => void;
  setHistory: (runs: RunSummary[]) => void;
  hydrateLoadedRun: (detail: Record<string, unknown>, compare: CompareResponse | null) => void;
  resetToSetup: () => void;
  resetToLanding: () => void;
}

export const useMarketMirrorStore = create<MarketMirrorState>((set) => ({
  screen: "landing",
  activeTab: "intel",
  engineMode: "sandbox",

  draftCompanyName: "DevFlow Cloud",
  draftTicker: "DDOG",
  draftPresetId: "saas-pricing",

  geminiKey: "",
  groqKey: "",
  compatKey: "",

  runId: null,
  isPrebaked: false,
  runCreatedAt: null,
  status: "idle",
  mode: "dual",
  optimizeFor: "balanced",
  companyName: "",
  ticker: null,
  scenarioText: "",
  userConstraint: "",
  traceId: "",
  errorMessage: null,
  constraintWarning: "",

  companyProfile: null,
  financialBaseline: null,
  archetypes: [],
  personas: [],
  reactions: [],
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
  setEngineMode: (engineMode) => set({ engineMode }),
  setDraftTarget: (draftCompanyName, draftTicker, draftPresetId = null) =>
    set({ draftCompanyName, draftTicker, draftPresetId }),
  setBYOKKeys: (geminiKey, groqKey, compatKey = "") => set({ geminiKey, groqKey, compatKey }),

  startNewRunState: ({ runId, mode, optimizeFor = "balanced", companyName, ticker, scenarioText, userConstraint }) =>
    set({
      screen: "dashboard",
      activeTab: "intel",
      runId,
      isPrebaked: false,
      runCreatedAt: new Date().toISOString(),
      status: "running",
      mode,
      optimizeFor,
      companyName,
      ticker,
      scenarioText,
      userConstraint,
      traceId: "",
      errorMessage: null,
      constraintWarning: "",
      companyProfile: null,
      financialBaseline: null,
      archetypes: [],
      personas: [],
      reactions: [],
      variants: [],
      winner: null,
      confirmation: null,
      compareData: null,
      budgetSummary: null,
      events: [],
      warnings: [],
    }),

  setTraceId: (traceId) => set((s) => ({ traceId: traceId || s.traceId })),

  setCompanyIntel: (companyProfile, financialBaseline) =>
    set({
      companyProfile,
      financialBaseline,
      ticker: companyProfile.ticker || financialBaseline.ticker,
    }),

  setPersonasReady: (archetypes, personas) => set({ archetypes, personas }),

  appendReactions: (batch) =>
    set((s) => {
      const byKey = new Map(s.reactions.map((r) => [`${r.persona_id}:${r.panel_type}`, r]));
      for (const item of batch) {
        byKey.set(`${item.persona_id}:${item.panel_type}`, item);
      }
      return { reactions: Array.from(byKey.values()) };
    }),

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

  setCompleted: ({ winner, allVariants, confirmation, constraintWarning, budget, traceId, compareData }) =>
    set((s) => ({
      status: "completed",
      winner,
      variants: allVariants,
      confirmation,
      constraintWarning: constraintWarning ?? s.constraintWarning,
      budgetSummary: budget,
      traceId: traceId || s.traceId,
      compareData: compareData !== undefined ? compareData : s.compareData,
    })),

  setCompareData: (compareData) => set({ compareData }),

  setFailed: (errorMessage) => set({ status: "failed", errorMessage }),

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
    const steps = (detail.agent_steps as Array<Record<string, unknown>>) || [];
    const events: ActivityEvent[] = steps.map((st, idx) => ({
      id: String(st.id || idx),
      timestamp: String(st.created_at || new Date().toISOString()),
      type: st.tool_name ? "tool_result" : "agent_started",
      agent: String(st.agent_name || "Agent"),
      tool: st.tool_name ? String(st.tool_name) : undefined,
      round: Number(st.round_num || 0),
      title: st.tool_name
        ? `${String(st.agent_name)} -> ${String(st.tool_name)}`
        : `${String(st.agent_name)} (Round ${Number(st.round_num || 0)})`,
      detail: String(st.output_summary || st.input_summary || ""),
    }));

    set({
      screen: "dashboard",
      activeTab: "compare",
      runId: String(run.id),
      isPrebaked: Boolean(run.is_prebaked),
      runCreatedAt: run.created_at ? String(run.created_at) : null,
      status: (run.status as "completed" | "failed" | "running") || "completed",
      mode: (run.mode as SimulationMode) || "dual",
      optimizeFor: (run.optimize_for as OptimizeFor) || "balanced",
      companyName: String(run.company_name || ""),
      ticker: (run.ticker as string | null) || null,
      scenarioText: String(run.scenario_text || ""),
      traceId: String(run.trace_id || ""),
      constraintWarning: String(run.constraint_warning || ""),
      errorMessage: (run.error_message as string | null) || null,
      companyProfile: (run.company_profile as CompanyProfile | null) || null,
      financialBaseline: (run.financial_baseline as FinancialBaseline | null) || null,
      budgetSummary: (run.budget_summary as BudgetSummary | null) || null,
      confirmation: (run.confirmation as ConfirmationResult | null) || null,
      personas: (detail.personas as Persona[]) || [],
      reactions: (detail.reactions as PersonaReaction[]) || [],
      variants: strategies,
      winner,
      compareData: compare,
      events,
      warnings: [],
    });
  },

  resetToSetup: () =>
    set({
      screen: "setup",
      status: "idle",
      errorMessage: null,
    }),

  resetToLanding: () =>
    set({
      screen: "landing",
      status: "idle",
      errorMessage: null,
    }),
}));
