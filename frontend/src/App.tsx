import { useEffect } from "react";
import { Clock, PlusCircle, SlidersHorizontal } from "lucide-react";
import { checkBackendHealth, isBackendConfiguredForHost } from "./api/client";
import { BYOKModal } from "./components/BYOKModal";
import { DashboardScreen } from "./components/DashboardScreen";
import { LandingScreen } from "./components/LandingScreen";
import { MarketMirrorLogo } from "./components/MarketMirrorLogo";
import { MyAnalysesScreen } from "./components/MyAnalysesScreen";
import { useMarketMirrorStore } from "./store/useMarketMirrorStore";

export function App() {
  const screen = useMarketMirrorStore((s) => s.screen);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);
  const apiBaseUrl = useMarketMirrorStore((s) => s.apiBaseUrl);
  const backendStatus = useMarketMirrorStore((s) => s.backendStatus);
  const setBackendStatus = useMarketMirrorStore((s) => s.setBackendStatus);
  const resetToLanding = useMarketMirrorStore((s) => s.resetToLanding);
  const runId = useMarketMirrorStore((s) => s.runId);
  const status = useMarketMirrorStore((s) => s.status);
  const settingsModalOpen = useMarketMirrorStore((s) => s.settingsModalOpen);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const configuredForHost = isBackendConfiguredForHost();

  useEffect(() => {
    if (!configuredForHost) {
      setBackendStatus("unreachable");
      return;
    }
    let cancelled = false;
    checkBackendHealth(apiBaseUrl).then((res) => {
      if (!cancelled) setBackendStatus(res.ok ? "connected" : "unreachable");
    });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, configuredForHost, setBackendStatus]);

  const hasActiveAnalysis = Boolean(runId || status !== "idle");

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={resetToLanding}
            className="group flex items-center gap-2.5 text-left transition hover:opacity-90"
          >
            <MarketMirrorLogo
              active={status === "pulling" || status === "running" || status === "waking"}
            />
            <span className="text-sm font-semibold tracking-tight text-white">Market Mirror</span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-1 rounded-full border border-white/10 bg-zinc-950 p-1 text-xs"
          >
            <button
              type="button"
              onClick={() => setScreen("home")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-medium transition ${
                screen === "home" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New Analysis
            </button>

            {hasActiveAnalysis && (
              <button
                type="button"
                onClick={() => setScreen("analysis")}
                className={`rounded-full px-3.5 py-1 font-medium transition ${
                  screen === "analysis" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                {status === "completed" ? "Report" : status === "failed" ? "Status" : "Workspace"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setScreen("analyses")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-medium transition ${
                screen === "analyses" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Saved Reports
            </button>
          </nav>

          <button
            type="button"
            aria-label="API Settings"
            onClick={() => setSettingsModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendStatus === "connected"
                  ? "bg-emerald-400"
                  : backendStatus === "waking"
                    ? "animate-pulse bg-amber-400"
                    : "bg-zinc-500"
              }`}
            />
            <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
            <span>Settings</span>
          </button>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6">
        {screen === "home" && <LandingScreen />}
        {screen === "analysis" && <DashboardScreen />}
        {screen === "analyses" && <MyAnalysesScreen />}
      </main>

      <BYOKModal open={settingsModalOpen} onClose={() => setSettingsModalOpen(false)} />
    </div>
  );
}

export default App;
