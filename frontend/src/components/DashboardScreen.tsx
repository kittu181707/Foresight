import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Compass,
  Download,
  GitCompare,
  Layers,
  ListTree,
  PencilLine,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { downloadRunExport, fetchDecisionResearch } from "../api/client";
import { cancelActiveRunConnection, runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import type { DecisionResearchPreview, OptimizeFor, SimulationMode } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { ResearchPreview } from "./ResearchPreview";
import { VerdictPanel } from "./VerdictPanel";
import { PilotPlan } from "./PilotPlan";
import { TabAgentTrace } from "./tabs/TabAgentTrace";
import { TabCompare } from "./tabs/TabCompare";
import { TabDeepAnalysis } from "./tabs/TabDeepAnalysis";
import { TabEvidenceTrail } from "./tabs/TabEvidenceTrail";
import { TabIntel } from "./tabs/TabIntel";
import { TabLandscape } from "./tabs/TabLandscape";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

const TABS: { id: DashboardTab; label: string; icon: typeof Building2 }[] = [
  { id: "overview", label: "Decision Brief", icon: Layers },
  { id: "compare", label: "Strategy Comparison", icon: GitCompare },
  { id: "evidence", label: "Evidence Trail", icon: ListTree },
  { id: "analysis", label: "Segment Brief", icon: Sparkles },
  { id: "trace", label: "Agent Trace", icon: Activity },
  { id: "intel", label: "Market Intel", icon: Building2 },
  { id: "landscape", label: "Segments", icon: Compass },
  { id: "panels", label: "Reactions", icon: Users },
  { id: "metrics", label: "Metrics", icon: BarChart3 },
];

const LENS_OPTIONS: {
  id: SimulationMode;
  title: string;
  badge?: string;
  description: string;
  icon: typeof Layers;
}[] = [
  {
    id: "dual",
    title: "Investors vs. Consumers",
    badge: "Recommended",
    description: "Evaluate customer retention and willingness to pay alongside public-market margin expectations.",
    icon: Layers,
  },
  {
    id: "customer",
    title: "Consumer Demand",
    description: "Focus on buyer adoption triggers, price elasticity, and retention risk across customer segments.",
    icon: Users,
  },
  {
    id: "investor",
    title: "Investor Sentiment",
    description: "Focus on institutional expectations, gross margin expansion, and valuation multiple durability.",
    icon: TrendingUp,
  },
];

const MODE_LABEL: Record<SimulationMode, string> = {
  dual: "Investors vs. Consumers",
  customer: "Consumer Demand",
  investor: "Investor Sentiment",
};

export function DashboardScreen() {
  const runId = useMarketMirrorStore((s) => s.runId);
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const logoUrl = useMarketMirrorStore((s) => s.logoUrl);
  const mode = useMarketMirrorStore((s) => s.mode);
  const status = useMarketMirrorStore((s) => s.status);
  const wakeupSeconds = useMarketMirrorStore((s) => s.wakeupSeconds);
  const lastRequest = useMarketMirrorStore((s) => s.lastRequest);
  const winner = useMarketMirrorStore((s) => s.winner);
  const variants = useMarketMirrorStore((s) => s.variants);
  const personas = useMarketMirrorStore((s) => s.personas);
  const reactions = useMarketMirrorStore((s) => s.reactions);
  const scenarioText = useMarketMirrorStore((s) => s.scenarioText);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const activeTab = useMarketMirrorStore((s) => s.activeTab);
  const errorMessage = useMarketMirrorStore((s) => s.errorMessage);
  const apiBaseUrl = useMarketMirrorStore((s) => s.apiBaseUrl);
  const draftOptimizeFor = useMarketMirrorStore((s) => s.draftOptimizeFor);
  const draftPopulationSize = useMarketMirrorStore((s) => s.draftPopulationSize);
  const draftMaxRounds = useMarketMirrorStore((s) => s.draftMaxRounds);
  const draftUseSkeptic = useMarketMirrorStore((s) => s.draftUseSkeptic);
  const draftBlindPersonas = useMarketMirrorStore((s) => s.draftBlindPersonas);
  const draftUserConstraint = useMarketMirrorStore((s) => s.draftUserConstraint);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);
  const setSelectingLens = useMarketMirrorStore((s) => s.setSelectingLens);
  const beginDataPull = useMarketMirrorStore((s) => s.beginDataPull);
  const setBackendStatus = useMarketMirrorStore((s) => s.setBackendStatus);
  const editAndRerun = useMarketMirrorStore((s) => s.editAndRerun);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [researchPreview, setResearchPreview] = useState<DecisionResearchPreview | null>(null);
  const [researchError, setResearchError] = useState("");
  const [researchElapsed, setResearchElapsed] = useState(0);
  const [selectedObjective, setSelectedObjective] = useState<OptimizeFor>(draftOptimizeFor || "balanced");

  useEffect(() => {
    if (status !== "pulling") return;
    let active = true;
    const controller = new AbortController();
    const started = Date.now();
    setResearchPreview(null);
    setResearchError("");
    setResearchElapsed(0);
    const clock = window.setInterval(() => setResearchElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    const timeout = window.setTimeout(() => controller.abort(), 75_000);
    Promise.resolve()
      .then(() => active ? fetchDecisionResearch({ company_name: companyName, ticker, scenario_text: scenarioText }, controller.signal) : null)
      .then((preview) => {
        if (!active || !preview) return;
        setResearchPreview(preview);
        setBackendStatus("connected");
      })
      .catch(() => {
        if (!active) return;
        setResearchError(controller.signal.aborted
          ? "Research timed out. Retry to fetch the sources, or continue without a preview."
          : "Research could not be loaded. Retry to fetch the sources, or continue without a preview.");
      })
      .finally(() => {
        if (active) setSelectingLens();
      });
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(clock);
      window.clearTimeout(timeout);
    };
  }, [status, apiBaseUrl, companyName, ticker, scenarioText, setBackendStatus, setSelectingLens]);

  const displayWinner =
    winner || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;

  const handleSelectLens = async (chosenMode: SimulationMode) => {
    setDraftForm({ draftMode: chosenMode, draftOptimizeFor: selectedObjective });
    await runLiveSimulation(
      {
        company_name: companyName,
        ticker,
        mode: chosenMode,
        scenario_text: scenarioText,
        population_size: draftPopulationSize || 16,
        max_rounds: draftMaxRounds || 2,
        use_skeptic: draftUseSkeptic,
        blind_personas: draftBlindPersonas,
        optimize_for: selectedObjective,
        user_constraint: draftUserConstraint.trim() || null,
      },
      { geminiKey, groqKey }
    );
  };

  const handleRetry = async () => {
    if (!lastRequest) {
      editAndRerun();
      return;
    }
    await runLiveSimulation(lastRequest, { geminiKey, groqKey });
  };

  const handleExportMarkdown = async () => {
    if (!runId) return;
    setExporting(true);
    setExportError(false);
    try {
      const mdText = await downloadRunExport(runId);
      const blob = new Blob([mdText], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `market-mirror-${companyName.toLowerCase().replace(/\s+/g, "-") || "report"}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  // Stage 1 Animation: Pulling company & market context
  if (status === "pulling") {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-xl flex-col justify-center">
        <div
          data-testid="pulling-data-panel"
          className="finova-card relative overflow-hidden rounded-3xl p-8 text-center shadow-2xl sm:p-10"
        >
          <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
            <span className="animate-orbit-slow absolute inset-0 rounded-full border border-dashed border-white/25" />
            <span className="absolute inset-2 rounded-full border border-emerald-400/30 animate-pulse" />
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="lg" />
          </div>

          <h2 className="font-editorial mt-6 text-2xl tracking-tight text-white">
            Fetching decision data
          </h2>
          <p className="mt-1.5 text-xs text-zinc-400">
            {companyName} {ticker ? `(${ticker})` : ""}
          </p>

          <div role="progressbar" aria-label="Fetching public sources" className="mt-6 h-1 w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="animate-progress-slide h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-white to-transparent" />
          </div>

          <p role="status" className="mt-5 text-sm text-zinc-300">
            Checking product listings, sales disclosures, and available market figures.
          </p>
          <p className="mt-2 text-xs text-zinc-500">{researchElapsed}s elapsed</p>
        </div>
      </div>
    );
  }

  // Stage 2: Perspective Selection
  if (status === "selecting_lens") {
    return (
      <div data-testid="lens-selector-panel" className="mx-auto max-w-4xl space-y-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">
              {companyName} {ticker ? <span className="font-mono text-xs text-zinc-400">({ticker})</span> : ""}
            </div>
            <p className="mt-1 text-xs text-zinc-400 [overflow-wrap:anywhere]">{scenarioText}</p>
          </div>
          <button
            type="button"
            onClick={editAndRerun}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            <PencilLine className="h-3.5 w-3.5" />
            Edit
          </button>
        </div>

        <ResearchPreview
          preview={researchPreview}
          error={researchError}
          onRetry={() => beginDataPull({ companyName, ticker, logoUrl, scenarioText })}
        />

        <div className="text-center">
          <h2 className="font-editorial text-3xl tracking-tight text-white">
            Choose your analysis perspective
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            Select who you want to evaluate this decision with.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {LENS_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectLens(opt.id)}
                className="finova-card group flex flex-col justify-between rounded-2xl p-6 text-left transition hover:border-white/45 hover:bg-zinc-900/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                    {opt.badge && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">{opt.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">{opt.description}</p>
                </div>

                <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-white transition group-hover:translate-x-0.5">
                  Analyze now
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
          <span className="text-zinc-500">Priority:</span>
          {(["balanced", "retention", "margin"] as const).map((obj) => (
            <button
              key={obj}
              type="button"
              onClick={() => setSelectedObjective(obj)}
              className={`rounded-full border px-3 py-1 capitalize transition ${
                selectedObjective === obj
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-black text-zinc-400 hover:border-white/40 hover:text-white"
              }`}
            >
              {obj}
            </button>
          ))}
        </div>
        <details className="finova-card rounded-2xl p-4 text-sm text-zinc-300">
          <summary className="cursor-pointer font-semibold">Optional guardrail{draftUserConstraint.trim() && <span className="ml-2 text-xs font-normal text-zinc-400">{draftUserConstraint}</span>}</summary>
          <label className="mt-3 block text-xs text-zinc-400">What must the revised strategy preserve?
            <input className="mt-2 block w-full rounded-lg border border-white/15 bg-black px-3 py-2 text-sm" maxLength={500}
              placeholder="e.g. Keep the free tier available" value={draftUserConstraint}
              onChange={(event) => setDraftForm({ draftUserConstraint: event.target.value })} />
          </label>
        </details>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-zinc-300 uppercase">
              {MODE_LABEL[mode]}
            </span>
            {runId && <span className="rounded-full border border-sky-500/40 px-2.5 py-0.5 text-[10px] text-sky-200">
              FastAPI agent review
            </span>}
          </div>
          <div className="mt-3">
            <h2 className="font-editorial text-2xl tracking-tight text-white sm:text-3xl">
              {companyName} {ticker ? <span className="font-mono text-lg text-zinc-400">({ticker})</span> : ""}
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-zinc-400 [overflow-wrap:anywhere]">{scenarioText}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              cancelActiveRunConnection();
              editAndRerun();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black px-4 py-2 text-xs font-medium text-white transition hover:border-white/50"
          >
            <PencilLine className="h-3.5 w-3.5" />
            Edit and re-run
          </button>

          {status === "completed" && runId && displayWinner && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Exporting…" : "Export Markdown"}
            </button>
          )}
        </div>
      </div>
      {exportError && <p role="alert" className="text-xs text-rose-300">The report export was unavailable. Please try again.</p>}

      {/* Waking up server state */}
      {status === "waking" && (
        <div
          data-testid="waking-server-panel"
          className="finova-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/20 p-6"
        >
          <div className="flex items-start gap-3">
            <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-zinc-200" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Waking up the analysis server… ({wakeupSeconds}s)
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Connecting to compute workspace. Analysis will begin automatically once ready.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black px-3.5 py-1.5 text-xs font-semibold text-white hover:border-white/50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Now
            </button>
            <button
              type="button"
              onClick={() => {
                cancelActiveRunConnection();
                editAndRerun();
              }}
              className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-400 hover:border-white/40 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Failure state */}
      {status === "failed" && (
        <div
          data-testid="run-failure-panel"
          className="finova-card space-y-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Analysis did not complete</h3>
              <p className="mt-1 text-xs leading-relaxed text-rose-200">
                {errorMessage || "A connection or capacity error interrupted this analysis."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try Again
            </button>
            <button
              type="button"
              onClick={editAndRerun}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-4 py-2 text-xs text-zinc-200 hover:border-white/40"
            >
              <PencilLine className="h-3.5 w-3.5" />
              Edit Decision
            </button>
          </div>
        </div>
      )}

      {/* Stage 3 Animation: Clean Executive Working Animation */}
      {status === "running" && (
        <section data-testid="working-analysis-panel" className="finova-card space-y-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/10">
                <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Analyzing {companyName}…</h3>
                <p className="text-xs text-zinc-400">
                  {personas.length > 0
                    ? `${personas.length} market profiles modeled · ${reactions.length} responses gathered`
                    : "Waiting for results from the agent pipeline."}
                </p>
              </div>
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="animate-progress-slide h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />
          </div>

        </section>
      )}
      {(status === "running" || (status === "failed" && runId)) && <TabAgentTrace />}

      {/* Result Tabs */}
      {status === "completed" && (
        <>
          <nav aria-label="Report sections" className="flex gap-2 overflow-x-auto border-b border-white/10 pb-4">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-white text-black"
                      : "border border-white/10 bg-black text-zinc-400 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div>
            {activeTab === "overview" && displayWinner && (
              <div className="space-y-5">
                <VerdictPanel />
                <section data-testid="winning-strategy-card" className="metallic-surface space-y-2.5 rounded-2xl p-6">
                  <span className="inline-flex rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-sky-200 uppercase">
                    Selected Strategy
                  </span>
                  <h3 className="font-editorial text-xl text-white sm:text-2xl">{displayWinner.label}</h3>
                  <p className="text-sm leading-relaxed text-zinc-200">{displayWinner.strategy_text}</p>
                </section>
              </div>
            )}
            {activeTab === "intel" && <TabIntel />}
            {activeTab === "landscape" && <TabLandscape />}
            {activeTab === "panels" && <TabPanels />}
            {activeTab === "metrics" && <TabMetrics />}
            {activeTab === "analysis" && <TabDeepAnalysis />}
            {activeTab === "compare" && <TabCompare />}
            {activeTab === "evidence" && <TabEvidenceTrail />}
            {activeTab === "trace" && <TabAgentTrace />}
            {activeTab === "overview" && !displayWinner && <p className="finova-card rounded-2xl p-6 text-sm text-zinc-400">The run ended before scoring a strategy. Review the Agent Trace or try again.</p>}
          </div>
          {displayWinner && <PilotPlan plan={compare?.pilot_plan} />}
        </>
      )}
    </div>
  );
}
