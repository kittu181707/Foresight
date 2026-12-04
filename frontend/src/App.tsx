import { useEffect } from "react";
import { BookOpen, Clock, KeyRound, Layers, PlusCircle, Server } from "lucide-react";
import { checkBackendHealth, isBackendConfiguredForHost } from "./api/client";
import { BYOKModal } from "./components/BYOKModal";
import { DashboardScreen } from "./components/DashboardScreen";
import { LandingScreen } from "./components/LandingScreen";
import { MethodologyScreen } from "./components/MethodologyScreen";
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
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const settingsModalOpen = useMarketMirrorStore((s) => s.settingsModalOpen);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const keyCount = [geminiKey, groqKey, compatKey].filter((k) => Boolean(k.trim())).length;
  const keyDenom = compatKey.trim() ? 3 : 2;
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

  const statusLabel = !configuredForHost
    ? "Backend URL Unset"
    : backendStatus === "waking"
      ? "Waking Server…"
      : backendStatus === "connected"
        ? "Live Server Ready"
        : backendStatus === "unreachable"
          ? "Server Offline / Sleeping"
          : "Checking Server…";

  const hasActiveAnalysis = Boolean(runId || status !== "idle");

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={resetToLanding}
            className="flex items-center gap-2.5 text-left transition hover:opacity-85"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-zinc-950 text-white">
              <Layers className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Market Mirror</div>
              <div className="text-[10px] tracking-wide text-zinc-500">MAIN STREET × WALL STREET</div>
            </div>
          </button>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5 rounded-full border border-white/10 bg-zinc-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setScreen("home")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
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
                className={`rounded-full px-3 py-1 font-medium transition ${
                  screen === "analysis" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                {status === "completed" ? "Report" : status === "failed" ? "Run Error" : "Live Analysis"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setScreen("analyses")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                screen === "analyses" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              My Analyses
            </button>

            <button
              type="button"
              onClick={() => setScreen("methodology")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                screen === "methodology" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Methodology &amp; Evidence
            </button>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                backendStatus === "connected"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400/70"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400/70"
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              {statusLabel}
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
              BYOK {keyCount > 0 ? `(${keyCount}/${keyDenom})` : ""}
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6">
        {screen === "home" && <LandingScreen />}
        {screen === "analysis" && <DashboardScreen />}
        {screen === "analyses" && <MyAnalysesScreen />}
        {screen === "methodology" && <MethodologyScreen />}
      </main>

      <BYOKModal open={settingsModalOpen} onClose={() => setSettingsModalOpen(false)} />
    </div>
  );
}

export default App;
