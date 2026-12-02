import { useState } from "react";
import { Clock, KeyRound, Layers } from "lucide-react";
import { BYOKModal } from "./components/BYOKModal";
import { DashboardScreen } from "./components/DashboardScreen";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { SetupScreen } from "./components/SetupScreen";
import { useMarketMirrorStore } from "./store/useMarketMirrorStore";

export function App() {
  const screen = useMarketMirrorStore((s) => s.screen);
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const setEngineMode = useMarketMirrorStore((s) => s.setEngineMode);
  const resetToSetup = useMarketMirrorStore((s) => s.resetToSetup);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);

  const hasBothKeys = Boolean(geminiKey.trim() && groqKey.trim());

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={resetToSetup}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow shadow-indigo-600/30">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">Market Mirror</div>
              <div className="text-[10px] text-slate-400">Main Street + Wall Street Strategy Crew</div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Engine Switcher: Sandbox (0 tokens) vs Live Backend */}
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setEngineMode("sandbox")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  engineMode === "sandbox" ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Sandbox (0 Tokens)
              </button>
              <button
                type="button"
                onClick={() => setEngineMode("live")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  engineMode === "live" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Live Backend
              </button>
            </div>

            <button
              type="button"
              onClick={() => setByokOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-indigo-500"
            >
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              BYOK {hasBothKeys ? "(2/2)" : ""}
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-indigo-500"
            >
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              History
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6">
        {screen === "setup" ? <SetupScreen /> : <DashboardScreen />}
      </main>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <BYOKModal open={byokOpen} onClose={() => setByokOpen(false)} />
    </div>
  );
}

export default App;
