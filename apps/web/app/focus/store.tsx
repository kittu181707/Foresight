"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as api from "./api";
import { FocusApiError } from "./api";
import { errorMessage, stripQuotes, truncate, validateActualsInput } from "./format";
import type {
  Actuals,
  ActualsInput,
  BaselineContext,
  CompanyProfile,
  DemographicMap,
  DiagnosticReport,
  MarketMetrics,
  Persona,
  PersonaArchetype,
  RunDetail,
  RunPayload,
  RunSummary,
  SimulatedReaction,
  StrategicPlan,
} from "./types";

export const PERSONA_COUNTS = [10, 50, 100] as const;
export const DRAFT_KEY = "foresight.focus.draft.v1";

export type FocusScreen = 1 | 2 | 3;
export type PipelineStep = 1 | 2 | 3 | 4;

export interface FocusData {
  companyProfile: CompanyProfile | null;
  demographicMap: DemographicMap | null;
  archetypes: PersonaArchetype[];
  personas: Persona[];
  reactions: SimulatedReaction[];
  metrics: MarketMetrics | null;
  voices: Record<string, string | string[]> | null;
  diagnosticReport: DiagnosticReport | null;
  baseline: BaselineContext | null;
  strategicPlan: StrategicPlan | null;
  warnings: string[];
  failedPersonas: number;
}

export function emptyData(): FocusData {
  return {
    companyProfile: null,
    demographicMap: null,
    archetypes: [],
    personas: [],
    reactions: [],
    metrics: null,
    voices: null,
    diagnosticReport: null,
    baseline: null,
    strategicPlan: null,
    warnings: [],
    failedPersonas: 0,
  };
}

function profileOnly(data: FocusData): FocusData {
  return {
    ...emptyData(),
    companyProfile: data.companyProfile,
    demographicMap: data.demographicMap,
  };
}

export interface ParentRef {
  id: string | null;
  label: string;
}

export interface PipelineError {
  step: PipelineStep;
  phase: string;
  message: string;
}

export interface SaveState {
  status: "idle" | "saving" | "saved" | "error";
  error?: string;
}

interface Draft {
  companyName: string;
  scenario: string;
  personaCount: number;
  customArchetypes: PersonaArchetype[] | null;
  lastRunId: string | null;
}

interface PivotSnapshot {
  screen: FocusScreen;
  scenario: string;
  data: FocusData;
  runId: string | null;
  created: string | null;
  updated: string | null;
  actuals: Actuals | null;
  saveState: SaveState;
  runParent: ParentRef | null;
  parentDraft: ParentRef | null;
  lastRunId: string | null;
  pipelineError: PipelineError | null;
  saveNotice: string | null;
}

interface FocusContextValue {
  ready: boolean;
  screen: FocusScreen;
  companyName: string;
  scenario: string;
  personaCount: number;
  customArchetypes: PersonaArchetype[] | null;
  data: FocusData;
  hasProfile: boolean;

  intelLoading: boolean;
  intelError: string | null;
  buildProfile: () => Promise<void>;
  setCompanyName: (value: string) => void;
  setScenario: (value: string) => void;
  setPersonaCount: (value: number) => void;
  setCustomArchetypes: (value: PersonaArchetype[] | null) => void;

  loading: boolean;
  phase: string;
  pipelineError: PipelineError | null;
  runPipeline: (resume?: boolean) => Promise<void>;

  saveState: SaveState;
  saveCurrentRun: () => Promise<void>;
  saveNotice: string | null;
  runId: string | null;
  created: string | null;
  updated: string | null;
  runParent: ParentRef | null;
  parentDraft: ParentRef | null;
  actuals: Actuals | null;
  actualsBusy: boolean;
  actualsError: string | null;
  saveActuals: (input: ActualsInput) => Promise<boolean>;
  saveActualsFor: (id: string, input: ActualsInput) => Promise<RunDetail>;

  runs: RunSummary[];
  runsLoading: boolean;
  runsError: string | null;
  runsVersion: number;
  viewNonce: number;
  refreshRuns: () => Promise<void>;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  loadingRunId: string | null;
  historyError: string | null;
  openRun: (id: string) => Promise<void>;
  deletingId: string | null;
  deleteRunById: (id: string) => Promise<void>;

  compareIds: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;

  resetAll: () => void;
  beginPivot: () => void;
  cancelPivot: () => void;
}

const FocusContext = createContext<FocusContextValue | null>(null);

export function useFocus(): FocusContextValue {
  const value = useContext(FocusContext);
  if (!value) throw new Error("useFocus must be used inside FocusProvider");
  return value;
}

function readDraft(): Draft | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft> | null;
    if (!parsed || typeof parsed !== "object") return null;
    const count = PERSONA_COUNTS.includes(parsed.personaCount as (typeof PERSONA_COUNTS)[number])
      ? (parsed.personaCount as number)
      : 50;
    const archetypes = Array.isArray(parsed.customArchetypes)
      ? parsed.customArchetypes.filter(
          (item): item is PersonaArchetype =>
            Boolean(item) && typeof item === "object" && "archetype_name" in item,
        )
      : null;
    return {
      companyName: typeof parsed.companyName === "string" ? parsed.companyName : "",
      scenario: typeof parsed.scenario === "string" ? parsed.scenario : "",
      personaCount: count,
      customArchetypes: archetypes && archetypes.length ? archetypes : null,
      lastRunId: typeof parsed.lastRunId === "string" ? parsed.lastRunId : null,
    };
  } catch {
    return null;
  }
}

function phaseStep(phase: string): PipelineStep {
  const match = phase.match(/Phase\s+(\d)\/4/);
  const value = match ? Number(match[1]) : 1;
  if (value <= 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  return 4;
}

function metricsFromRun(detail: RunDetail): MarketMetrics | null {
  const raw = detail.metrics as Partial<MarketMetrics> | null | undefined;
  if (raw && typeof raw === "object" && raw.global_metrics && raw.segment_metrics) {
    return raw as MarketMetrics;
  }
  return null;
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [screen, setScreenState] = useState<FocusScreen>(1);
  const [companyName, setCompanyNameState] = useState("");
  const [scenario, setScenarioState] = useState("");
  const [personaCount, setPersonaCountState] = useState(50);
  const [customArchetypes, setCustomArchetypesState] = useState<PersonaArchetype[] | null>(null);

  const [data, setDataState] = useState<FocusData>(emptyData);
  const dataRef = useRef<FocusData>(data);
  const inputsRef = useRef({
    companyName: "",
    scenario: "",
    personaCount: 50,
    customArchetypes: null as PersonaArchetype[] | null,
  });
  const parentDraftRef = useRef<ParentRef | null>(null);
  const loadingRef = useRef(false);
  const phaseRef = useRef("");
  const mountedRef = useRef(true);
  const pivotSnapshotRef = useRef<PivotSnapshot | null>(null);

  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [loading, setLoadingState] = useState(false);
  const [phase, setPhaseState] = useState("");
  const [pipelineError, setPipelineError] = useState<PipelineError | null>(null);

  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [updated, setUpdated] = useState<string | null>(null);
  const [runParent, setRunParent] = useState<ParentRef | null>(null);
  const [parentDraft, setParentDraftState] = useState<ParentRef | null>(null);
  const [lastRunId, setLastRunId] = useState<string | null>(null);

  const [actuals, setActuals] = useState<Actuals | null>(null);
  const [actualsBusy, setActualsBusy] = useState(false);
  const [actualsError, setActualsError] = useState<string | null>(null);

  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [runsVersion, setRunsVersion] = useState(0);
  const [viewNonce, setViewNonce] = useState(0);
  const [historyOpen, setHistoryOpenState] = useState(false);
  const [loadingRunId, setLoadingRunId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  function updateData(patch: Partial<FocusData>) {
    const next = { ...dataRef.current, ...patch };
    dataRef.current = next;
    setDataState(next);
  }

  function replaceData(next: FocusData) {
    dataRef.current = next;
    setDataState(next);
  }

  function setParentDraft(next: ParentRef | null) {
    parentDraftRef.current = next;
    setParentDraftState(next);
  }

  function setInput(patch: Partial<typeof inputsRef.current>) {
    Object.assign(inputsRef.current, patch);
  }

  function updatePhase(text: string) {
    phaseRef.current = text;
    if (mountedRef.current) setPhaseState(text);
  }

  function resetWorkingData() {
    if (loadingRef.current) return;
    const current = dataRef.current;
    const hasProgress =
      current.personas.length > 0 ||
      current.reactions.length > 0 ||
      current.archetypes.length > 0 ||
      current.metrics !== null ||
      current.diagnosticReport !== null ||
      current.baseline !== null ||
      current.strategicPlan !== null;
    if (hasProgress) replaceData(profileOnly(current));
    setPipelineError(null);
    setRunId(null);
    setCreated(null);
    setUpdated(null);
    setRunParent(null);
    setActuals(null);
    setActualsError(null);
    setSaveState({ status: "idle" });
    setSaveNotice(null);
  }

  // ------------------------------------------------------------------
  // Inputs
  // ------------------------------------------------------------------

  function setCompanyName(value: string) {
    setInput({ companyName: value });
    setCompanyNameState(value);
    setIntelError(null);
  }

  function setScenario(value: string) {
    setInput({ scenario: value });
    setScenarioState(value);
    if (screen === 2) resetWorkingData();
  }

  function setPersonaCount(value: number) {
    setInput({ personaCount: value });
    setPersonaCountState(value);
    if (screen === 2) resetWorkingData();
  }

  function setCustomArchetypes(value: PersonaArchetype[] | null) {
    setInput({ customArchetypes: value });
    setCustomArchetypesState(value);
    if (screen === 2) resetWorkingData();
  }

  // ------------------------------------------------------------------
  // Saved runs
  // ------------------------------------------------------------------

  async function refreshRuns() {
    setRunsLoading(true);
    setRunsError(null);
    try {
      const list = await api.listRuns();
      if (mountedRef.current) setRuns(Array.isArray(list) ? list : []);
    } catch (error) {
      if (mountedRef.current) setRunsError(errorMessage(error));
    } finally {
      if (mountedRef.current) setRunsLoading(false);
    }
  }

  function applyRun(detail: RunDetail) {
    const nextData: FocusData = {
      companyProfile: detail.company_profile ?? null,
      demographicMap: detail.demographic_map ?? null,
      archetypes: Array.isArray(detail.archetypes) ? detail.archetypes : [],
      personas: Array.isArray(detail.personas) ? detail.personas : [],
      reactions: Array.isArray(detail.reactions) ? detail.reactions : [],
      metrics: metricsFromRun(detail),
      voices: detail.voices ?? null,
      diagnosticReport: detail.diagnostic_report ?? null,
      baseline: detail.baseline ?? null,
      strategicPlan: detail.strategic_plan ?? null,
      warnings: [],
      failedPersonas: 0,
    };
    replaceData(nextData);

    const name = detail.company_name || nextData.companyProfile?.company_name || "";
    setInput({ companyName: name });
    setCompanyNameState(name);
    const runScenario = detail.scenario || "";
    setInput({ scenario: runScenario });
    setScenarioState(runScenario);
    const count = detail.persona_count || nextData.personas.length || 50;
    setInput({ personaCount: count, customArchetypes: null });
    setPersonaCountState(count);
    setCustomArchetypesState(null);

    setRunId(detail.id);
    setCreated(detail.created ?? null);
    setUpdated(detail.updated ?? null);
    setActuals(detail.actuals ?? null);
    setActualsError(null);
    const label = detail.parent_label ?? null;
    setRunParent(
      detail.parent_id || label
        ? { id: detail.parent_id ?? null, label: label || "Parent simulation" }
        : null,
    );
    setParentDraft(null);
    pivotSnapshotRef.current = null;
    setPipelineError(null);
    setSaveState({ status: "saved" });
    setSaveNotice(null);
    loadingRef.current = false;
    setLoadingState(false);
    phaseRef.current = "";
    setPhaseState("");
    setScreenState(3);
    setViewNonce((n) => n + 1);
    setLastRunId(detail.id);
  }

  async function openRun(id: string) {
    if (loadingRef.current) return;
    setLoadingRunId(id);
    setHistoryError(null);
    try {
      const detail = await api.getRun(id);
      applyRun(detail);
      setHistoryOpenState(false);
    } catch (error) {
      setHistoryError(errorMessage(error));
    } finally {
      if (mountedRef.current) setLoadingRunId(null);
    }
  }

  function tryRestoreRun(id: string) {
    api
      .getRun(id)
      .then((detail) => {
        if (mountedRef.current) applyRun(detail);
      })
      .catch(() => {
        if (mountedRef.current) setLastRunId(null);
      });
  }

  function setHistoryOpen(open: boolean) {
    setHistoryOpenState(open);
    setHistoryError(null);
    if (open) void refreshRuns();
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  }

  function clearCompare() {
    setCompareIds([]);
  }

  async function deleteRunById(id: string) {
    if (deletingId) return;
    setDeletingId(id);
    setRunsError(null);
    try {
      await api.deleteRun(id);
      if (!mountedRef.current) return;
      setRuns((prev) => prev.filter((item) => item.id !== id));
      setCompareIds((prev) => prev.filter((item) => item !== id));
      setRunsVersion((value) => value + 1);
      if (id === runId) {
        setRunId(null);
        setCreated(null);
        setUpdated(null);
        setActuals(null);
        setActualsError(null);
        setSaveState({ status: "idle" });
        setSaveNotice("This run was removed from your workspace. Use Save run to keep it again.");
      }
      setLastRunId((prev) => (prev === id ? null : prev));
      void refreshRuns();
    } catch (error) {
      if (mountedRef.current) setRunsError(errorMessage(error));
    } finally {
      if (mountedRef.current) setDeletingId(null);
    }
  }

  async function saveActualsFor(id: string, input: ActualsInput): Promise<RunDetail> {
    const problem = validateActualsInput(input);
    if (problem) throw new FocusApiError(problem, 422);
    const detail = await api.putActuals(id, input);
    if (!mountedRef.current) return detail;
    const nextActuals = detail.actuals ?? null;
    if (id === runId) {
      setActuals(nextActuals);
      setUpdated(detail.updated ?? null);
      setActualsError(null);
    }
    const hasActuals = Boolean(
      nextActuals &&
        ((nextActuals.observed_churn !== null && nextActuals.observed_churn !== undefined) ||
          (nextActuals.observed_nps !== null && nextActuals.observed_nps !== undefined) ||
          String(nextActuals.notes ?? "").trim().length > 0),
    );
    setRuns((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, actuals: nextActuals, has_actuals: hasActuals, updated: detail.updated ?? item.updated }
          : item,
      ),
    );
    setRunsVersion((value) => value + 1);
    void refreshRuns();
    return detail;
  }

  async function saveActuals(input: ActualsInput): Promise<boolean> {
    if (!runId) {
      setActualsError("Save this simulation to your workspace before recording outcomes.");
      return false;
    }
    setActualsBusy(true);
    setActualsError(null);
    try {
      await saveActualsFor(runId, input);
      return true;
    } catch (error) {
      if (mountedRef.current) setActualsError(errorMessage(error));
      return false;
    } finally {
      if (mountedRef.current) setActualsBusy(false);
    }
  }

  // ------------------------------------------------------------------
  // Pipeline
  // ------------------------------------------------------------------

  async function buildProfile() {
    const name = inputsRef.current.companyName.trim();
    if (!name || intelLoading) return;
    setIntelLoading(true);
    setIntelError(null);
    try {
      const res = await api.fetchCompanyIntel(name);
      if (!mountedRef.current) return;
      const next = emptyData();
      next.companyProfile = res.company_profile;
      next.demographicMap = res.demographic_map;
      replaceData(next);
      setRunId(null);
      setCreated(null);
      setUpdated(null);
      setActuals(null);
      setActualsError(null);
      setRunParent(null);
      setParentDraft(null);
      setLastRunId(null);
      setPipelineError(null);
      setSaveState({ status: "idle" });
      setSaveNotice(null);
      pivotSnapshotRef.current = null;
      setScreenState(2);
    } catch (error) {
      if (mountedRef.current) setIntelError(errorMessage(error));
    } finally {
      if (mountedRef.current) setIntelLoading(false);
    }
  }

  async function buildPayload(scenarioText: string): Promise<RunPayload> {
    const current = dataRef.current;
    const profile = current.companyProfile;
    if (!profile || !current.demographicMap) {
      throw new FocusApiError("The company profile is missing. Build the profile again.", 422);
    }
    const parent = parentDraftRef.current;
    return {
      company_name: (profile.company_name || inputsRef.current.companyName.trim() || "Company").slice(0, 160),
      scenario: scenarioText,
      persona_count: Math.max(1, Math.min(100, inputsRef.current.personaCount || current.personas.length || 50)),
      company_profile: profile,
      demographic_map: current.demographicMap,
      archetypes: current.archetypes,
      personas: current.personas,
      reactions: current.reactions,
      metrics: current.metrics ?? {},
      voices: current.voices ?? {},
      diagnostic_report: current.diagnosticReport,
      baseline: current.baseline,
      strategic_plan: current.strategicPlan,
      parent_id: parent?.id ?? null,
      parent_label: parent?.label ?? null,
      actuals: null,
      tags: [],
    };
  }

  function finishSave(detail: RunDetail) {
    setRunId(detail.id);
    setCreated(detail.created ?? null);
    setUpdated(detail.updated ?? null);
    setActuals(detail.actuals ?? null);
    setActualsError(null);
    const label = detail.parent_label ?? null;
    setRunParent(
      detail.parent_id || label
        ? { id: detail.parent_id ?? null, label: label || "Parent simulation" }
        : null,
    );
    setParentDraft(null);
    setSaveState({ status: "saved" });
    setSaveNotice(null);
    setLastRunId(detail.id);
    setRunsVersion((value) => value + 1);
    void refreshRuns();
  }

  async function persistCompletedRun(scenarioText: string) {
    if (!mountedRef.current) return;
    setSaveState({ status: "saving" });
    try {
      const payload = await buildPayload(scenarioText);
      let detail: RunDetail;
      try {
        detail = await api.saveRun(payload);
      } catch (error) {
        // A deleted or unsaved parent should not block saving the child run.
        if (
          payload.parent_id &&
          error instanceof FocusApiError &&
          error.status === 422 &&
          /parent/i.test(error.message)
        ) {
          detail = await api.saveRun({ ...payload, parent_id: null });
        } else {
          throw error;
        }
      }
      if (mountedRef.current) finishSave(detail);
    } catch (error) {
      if (mountedRef.current) {
        setSaveState({ status: "error", error: errorMessage(error) });
      }
    }
  }

  async function saveCurrentRun() {
    if (loadingRef.current || saveState.status === "saving") return;
    const current = dataRef.current;
    if (!current.companyProfile || !current.strategicPlan) return;
    const scenarioText = inputsRef.current.scenario.trim();
    if (!scenarioText) return;
    await persistCompletedRun(scenarioText);
  }

  async function runPipeline(resume = false) {
    if (loadingRef.current) return;
    const current = dataRef.current;
    const profile = current.companyProfile;
    const demographics = current.demographicMap;
    const scenarioText = inputsRef.current.scenario.trim();

    if (!profile || !demographics) {
      setPipelineError({
        step: 1,
        phase: "Setup",
        message: "Company profile data is missing. Build the company profile again.",
      });
      setScreenState(1);
      return;
    }
    if (!scenarioText) return;

    const custom = inputsRef.current.customArchetypes;
    if (custom && custom.length > 0 && !custom.some((item) => item.archetype_name.trim())) {
      setPipelineError({
        step: 1,
        phase: "Phase 1/4: Preparing custom archetypes",
        message:
          "Custom archetypes need at least one named segment. Name a segment or switch back to auto-generated archetypes.",
      });
      return;
    }

    if (!resume) {
      replaceData(profileOnly(current));
      setSaveState({ status: "idle" });
      setSaveNotice(null);
      setRunId(null);
      setCreated(null);
      setUpdated(null);
      setActuals(null);
      setActualsError(null);
      setRunParent(null);
      pivotSnapshotRef.current = null;
    }
    setPipelineError(null);
    loadingRef.current = true;
    setLoadingState(true);

    try {
      // Phase 1: focus group
      if (!resume || dataRef.current.personas.length === 0 || dataRef.current.archetypes.length === 0) {
        updatePhase("Phase 1/4: Generating target focus group...");
        const res = await api.generatePersonas({
          scenario: scenarioText,
          company_profile: profile,
          demographic_map: demographics,
          persona_count: inputsRef.current.personaCount,
          ...(custom && custom.length > 0 ? { custom_archetypes: custom } : {}),
        });
        updateData({
          archetypes: res.archetypes?.archetypes ?? [],
          personas: res.personas ?? [],
        });
        if (!res.personas || res.personas.length === 0) {
          throw new FocusApiError("The focus group generator returned no personas. Please retry.", 502);
        }
      }

      // Phase 2: individual reactions
      if (!resume || dataRef.current.reactions.length === 0) {
        updatePhase(`Phase 2/4: Simulating ${dataRef.current.personas.length} individual reactions...`);
        const res = await api.runSimulation({
          company_profile: profile,
          scenario: scenarioText,
          personas: dataRef.current.personas,
        });
        updateData({
          reactions: res.reactions ?? [],
          warnings: res.warnings ?? [],
          failedPersonas: res.failed_personas ?? 0,
        });
        if (!res.reactions || res.reactions.length === 0) {
          throw new FocusApiError(
            "The simulation returned no reactions. Check your AI provider connection and retry.",
            502,
          );
        }
      }

      // Phase 3: analysis + baseline (independent, partial success is kept for retries)
      const needsAnalyze = !dataRef.current.metrics || !dataRef.current.diagnosticReport;
      const needsBaseline = !dataRef.current.baseline;
      if (needsAnalyze || needsBaseline) {
        updatePhase("Phase 3/4: Crunching metrics and fetching market baseline...");
        const jobs: Promise<void>[] = [];
        if (needsAnalyze) {
          jobs.push(
            api
              .analyzeReactions({ scenario: scenarioText, reactions: dataRef.current.reactions })
              .then((res) => {
                updateData({
                  metrics: res.metrics,
                  voices: res.voices,
                  diagnosticReport: res.diagnostic_report,
                });
              }),
          );
        }
        if (needsBaseline) {
          jobs.push(
            api.fetchBaseline(profile.company_name).then((res) => {
              updateData({ baseline: res.baseline });
            }),
          );
        }
        const settled = await Promise.allSettled(jobs);
        const rejected = settled.find(
          (item): item is PromiseRejectedResult => item.status === "rejected",
        );
        if (rejected) throw rejected.reason;
      }

      // Phase 4: advisor
      if (!dataRef.current.strategicPlan) {
        updatePhase("Phase 4/4: Generating executive-grade strategic plan...");
        const baseline = dataRef.current.baseline;
        const report = dataRef.current.diagnosticReport;
        if (!baseline || !report) {
          throw new FocusApiError("Market analysis data is incomplete. Retry Phase 3.", 502);
        }
        const res = await api.getStrategicAdvice({
          scenario: scenarioText,
          baseline,
          diagnostic_report: report,
        });
        updateData({ strategicPlan: res.strategic_plan });
      }

      if (!mountedRef.current) return;
      loadingRef.current = false;
      setLoadingState(false);
      phaseRef.current = "";
      setPhaseState("");
      setScreenState(3);
      setViewNonce((n) => n + 1);
      void persistCompletedRun(scenarioText);
    } catch (error) {
      if (!mountedRef.current) return;
      loadingRef.current = false;
      setLoadingState(false);
      const failedPhase = phaseRef.current || "Phase 1/4";
      setPipelineError({
        step: phaseStep(failedPhase),
        phase: failedPhase,
        message: errorMessage(error),
      });
      setScreenState(2);
    }
  }

  // ------------------------------------------------------------------
  // Pivot
  // ------------------------------------------------------------------

  function beginPivot() {
    if (loadingRef.current) return;
    const current = dataRef.current;
    const plan = current.strategicPlan;
    if (!plan) return;
    const revised = stripQuotes(plan.revised_scenario).trim();
    if (!revised || revised === "None") return;

    pivotSnapshotRef.current = {
      screen,
      scenario: inputsRef.current.scenario,
      data: current,
      runId,
      created,
      updated,
      actuals,
      saveState,
      runParent,
      parentDraft,
      lastRunId,
      pipelineError,
      saveNotice,
    };

    const label = `${current.companyProfile?.company_name || inputsRef.current.companyName || "Simulation"} — ${truncate(inputsRef.current.scenario, 90)}`;
    setParentDraft({ id: runId, label });
    setInput({ scenario: revised });
    setScenarioState(revised);
    replaceData(profileOnly(current));
    setPipelineError(null);
    setRunId(null);
    setCreated(null);
    setUpdated(null);
    setRunParent(null);
    setActuals(null);
    setActualsError(null);
    setSaveState({ status: "idle" });
    setSaveNotice(null);
    setScreenState(2);
  }

  function cancelPivot() {
    const snapshot = pivotSnapshotRef.current;
    if (!snapshot || loadingRef.current) return;
    pivotSnapshotRef.current = null;
    setInput({ scenario: snapshot.scenario });
    setScenarioState(snapshot.scenario);
    replaceData(snapshot.data);
    setRunId(snapshot.runId);
    setCreated(snapshot.created);
    setUpdated(snapshot.updated);
    setActuals(snapshot.actuals);
    setRunParent(snapshot.runParent);
    setParentDraft(snapshot.parentDraft);
    setLastRunId(snapshot.lastRunId);
    setSaveState(snapshot.saveState);
    setSaveNotice(snapshot.saveNotice);
    setPipelineError(snapshot.pipelineError);
    setHistoryOpenState(false);
    setScreenState(snapshot.screen);
  }

  function resetAll() {
    if (loadingRef.current) return;
    setScreenState(1);
    setInput({ companyName: "", scenario: "", personaCount: 50, customArchetypes: null });
    setCompanyNameState("");
    setScenarioState("");
    setPersonaCountState(50);
    setCustomArchetypesState(null);
    replaceData(emptyData());
    setIntelError(null);
    setPipelineError(null);
    loadingRef.current = false;
    setLoadingState(false);
    phaseRef.current = "";
    setPhaseState("");
    setSaveState({ status: "idle" });
    setSaveNotice(null);
    setRunId(null);
    setCreated(null);
    setUpdated(null);
    setRunParent(null);
    setParentDraft(null);
    setLastRunId(null);
    setActuals(null);
    setActualsError(null);
    setHistoryOpenState(false);
    setHistoryError(null);
    pivotSnapshotRef.current = null;
  }

  // ------------------------------------------------------------------
  // Lifecycle: hydrate draft, resume last saved run, load history
  // ------------------------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;
    const draft = readDraft();
    if (draft) {
      setInput({
        companyName: draft.companyName,
        scenario: draft.scenario,
        personaCount: draft.personaCount,
        customArchetypes: draft.customArchetypes,
      });
      setCompanyNameState(draft.companyName);
      setScenarioState(draft.scenario);
      setPersonaCountState(draft.personaCount);
      setCustomArchetypesState(draft.customArchetypes);
    }
    setReady(true);
    if (draft?.lastRunId) tryRestoreRun(draft.lastRunId);
    void refreshRuns();
    return () => {
      mountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      const draft: Draft = {
        companyName,
        scenario,
        personaCount,
        customArchetypes,
        lastRunId,
      };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Storage can be unavailable (private mode/quota); drafts are best-effort.
    }
  }, [ready, companyName, scenario, personaCount, customArchetypes, lastRunId]);

  const value: FocusContextValue = {
    ready,
    screen,
    companyName,
    scenario,
    personaCount,
    customArchetypes,
    data,
    hasProfile: Boolean(data.companyProfile && data.demographicMap),
    intelLoading,
    intelError,
    buildProfile,
    setCompanyName,
    setScenario,
    setPersonaCount,
    setCustomArchetypes,
    loading,
    phase,
    pipelineError,
    runPipeline,
    saveState,
    saveCurrentRun,
    saveNotice,
    runId,
    created,
    updated,
    runParent,
    parentDraft,
    actuals,
    actualsBusy,
    actualsError,
    saveActuals,
    saveActualsFor,
    runs,
    runsLoading,
    runsError,
    runsVersion,
    viewNonce,
    refreshRuns,
    historyOpen,
    setHistoryOpen,
    loadingRunId,
    historyError,
    openRun,
    deletingId,
    deleteRunById,
    compareIds,
    toggleCompare,
    clearCompare,
    resetAll,
    beginPivot,
    cancelPivot,
  };

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}
