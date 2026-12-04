import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Compass,
  Download,
  GitCompare,
  KeyRound,
  PencilLine,
  RefreshCw,
  Server,
  Sparkles,
  Users,
} from "lucide-react";
import { downloadRunExport } from "../api/client";
import { cancelActiveRunConnection, runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import { CompanyLogo } from "./CompanyLogo";
import { VerdictPanel } from "./VerdictPanel";
import { TabCompare } from "./tabs/TabCompare";
import { TabDeepAnalysis } from "./tabs/TabDeepAnalysis";
import { TabIntel } from "./tabs/TabIntel";
import { TabLandscape } from "./tabs/TabLandscape";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

const TABS: { id: DashboardTab; label: string; icon: typeof Building2 }[] = [
  { id: "intel", label: "Market Intel", icon: Building2 },
  { id: "landscape", label: "Segments", icon: Compass },
  { id: "panels", label: "Reactions", icon: Users },
  { id: "metrics", label: "Metrics", icon: BarChart3 },
  { id: "analysis", label: "Key Drivers", icon: Sparkles },
  { id: "compare", label: "Comparison", icon: GitCompare },
];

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
  const events = useMarketMirrorStore((s) => s.events);
  const scenarioText = useMarketMirrorStore((s) => s.scenarioText);
  const compareData = useMarketMirrorStore((s) => s.compareData);
  const confirmation = useMarketMirrorStore((s) => s.confirmation);
  const activeTab = useMarketMirrorStore((s) => s.activeTab);
  const errorMessage = useMarketMirrorStore((s) => s.errorMessage);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const editAndRerun = useMarketMirrorStore((s) => s.editAndRerun);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const [exporting, setExporting] = useState(false);

  const displayWinner =
    winner || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  const deltas = compareData?.deltas;
  const conf = compareData?.confirmation ?? confirmation;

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
      const mdText = await downloadRunExport(runId);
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Summary Card */}
      <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-zinc-950 uppercase">
              {mode} mode
            </span>
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
              Synthetic simulation — hypothesis, not a forecast
            </span>
            {mode !== "customer" && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] text-amber-300">
                Not investment advice
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-3.5">
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="lg" />
            <div className="min-w-0">
              <h2 className="font-editorial truncate text-2xl tracking-tight text-white sm:text-3xl">
                {companyName} {ticker ? <span className="font-mono text-lg text-zinc-400">({ticker})</span> : ""}
              </h2>
              <p className="mt-0.5 line-clamp-2 max-w-3xl text-xs text-zinc-400">{scenarioText}</p>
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

          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/80 px-3.5 py-2 text-xs font-medium text-zinc-200">
            <Users className="h-3.5 w-3.5 text-zinc-400" />
            <span>{personas.length > 0 ? `${personas.length} Profiles` : status === "waking" ? "Waking Server" : "Initializing"}</span>
          </div>
        </div>
      </div>

      {/* 1. Waking up server state (Render / container cold start with timeout + retry) */}
      {status === "waking" && (
        <div
          data-testid="waking-server-panel"
          className="finova-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-6"
        >
          <div className="flex items-start gap-3">
            <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-amber-300" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Waking up the server… ({wakeupSeconds}s / 60s)
              </h3>
              <p className="mt-1 text-xs text-zinc-300">
                Connecting to the analysis server. Your simulation will begin automatically once ready.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black px-3.5 py-1.5 text-xs font-semibold text-amber-200 hover:border-amber-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Now
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black px-3.5 py-1.5 text-xs font-medium text-white hover:border-white/50"
            >
              <Server className="h-3.5 w-3.5" />
              Backend URL
            </button>
            <button
              type="button"
              onClick={() => {
                cancelActiveRunConnection();
                editAndRerun();
              }}
              className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:border-white/40"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 2. Failure state (NO replay/stored results shown as new analysis; clear reason + Retry + BYOK) */}
      {status === "failed" && (
        <div
          data-testid="run-failure-panel"
          className="finova-card space-y-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Live analysis did not complete</h3>
              <p className="mt-1 text-xs leading-relaxed text-rose-200">
                {errorMessage || "Provider error, quota limit, or request timeout interrupted the simulation."}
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
              Retry Analysis
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black px-4 py-2 text-xs font-semibold text-white hover:border-white/50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Bring your own key
            </button>
            <button
              type="button"
              onClick={editAndRerun}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-4 py-2 text-xs text-zinc-200 hover:border-white/40"
            >
              <PencilLine className="h-3.5 w-3.5" />
              Edit and re-run
            </button>
          </div>
        </div>
      )}

      {/* 3. Live Analysis View: prominent live agent activity stream while running */}
      {status === "running" && (
        <section data-testid="live-activity-stream" className="finova-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" />
              <span>Live Progress</span>
            </div>
            <span className="font-mono text-[11px] text-zinc-400">{events.length} updates</span>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {events.length === 0 ? (
              <div className="flex items-center gap-2 text-zinc-400">
                <Activity className="h-3.5 w-3.5" />
                <span>Starting simulation…</span>
              </div>
            ) : (
              events
                .slice(-8)
                .reverse()
                .map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-black/70 px-3 py-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-zinc-100">{ev.title}</span>
                      {ev.detail && <span className="ml-2 text-zinc-400">— {ev.detail}</span>}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                      {ev.timestamp.slice(11, 19)}
                    </span>
                  </div>
                ))
            )}
          </div>
        </section>
      )}

      {/* 4. Report View order when completed: VerdictPanel FIRST -> Winning Strategy -> Details Tabs */}
      {status === "completed" && displayWinner && (
        <div className="space-y-5">
          <VerdictPanel />

          <section data-testid="winning-strategy-card" className="metallic-surface space-y-3 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
                  Winning Strategy (Round {displayWinner.round_num})
                </span>
                <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  Constraint: {displayWinner.constraint_status}
                </span>
              </div>
              {deltas && (
                <span className="font-mono text-xs text-emerald-300">
                  Paired Delta: {deltas.paired_delta >= 0 ? "+" : ""}
                  {deltas.paired_delta} (95% CI [{deltas.paired_ci_low}, {deltas.paired_ci_high}])
                </span>
              )}
            </div>
            <h3 className="font-editorial text-xl text-white sm:text-2xl">{displayWinner.label}</h3>
            <p className="text-sm leading-relaxed text-zinc-200">{displayWinner.strategy_text}</p>
            {conf && (
              <p className="text-xs text-zinc-400">
                Confirmation Pass: R0 mean {conf.round0_mean} → Winner mean {conf.winner_mean} (
                {conf.confirmed ? "Confirmed" : "Not Confirmed"}, {conf.confirmed_delta >= 0 ? "+" : ""}
                {conf.confirmed_delta} pts).
              </p>
            )}
          </section>
        </div>
      )}

      {/* Details Tabs (rendered during live streaming for partial results AND in completed Report view) */}
      {(status === "running" || status === "completed") && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition ${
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
          </div>

          <div>
            {activeTab === "intel" && <TabIntel />}
            {activeTab === "landscape" && <TabLandscape />}
            {activeTab === "panels" && <TabPanels />}
            {activeTab === "metrics" && <TabMetrics />}
            {activeTab === "analysis" && <TabDeepAnalysis />}
            {activeTab === "compare" && <TabCompare />}
          </div>
        </>
      )}
    </div>
  );
}
