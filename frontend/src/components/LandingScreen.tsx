import { useState } from "react";
import { ArrowRight, Play, ShieldCheck } from "lucide-react";
import { ExampleRuns } from "./ExampleRuns";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { runSandboxSimulation, SANDBOX_PRESETS, type SandboxPreset } from "../utils/sandboxSimulator";

export function LandingScreen() {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const draftCompanyName = useMarketMirrorStore((s) => s.draftCompanyName);
  const draftTicker = useMarketMirrorStore((s) => s.draftTicker);
  const setDraftTarget = useMarketMirrorStore((s) => s.setDraftTarget);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);

  const [companyInput, setCompanyInput] = useState(draftCompanyName || "");
  const [tickerInput, setTickerInput] = useState(draftTicker || "");
  const [launching, setLaunching] = useState(false);

  const handleContinueToSetup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyInput.trim()) return;
    setDraftTarget(companyInput.trim(), tickerInput.trim().toUpperCase(), null);
    setScreen("setup");
  };

  const handleSelectPreset = (preset: SandboxPreset) => {
    setDraftTarget(preset.req.company_name, preset.req.ticker || "", preset.id);
    setScreen("setup");
  };

  const handleQuickSandbox = async () => {
    setLaunching(true);
    try {
      const matched = SANDBOX_PRESETS.find(
        (p) => p.req.company_name.toLowerCase() === companyInput.trim().toLowerCase()
      );
      const req = matched
        ? matched.req
        : {
            ...SANDBOX_PRESETS[0].req,
            company_name: companyInput.trim() || SANDBOX_PRESETS[0].req.company_name,
            ticker: tickerInput.trim().toUpperCase() || null,
          };
      await runSandboxSimulation(req);
    } finally {
      setLaunching(false);
    }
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

        {/* Oracus-style Screen 1 Target Entry Card styled in Finova Pure Black */}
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
                placeholder="e.g., DevFlow Cloud, Netflix, Anthropic"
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
                placeholder="ANT, NFLX, DDOG"
                className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleQuickSandbox}
              disabled={launching}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black px-5 py-2.5 text-xs font-medium text-white transition hover:border-white/50 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-zinc-300" />
              Run Zero-Token Sandbox
            </button>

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

      {/* Real pre-recorded runs: works with no backend and no API key */}
      <ExampleRuns />

      {/* Preset Scenarios -> Direct Hand-off to Screen 2 Setup */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium tracking-widest text-zinc-400 uppercase">Quick-Load Scenarios</h2>
          <span className="text-[11px] text-zinc-500">Select a scenario to customize on Screen 2</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {SANDBOX_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p)}
              className="finova-card group rounded-2xl p-4 text-left transition hover:border-white/30"
            >
              <span className="inline-block rounded-full border border-white/15 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300">
                {p.badge}
              </span>
              <p className="mt-2.5 text-sm font-semibold text-white group-hover:text-zinc-100">{p.title}</p>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{p.req.scenario_text}</p>
            </button>
          ))}
        </div>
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
          Synthetic behavioral simulation only — not financial or investment advice.{" "}
          {engineMode === "sandbox" && "Active mode: Zero-Token UI Sandbox."}
        </div>
      </section>
    </div>
  );
}
