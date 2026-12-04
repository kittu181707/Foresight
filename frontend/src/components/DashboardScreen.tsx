import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  AlertTriangle,
  Download,
  PencilLine,
  RefreshCw,
} from "lucide-react";
import { downloadRunExport, fetchDecisionResearch } from "../api/client";
import { cancelActiveRunConnection, runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { DecisionResearchPreview, SimulationMode } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { AnalysisLoading } from "./AnalysisLoading";
import { DecisionSetup, PERSPECTIVES } from "./DecisionSetup";
import { VerdictPanel } from "./VerdictPanel";
import { PilotPlan } from "./PilotPlan";
import { TabCompare } from "./tabs/TabCompare";
import { TabDeepAnalysis } from "./tabs/TabDeepAnalysis";
import { TabLandscape } from "./tabs/TabLandscape";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

export function DashboardScreen() {
  const runId = useMarketMirrorStore((s) => s.runId);
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const logoUrl = useMarketMirrorStore((s) => s.logoUrl);
  const mode = useMarketMirrorStore((s) => s.mode);
  const status = useMarketMirrorStore((s) => s.status);
  const lastRequest = useMarketMirrorStore((s) => s.lastRequest);
  const winner = useMarketMirrorStore((s) => s.winner);
  const variants = useMarketMirrorStore((s) => s.variants);
  const scenarioText = useMarketMirrorStore((s) => s.scenarioText);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const activeTab = useMarketMirrorStore((s) => s.activeTab);
  const errorMessage = useMarketMirrorStore((s) => s.errorMessage);
  const apiBaseUrl = useMarketMirrorStore((s) => s.apiBaseUrl);
  const draftPopulationSize = useMarketMirrorStore((s) => s.draftPopulationSize);
  const draftMaxRounds = useMarketMirrorStore((s) => s.draftMaxRounds);
  const draftUseSkeptic = useMarketMirrorStore((s) => s.draftUseSkeptic);
  const draftBlindPersonas = useMarketMirrorStore((s) => s.draftBlindPersonas);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);
  const setSelectingLens = useMarketMirrorStore((s) => s.setSelectingLens);
  const beginDataPull = useMarketMirrorStore((s) => s.beginDataPull);
  const setBackendStatus = useMarketMirrorStore((s) => s.setBackendStatus);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);
  const editAndRerun = useMarketMirrorStore((s) => s.editAndRerun);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [researchPreview, setResearchPreview] = useState<DecisionResearchPreview | null>(null);
  const [researchError, setResearchError] = useState("");
  const [researchElapsed, setResearchElapsed] = useState(0);
  const perspective = PERSPECTIVES[mode];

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

  const handleStart = async (chosenMode: SimulationMode) => {
    if (useMarketMirrorStore.getState().status !== "selecting_lens") return;
    setDraftForm({ draftMode: chosenMode, draftOptimizeFor: "balanced", draftUserConstraint: "" });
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
        optimize_for: "balanced",
        user_constraint: null,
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
      <div className="mx-auto flex h-full w-full max-w-xl flex-col justify-center">
        <div
          data-testid="pulling-data-panel"
          className="finova-card relative rounded-3xl p-5 text-center shadow-2xl sm:p-8"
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
            Checking company sources, market figures, and recent news.
          </p>
          <p className="mt-2 text-xs text-zinc-500">{researchElapsed}s elapsed</p>
        </div>
      </div>
    );
  }

  // Stage 2: Perspective Selection
  if (status === "selecting_lens") {
    return (
      <DecisionSetup companyName={companyName} ticker={ticker} logoUrl={logoUrl}
        preview={researchPreview} error={researchError}
        onRefresh={() => beginDataPull({ companyName, ticker, logoUrl, scenarioText })} onStart={handleStart} />
    );
  }

  if (status === "waking" || status === "running") {
    return <AnalysisLoading />;
  }

  return (
    <div className={status === "completed" ? "report-view mx-auto h-full max-w-6xl" : "mx-auto max-w-6xl space-y-6"}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-zinc-300 uppercase">
              {perspective.title}
            </span>
          </div>
          <div className="mt-1">
            <h2 className="font-editorial text-2xl tracking-tight text-white sm:text-3xl">
              {companyName} {ticker ? <span className="font-mono text-lg text-zinc-400">({ticker})</span> : ""}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-400 line-clamp-2 [overflow-wrap:anywhere]">{scenarioText}</p>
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
            {errorMessage && /Backend & Keys|backend is not configured/i.test(errorMessage) && (
              <button type="button" onClick={() => setSettingsModalOpen(true)} className="review-action">
                Backend &amp; Keys
              </button>
            )}
          </div>
        </div>
      )}


      {status === "completed" && (
        <Tabs.Root className="report-tabs" value={activeTab} onValueChange={(value) => setActiveTab(value === "compare" ? "compare" : "overview")}>
          <Tabs.List aria-label="Report sections" className="flex shrink-0 gap-6 border-b border-white/15">
            <Tabs.Trigger value="overview" className="report-tab-trigger">Decision Brief</Tabs.Trigger>
            <Tabs.Trigger value="compare" className="report-tab-trigger">Strategy Comparison</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="overview" className="report-tab-content space-y-4">
            {displayWinner ? (
              <>
                <VerdictPanel />
                <section data-testid="winning-strategy-card" className="space-y-1.5 border-t border-white/10 pt-3">
                  <p className="text-xs font-semibold text-zinc-400">Selected strategy</p>
                  <h3 className="font-editorial text-xl font-semibold text-white">{displayWinner.label}</h3>
                  <p className="max-w-4xl text-sm leading-relaxed text-zinc-200">{displayWinner.strategy_text}</p>
                </section>
              </>
            ) : <p className="text-sm text-zinc-400">The run ended before scoring a strategy. Try the analysis again.</p>}
          </Tabs.Content>
          <Tabs.Content value="compare" className="report-tab-content space-y-4">
            <TabCompare />
            {displayWinner && (
              <>
                <details className="report-disclosure"><summary>Pilot Plan</summary><PilotPlan plan={compare?.pilot_plan} /></details>
                <details className="report-disclosure"><summary>Audience metrics</summary><TabMetrics /></details>
                <details className="report-disclosure"><summary>Segments and reactions</summary><TabDeepAnalysis /><TabLandscape /><TabPanels /></details>
              </>
            )}
          </Tabs.Content>
        </Tabs.Root>
      )}
    </div>
  );
}
