import { useState } from "react";
import { ArrowRight, Clock, KeyRound, Layers } from "lucide-react";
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
    <div className="min-h-screen bg-black text-zinc-100">
      {/* Finova Minimalist Pure-Black Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={resetToSetup}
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

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Engine Switcher */}
            <div className="inline-flex rounded-full border border-white/10 bg-zinc-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setEngineMode("sandbox")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  engineMode === "sandbox"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Sandbox (0 Tokens)
              </button>
              <button
                type="button"
                onClick={() => setEngineMode("live")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  engineMode === "live"
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Live Backend
              </button>
            </div>

            <button
              type="button"
              onClick={() => setByokOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
              BYOK {hasBothKeys ? "(2/2)" : ""}
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              History
              <ArrowRight className="h-3 w-3 text-zinc-500" />
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6">
        {screen === "setup" ? <SetupScreen /> : <DashboardScreen />}
      </main>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <BYOKModal open={byokOpen} onClose={() => setByokOpen(false)} />
    </div>
  );
}

export default App;
