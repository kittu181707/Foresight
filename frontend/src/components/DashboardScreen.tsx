import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Compass,
  Download,
  GitCompare,
  Layers,
  PencilLine,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { checkBackendHealth, downloadRunExport, isBackendConfiguredForHost } from "../api/client";
import { cancelActiveRunConnection, runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import type { OptimizeFor, SimulationMode } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { VerdictPanel } from "./VerdictPanel";
import { TabAgentTrace } from "./tabs/TabAgentTrace";
import { TabCompare } from "./tabs/TabCompare";
import { TabDeepAnalysis } from "./tabs/TabDeepAnalysis";
import { TabIntel } from "./tabs/TabIntel";
import { TabLandscape } from "./tabs/TabLandscape";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";
import { assessVerdictReliability, effectiveVerdict } from "../utils/verdictReliability";

const TABS: { id: DashboardTab; label: string; icon: typeof Building2 }[] = [
  { id: "overview", label: "Decision Brief", icon: Layers },
  { id: "compare", label: "Strategy Comparison", icon: GitCompare },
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

const PULL_STEPS = [
  "Preparing company context",
  "Preparing audience options",
  "Opening analysis setup",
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
  const confirmation = useMarketMirrorStore((s) => s.confirmation);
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
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);
  const setSelectingLens = useMarketMirrorStore((s) => s.setSelectingLens);
  const setBackendStatus = useMarketMirrorStore((s) => s.setBackendStatus);
  const editAndRerun = useMarketMirrorStore((s) => s.editAndRerun);

  const [exporting, setExporting] = useState(false);
  const [pullTick, setPullTick] = useState(0);
  const [selectedObjective, setSelectedObjective] = useState<OptimizeFor>(draftOptimizeFor || "balanced");

  useEffect(() => {
    if (status !== "pulling") return;
    setPullTick(0);
    if (isBackendConfiguredForHost()) {
      checkBackendHealth(apiBaseUrl).then((res) => {
        if (res.ok) setBackendStatus("connected");
      });
    }
    const t1 = window.setTimeout(() => setPullTick(1), 400);
    const t2 = window.setTimeout(() => setPullTick(2), 850);
    const t3 = window.setTimeout(() => setSelectingLens(), 1350);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [status, apiBaseUrl, setBackendStatus, setSelectingLens]);

  const displayWinner =
    winner || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  const isPreview = runId?.startsWith("mm-");
  const isAnthropic = ticker === "ANT" || companyName.toLowerCase().includes("anthropic");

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
      { geminiKey, groqKey, compatKey }
    );
  };

  const handleRetry = async () => {
    if (!lastRequest) {
      editAndRerun();
      return;
    }
    await runLiveSimulation(lastRequest, { geminiKey, groqKey, compatKey });
  };

  const handleExportMarkdown = async () => {
    if (!runId) return;
    setExporting(true);
    try {
      let mdText = "";
      if (!runId.startsWith("mm-")) {
        mdText = await downloadRunExport(runId).catch(() => "");
      }
      if (!mdText && displayWinner) {
        const reliability = assessVerdictReliability(compare, confirmation);
        const alignment = displayWinner.alignment;
        mdText = [
          `# ${companyName}${ticker ? ` (${ticker})` : ""} — Strategy Brief`,
          "",
          "> Synthetic simulation — hypothesis, not a forecast. Not investment advice.",
          ...(isAnthropic ? ["> Hypothetical scenario, not an Anthropic plan."] : []),
          ...(isPreview ? ["> Quick preview: no paired bootstrap or confirmation pass."] : []),
          "",
          `## Decision Evaluated`,
          scenarioText,
          "",
          `## Selected Strategy: ${displayWinner.label}`,
          displayWinner.strategy_text,
          "",
          `- **Verdict:** ${effectiveVerdict(alignment?.verdict, reliability.status, alignment?.quadrant.includes("Risky"))}`,
          `- **Evidence:** ${reliability.summary}`,
          `- **Customer Score:** ${displayWinner.alignment?.customer_score ?? "N/A"}`,
          `- **Investor Score:** ${displayWinner.alignment?.investor_score ?? "N/A"}`,
          "- **What would change the decision:** A pricing pilot measuring segment-level retention, uptake and contribution margin.",
        ].join("\n");
      }
      if (!mdText) return;
      const blob = new Blob([mdText], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `market-mirror-${companyName.toLowerCase().replace(/\s+/g, "-") || "report"}.md`;
      a.click();
      URL.revokeObjectURL(url);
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
            Preparing your analysis
          </h2>
          <p className="mt-1.5 text-xs text-zinc-400">
            {companyName} {ticker ? `(${ticker})` : ""}
          </p>

          <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="animate-progress-slide h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-white to-transparent" />
          </div>

          <div className="mt-6 space-y-2.5 text-left">
            {PULL_STEPS.map((step, i) => {
              const done = pullTick > i;
              const active = pullTick === i;
              return (
                <div
                  key={step}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                    done
                      ? "border-emerald-500/30 bg-emerald-500/5 text-zinc-100"
                      : active
                        ? "border-white/20 bg-white/5 text-white"
                        : "border-white/5 bg-black/50 text-zinc-500"
                  }`}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${active ? "animate-spin text-white" : "text-zinc-600"}`} />
                  )}
                  <span>{step}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Stage 2: Perspective Selection
  if (status === "selecting_lens") {
    return (
      <div data-testid="lens-selector-panel" className="mx-auto max-w-4xl space-y-6 py-4">
        <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="md" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">
                {companyName} {ticker ? <span className="font-mono text-xs text-zinc-400">({ticker})</span> : ""}
              </div>
              <p className="mt-0.5 line-clamp-1 text-xs text-zinc-400">{scenarioText}</p>
            </div>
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
          <summary className="cursor-pointer font-semibold">Optional guardrail</summary>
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
      {/* Header Summary Card */}
      <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-zinc-300 uppercase">
              {MODE_LABEL[mode]}
            </span>
            {runId && <span className={`rounded-full border px-2.5 py-0.5 text-[10px] ${isPreview ? "border-amber-500/40 text-amber-200" : "border-sky-500/40 text-sky-200"}`}>
              {isPreview ? "Quick preview · preliminary" : "Full agent review"}
            </span>}
          </div>
          <div className="mt-3 flex items-center gap-3.5">
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="lg" />
            <div className="min-w-0">
              <h2 className="font-editorial truncate text-2xl tracking-tight text-white sm:text-3xl">
                {companyName} {ticker ? <span className="font-mono text-lg text-zinc-400">({ticker})</span> : ""}
              </h2>
              <p className="mt-0.5 line-clamp-2 max-w-3xl text-xs text-zinc-400">{scenarioText}</p>
              {isAnthropic && <p className="mt-1 text-xs text-amber-200">Hypothetical scenario, not an Anthropic plan.</p>}
            </div>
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

          {status === "completed" && runId && (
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
                Preparing analysis engine… ({wakeupSeconds}s)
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
                    : isPreview ? "Quick scoring preview in progress. No independent verification is run here." : "Waiting for results from the agent pipeline."}
                </p>
              </div>
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="animate-progress-slide h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />
          </div>

        </section>
      )}
      {(status === "running" && !isPreview || status === "failed" && !isPreview && runId) && <TabAgentTrace />}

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
            {activeTab === "trace" && <TabAgentTrace />}
            {activeTab === "overview" && !displayWinner && <p className="finova-card rounded-2xl p-6 text-sm text-zinc-400">The run ended before scoring a strategy. Review the Agent Trace or try again.</p>}
          </div>
        </>
      )}
    </div>
  );
}
