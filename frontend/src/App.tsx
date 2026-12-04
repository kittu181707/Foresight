import { PlusCircle } from "lucide-react";
import { cancelActiveRunConnection } from "./api/liveRunner";
import { BYOKModal } from "./components/BYOKModal";
import { DashboardScreen } from "./components/DashboardScreen";
import { LandingScreen } from "./components/LandingScreen";
import { MarketMirrorLogo } from "./components/MarketMirrorLogo";
import { useMarketMirrorStore } from "./store/useMarketMirrorStore";

export function App() {
  const screen = useMarketMirrorStore((s) => s.screen);
  const status = useMarketMirrorStore((s) => s.status);
  const resetToLanding = useMarketMirrorStore((s) => s.resetToLanding);
  const settingsOpen = useMarketMirrorStore((s) => s.settingsModalOpen);
  const setSettingsOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);
  const isHome = screen === "home";
  const isSetup = screen === "analysis" && (status === "pulling" || status === "selecting_lens");
  function goHome() {
    cancelActiveRunConnection();
    setSettingsOpen(false);
    resetToLanding();
  }

  return (
    <div className={isHome ? "landing-app text-zinc-100" : `review-app bg-black text-zinc-100 ${isSetup ? "setup-app" : "min-h-screen"}`}>
      {!isHome && (
        <header className="review-masthead mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-6 sm:px-6">
            <button
              type="button"
              onClick={goHome}
              className="group flex items-center gap-2.5 text-left transition hover:opacity-90"
            >
              <MarketMirrorLogo />
              <span className="landing-wordmark">Market Mirror</span>
            </button>
            <button type="button" onClick={goHome} className="review-action"><PlusCircle size={14} /> New Analysis</button>
        </header>
      )}

      <main className={isHome ? "landing-main" : isSetup ? "setup-main" : "px-4 py-8 sm:px-6"}>
        {isHome ? <LandingScreen /> : <DashboardScreen />}
      </main>
      <BYOKModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export default App;
