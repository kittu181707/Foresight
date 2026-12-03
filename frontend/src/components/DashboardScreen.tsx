import { Activity, ArrowLeft, BarChart3, Building2, GitCompare, Users } from "lucide-react";
import { useMarketMirrorStore, type DashboardTab } from "../store/useMarketMirrorStore";
import { ExampleRuns } from "./ExampleRuns";
import { SandboxBanner } from "./SandboxBanner";
import { TabActivity } from "./tabs/TabActivity";
import { TabCompare } from "./tabs/TabCompare";
import { TabIntel } from "./tabs/TabIntel";
import { TabMetrics } from "./tabs/TabMetrics";
import { TabPanels } from "./tabs/TabPanels";

// Result first: the answer is what most viewers want; the rest is "how it got there".
const TABS: { id: DashboardTab; label: string; icon: typeof Activity }[] = [
  { id: "compare", label: "Result", icon: GitCompare },
  { id: "activity", label: "Watch the Agents", icon: Activity },
  { id: "panels", label: "Customer & Investor Panels", icon: Users },
  { id: "metrics", label: "Metrics & Clusters", icon: BarChart3 },
  { id: "intel", label: "Intel & TradingView", icon: Building2 },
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
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Summary Card */}
      <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetToSetup}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              New Run
            </button>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-zinc-950 uppercase">
              {mode} mode
            </span>
            <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
              Synthetic Simulation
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
      </div>

      <SandboxBanner />

      {errorMessage && (
        <>
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
            {errorMessage}
          </div>
          <ExampleRuns fallbackReason="This live run did not finish (provider quota, timeout or an error). You can still explore a real recorded run." />
        </>
      )}

      {/* Pill Tab Navigation */}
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
        {activeTab === "activity" && <TabActivity />}
        {activeTab === "intel" && <TabIntel />}
        {activeTab === "panels" && <TabPanels />}
        {activeTab === "metrics" && <TabMetrics />}
        {activeTab === "compare" && <TabCompare />}
      </div>
    </div>
  );
}
