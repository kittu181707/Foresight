import { useState } from "react";
import { AlertCircle, ArrowRight, Server, ShieldCheck } from "lucide-react";
import { isBackendConfiguredForHost } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

export function LandingScreen() {
  const draftCompanyName = useMarketMirrorStore((s) => s.draftCompanyName);
  const draftTicker = useMarketMirrorStore((s) => s.draftTicker);
  const backendStatus = useMarketMirrorStore((s) => s.backendStatus);
  const setDraftTarget = useMarketMirrorStore((s) => s.setDraftTarget);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const [companyInput, setCompanyInput] = useState(draftCompanyName || "");
  const [tickerInput, setTickerInput] = useState(draftTicker || "");

  const configuredForHost = isBackendConfiguredForHost();

  const handleContinueToSetup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyInput.trim()) return;
    setDraftTarget(companyInput.trim(), tickerInput.trim().toUpperCase());
    setScreen("setup");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      {/* Finova-Inspired Editorial Hero on Pure Black */}
      <section className="flex flex-col items-center pt-4 text-center">
        <span className="inline-flex items-center rounded-full bg-zinc-100 px-3.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-zinc-950 uppercase">
          Step 01 of 03 · Target Identification
        </span>

        <h1 className="font-editorial mt-5 max-w-3xl text-4xl leading-[1.04] tracking-tight text-white sm:text-6xl">
          Stress-test pricing &amp; packaging
          <span className="block text-zinc-300 italic">before Main Street or Wall Street reacts</span>
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          Built for <strong className="font-medium text-zinc-200">startup founders and product leaders</strong> testing pricing changes —
          and for strategy teams benchmarking public-market reactions.
        </p>

        {(!configuredForHost || backendStatus === "unreachable") && (
          <div
            data-testid="backend-status-banner"
            className="mt-6 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left text-xs text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {!configuredForHost
                  ? "No live backend API URL is configured for this host yet. Connect your deployed backend URL (e.g. AWS / Render) before launching a run."
                  : "Live backend health check did not respond. Verify your backend server or update the Backend API URL."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black px-3 py-1 text-[11px] font-semibold text-amber-200 transition hover:border-amber-300 hover:text-white"
            >
              <Server className="h-3.5 w-3.5" />
              Configure Backend URL
            </button>
          </div>
        )}

        {/* Screen 1 Target Entry Card */}
        <form
          onSubmit={handleContinueToSetup}
          className="finova-card mt-8 w-full max-w-3xl space-y-4 rounded-2xl p-6 text-left sm:p-7"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="landingCompany" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Enter your company or product name
              </label>
              <input
                id="landingCompany"
                required
                value={companyInput}
                onChange={(e) => setCompanyInput(e.target.value)}
                placeholder="Enter company or product name"
                className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="landingTicker" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Ticker (Optional)
              </label>
              <input
                id="landingTicker"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                placeholder="Optional symbol"
                className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={!companyInput.trim()}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
            >
              Configure Decision &amp; Strategy
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </section>

      {/* Brushed Metallic 4-Stage Pipeline Overview */}
      <section className="metallic-surface rounded-2xl p-5 text-left sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <span className="text-[11px] font-medium tracking-widest text-zinc-400 uppercase">
            Closed-Loop Multi-Agent Architecture
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            3-Screen Workflow · 6-Tab Analytics · Confirmation Pass
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {[
            { step: "01", title: "Company Intel + TradingView", desc: "Logos, technicals gauge, yfinance baseline & peers" },
            { step: "02", title: "Blind Market Landscape", desc: "Unbiased Customer & Investor archetypes" },
            { step: "03", title: "Focus Group & Skeptic", desc: "Reactions audited for polarization & citations" },
            { step: "04", title: "Deep Analysis & Playbook", desc: "K-Means clusters, Quadrant, Paired CI & Confirm" },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-white/10 bg-black/60 p-3.5">
              <div className="font-mono text-[11px] text-zinc-500">{item.step}</div>
              <div className="mt-1 text-xs font-semibold text-white">{item.title}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-zinc-400">{item.desc}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-[11px] text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Live AI multi-agent simulation only — not financial or investment advice.
        </div>
      </section>
    </div>
  );
}
