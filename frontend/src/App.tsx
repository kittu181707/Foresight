import { PlusCircle } from "lucide-react";
import { cancelActiveRunConnection } from "./api/liveRunner";
import { DashboardScreen } from "./components/DashboardScreen";
import { LandingScreen } from "./components/LandingScreen";
import { MarketMirrorLogo } from "./components/MarketMirrorLogo";
import { useMarketMirrorStore } from "./store/useMarketMirrorStore";

export function App() {
  const screen = useMarketMirrorStore((s) => s.screen);
  const resetToLanding = useMarketMirrorStore((s) => s.resetToLanding);
  const status = useMarketMirrorStore((s) => s.status);
  const isHome = screen === "home";
  function goHome() {
    cancelActiveRunConnection();
    resetToLanding();
  }

  return (
    <div className={isHome ? "landing-app text-zinc-100" : "min-h-screen bg-black text-zinc-100"}>
      {!isHome && (
        <header className="sticky top-0 z-40 border-b border-white/10 bg-black/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={goHome}
              className="group flex items-center gap-2.5 text-left transition hover:opacity-90"
            >
              <MarketMirrorLogo active={status === "pulling" || status === "running" || status === "waking"} />
              <span className="text-sm font-semibold tracking-tight text-white">Market Mirror</span>
            </button>
            <button
              type="button"
              onClick={goHome}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New Analysis
            </button>
          </div>
        </header>
      )}

      <main className={isHome ? "landing-main" : "px-4 py-8 sm:px-6"}>
        {isHome ? <LandingScreen /> : <DashboardScreen />}
      </main>
    </div>
  );
}

export default App;
