import { Activity, ArrowLeft, BarChart3, Building2, GitCompare, Users } from "lucide-react";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import { TabActivity } from "./tabs/TabActivity";
import { TabCompare } from "./tabs/TabCompare";
import { TabIntel } from "./tabs/TabIntel";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

const TABS: { id: DashboardTab; label: string; icon: typeof Activity }[] = [
  { id: "activity", label: "Agent Activity", icon: Activity },
  { id: "intel", label: "Intel & TradingView", icon: Building2 },
  { id: "panels", label: "Customer & Investor Panels", icon: Users },
  { id: "metrics", label: "Metrics & Clusters", icon: BarChart3 },
  { id: "compare", label: "Alignment & Compare", icon: GitCompare },
];

export function DashboardScreen() {
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const mode = useMarketMirrorStore((s) => s.mode);
  const scenarioText = useMarketMirrorStore((s) => s.scenarioText);
  const activeTab = useMarketMirrorStore((s) => s.activeTab);
  const setActiveTab = useMarketMirrorStore((s) => s.setActiveTab);
  const resetToSetup = useMarketMirrorStore((s) => s.resetToSetup);
  const errorMessage = useMarketMirrorStore((s) => s.errorMessage);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetToSetup}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              New Run
            </button>
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[11px] font-medium uppercase text-indigo-300">
              {mode} mode
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
              Synthetic Simulation
            </span>
            {mode !== "customer" && (
              <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
                Not investment advice
              </span>
            )}
          </div>
          <h2 className="mt-2 text-lg font-bold text-white">
            {companyName} {ticker ? `(${ticker})` : ""}
          </h2>
          <p className="mt-0.5 line-clamp-2 max-w-3xl text-xs text-slate-400">{scenarioText}</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                active
                  ? "bg-indigo-600 text-white shadow shadow-indigo-600/25"
                  : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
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
        {activeTab === "activity" && <TabActivity />}
        {activeTab === "intel" && <TabIntel />}
        {activeTab === "panels" && <TabPanels />}
        {activeTab === "metrics" && <TabMetrics />}
        {activeTab === "compare" && <TabCompare />}
      </div>
    </div>
  );
}
