import { useState } from "react";
import { ArrowRight, Clock, KeyRound, Layers } from "lucide-react";
import { BYOKModal } from "./components/BYOKModal";
import { DashboardScreen } from "./components/DashboardScreen";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { LandingScreen } from "./components/LandingScreen";
import { SetupScreen } from "./components/SetupScreen";
import { useMarketMirrorStore } from "./store/useMarketMirrorStore";

export function App() {
  const screen = useMarketMirrorStore((s) => s.screen);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const setEngineMode = useMarketMirrorStore((s) => s.setEngineMode);
  const resetToLanding = useMarketMirrorStore((s) => s.resetToLanding);
  const runId = useMarketMirrorStore((s) => s.runId);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);

  const keyCount = [geminiKey, groqKey, compatKey].filter((k) => Boolean(k.trim())).length;
  const keyDenom = compatKey.trim() ? 3 : 2;

  const steps = [
    { id: "landing" as const, num: "01", label: "Target" },
    { id: "setup" as const, num: "02", label: "Setup" },
    { id: "dashboard" as const, num: "03", label: "6-Tab Results" },
  ];

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      {/* Finova Minimalist Pure-Black Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur-md">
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

          {/* 3-Screen Stepper */}
          <nav aria-label="Workflow steps" className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-zinc-950 px-2 py-1 text-[11px] md:flex">
            {steps.map((st, idx) => {
              const active = screen === st.id;
              const disabled = st.id === "dashboard" && !runId;
              return (
                <div key={st.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setScreen(st.id)}
                    className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                      active
                        ? "bg-white text-black"
                        : disabled
                        ? "cursor-not-allowed text-zinc-600"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <span className="mr-1 font-mono opacity-70">{st.num}</span>
                    {st.label}
                  </button>
                  {idx < steps.length - 1 && <span className="text-zinc-700">/</span>}
                </div>
              );
            })}
          </nav>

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
              BYOK {keyCount > 0 ? `(${keyCount}/${keyDenom})` : ""}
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
        {screen === "landing" && <LandingScreen />}
        {screen === "setup" && <SetupScreen />}
        {screen === "dashboard" && <DashboardScreen />}
      </main>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <BYOKModal open={byokOpen} onClose={() => setByokOpen(false)} />
    </div>
  );
}

export default App;
