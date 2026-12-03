import { ArrowLeft, ArrowRight, BarChart3, Building2, Compass, GitCompare, RefreshCw, Sparkles, Users } from "lucide-react";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import { TabCompare } from "./tabs/TabCompare";
import { TabDeepAnalysis } from "./tabs/TabDeepAnalysis";
import { TabIntel } from "./tabs/TabIntel";
import { TabLandscape } from "./tabs/TabLandscape";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

const TABS: { id: DashboardTab; label: string; icon: typeof Building2 }[] = [
  { id: "intel", label: "Company Intel", icon: Building2 },
  { id: "landscape", label: "Market Landscape", icon: Compass },
  { id: "panels", label: "Focus Group", icon: Users },
  { id: "metrics", label: "Simulation Results", icon: BarChart3 },
  { id: "analysis", label: "Deep Analysis", icon: Sparkles },
  { id: "compare", label: "Strategic Playbook", icon: GitCompare },
];

export function DashboardScreen() {
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const mode = useMarketMirrorStore((s) => s.mode);
  const status = useMarketMirrorStore((s) => s.status);
  const winner = useMarketMirrorStore((s) => s.winner);
  const personas = useMarketMirrorStore((s) => s.personas);
  const events = useMarketMirrorStore((s) => s.events);
  const scenarioText = useMarketMirrorStore((s) => s.scenarioText);
  const activeTab = useMarketMirrorStore((s) => s.activeTab);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const resetToSetup = useMarketMirrorStore((s) => s.resetToSetup);
  const errorMessage = useMarketMirrorStore((s) => s.errorMessage);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const latestEvent = events[events.length - 1];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Summary Card */}
      <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetToSetup}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Edit Setup
            </button>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-zinc-950 uppercase">
              {mode} mode
            </span>
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
              Live Multi-Agent Run
            </span>
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
              Hypothetical scenario — not a company announcement
            </span>
            {mode !== "customer" && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] text-amber-300">
                Not investment advice
              </span>
            )}
          </div>
          <h2 className="font-editorial mt-3 text-2xl tracking-tight text-white sm:text-3xl">
            {companyName} {ticker ? <span className="font-mono text-lg text-zinc-400">({ticker})</span> : ""}
          </h2>
          <p className="mt-1 line-clamp-2 max-w-3xl text-xs text-zinc-400">{scenarioText}</p>
        </div>

        {/* Oracus-style Active Personas Badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/80 px-4 py-2 text-xs font-semibold text-white">
          <Users className="h-3.5 w-3.5 text-zinc-300" />
          <span>{personas.length > 0 ? `${personas.length} AI Personas Active` : "Initializing Personas..."}</span>
        </div>
      </div>

      {/* Live Progress / Verdict Strip */}
      {status === "running" && latestEvent && (
        <div className="finova-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-zinc-200">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-white" />
            <span className="font-semibold text-white">{latestEvent.title}</span>
            {latestEvent.detail && <span className="hidden text-zinc-400 sm:inline">— {latestEvent.detail}</span>}
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("analysis")}
            className="text-[11px] font-medium text-zinc-300 underline decoration-white/30 hover:text-white"
          >
            Inspect Pipeline Log
          </button>
        </div>
      )}

      {status === "completed" && winner && activeTab !== "compare" && (
        <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
          <div>
            <div className="text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
              Closed-Loop Review Complete
            </div>
            <div className="font-editorial mt-0.5 text-lg text-white">
              {winner.label} — Verdict: {winner.alignment?.verdict || "Completed"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("compare")}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200"
          >
            View Strategic Playbook
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="underline decoration-rose-300/60 hover:text-white"
          >
            Configure Backend &amp; Keys
          </button>
        </div>
      )}

      {/* Oracus-Structured 6-Tab Pill Navigation */}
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

      {/* Active Tab Body */}
      <div>
        {activeTab === "intel" && <TabIntel />}
        {activeTab === "landscape" && <TabLandscape />}
        {activeTab === "panels" && <TabPanels />}
        {activeTab === "metrics" && <TabMetrics />}
        {activeTab === "analysis" && <TabDeepAnalysis />}
        {activeTab === "compare" && <TabCompare />}
      </div>
    </div>
  );
}
