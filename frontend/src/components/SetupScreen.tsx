import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Layers, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { runLiveSimulation } from "../api/liveRunner";
import { ExampleRuns } from "./ExampleRuns";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { OptimizeFor, SimulationMode } from "../types/api";
import { runSandboxSimulation, SANDBOX_PRESETS, type SandboxPreset } from "../utils/sandboxSimulator";

export function SetupScreen() {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const draftCompanyName = useMarketMirrorStore((s) => s.draftCompanyName);
  const draftTicker = useMarketMirrorStore((s) => s.draftTicker);
  const draftPresetId = useMarketMirrorStore((s) => s.draftPresetId);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);

  const initialPreset = SANDBOX_PRESETS.find((p) => p.id === draftPresetId) || SANDBOX_PRESETS[0];

  const [companyName, setCompanyName] = useState(draftCompanyName || initialPreset.req.company_name);
  const [ticker, setTicker] = useState(draftTicker || initialPreset.req.ticker || "");
  const [mode, setMode] = useState<SimulationMode>(initialPreset.req.mode);
  const [optimizeFor, setOptimizeFor] = useState<OptimizeFor>("balanced");
  const [scenarioText, setScenarioText] = useState(initialPreset.req.scenario_text);
  const [userConstraint, setUserConstraint] = useState(initialPreset.req.user_constraint || "");
  const [pastedContext, setPastedContext] = useState("");
  const [populationSize, setPopulationSize] = useState(16);
  const [maxRounds, setMaxRounds] = useState(2);
  const [useSkeptic, setUseSkeptic] = useState(true);
  const [blindPersonas, setBlindPersonas] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (draftPresetId) {
      const preset = SANDBOX_PRESETS.find((p) => p.id === draftPresetId);
      if (preset) {
        setCompanyName(preset.req.company_name);
        setTicker(preset.req.ticker || "");
        setMode(preset.req.mode);
        setScenarioText(preset.req.scenario_text);
        setUserConstraint(preset.req.user_constraint || "");
        return;
      }
    }
    if (draftCompanyName) setCompanyName(draftCompanyName);
    setTicker(draftTicker || "");
  }, [draftCompanyName, draftTicker, draftPresetId]);

  const applyPreset = (preset: SandboxPreset) => {
    setCompanyName(preset.req.company_name);
    setTicker(preset.req.ticker || "");
    setMode(preset.req.mode);
    setScenarioText(preset.req.scenario_text);
    setUserConstraint(preset.req.user_constraint || "");
    setPopulationSize(Math.min(preset.req.population_size, 24));
    setMaxRounds(preset.req.max_rounds);
  };

  const launchCurrent = async () => {
    setError(null);
    setSubmitting(true);
    const req = {
      company_name: companyName.trim(),
      ticker: ticker.trim() || null,
      mode,
      scenario_text: scenarioText.trim(),
      pasted_context: pastedContext.trim(),
      population_size: populationSize,
      max_rounds: maxRounds,
      use_skeptic: useSkeptic,
      blind_personas: blindPersonas,
      user_constraint: userConstraint.trim() || null,
      optimize_for: optimizeFor,
    };

    try {
      if (engineMode === "sandbox") {
        await runSandboxSimulation(req);
      } else {
        await runLiveSimulation(req, { geminiKey, groqKey, compatKey });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start simulation");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await launchCurrent();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Screen 2 Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => setScreen("landing")}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 text-xs font-medium text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Target
          </button>
          <span className="ml-3 rounded-full bg-zinc-100 px-3 py-0.5 text-[10px] font-semibold tracking-wider text-zinc-950 uppercase">
            Step 02 of 03 · Strategy Setup
          </span>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-zinc-500">Presets:</span>
          {SANDBOX_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className="rounded-full border border-white/15 bg-black px-3 py-1 text-[11px] text-zinc-300 transition hover:border-white/40 hover:text-white"
            >
              {p.req.company_name} {p.req.ticker ? `(${p.req.ticker})` : ""}
            </button>
          ))}
        </div>
      </div>

      {/* Real pre-recorded runs: works with no backend and no API key */}
      <ExampleRuns fallbackReason={error ? `Live run could not start: ${error}` : null} />

      {/* Strategy Builder Form */}
      <form onSubmit={handleSubmit} className="finova-card space-y-6 rounded-2xl p-6 sm:p-8">
        <div className="border-b border-white/10 pb-4">
          <h1 className="font-editorial text-3xl text-white">Configure Simulation Decision</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Specify the decision under test, simulation lens, constraints, and population depth before launching the 6-tab review.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Company / Product Name</label>
            <input
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., DevFlow Cloud, Netflix, Anthropic"
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Public Ticker (TradingView)</label>
            <input
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="e.g., NFLX, ANT, DDOG"
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
            />
          </div>
        </div>

        {/* Lens Switcher */}
        <div>
          <label className="mb-2 block text-xs font-medium text-zinc-300">Simulation Lens</label>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { id: "dual" as const, label: "Dual-Lens (Main + Wall St)", icon: Layers, desc: "Customers + Investors + Alignment" },
              { id: "customer" as const, label: "Customer Focus Group", icon: Users, desc: "Churn, WTP, NPS-style heuristic" },
              { id: "investor" as const, label: "Investor Mode (TradingView)", icon: TrendingUp, desc: "Fundamentals + Valuation impact" },
            ].map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    active
                      ? "border-white bg-white/10 text-white"
                      : "border-white/10 bg-black text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                  }`}
                >
                  <Icon className={`mt-0.5 h-4 w-4 ${active ? "text-white" : "text-zinc-500"}`} />
                  <div>
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium text-zinc-300">Optimize Winner For (Strategist Objective)</label>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              { id: "balanced" as const, label: "Balanced", desc: "Highest combined Main + Wall St score" },
              { id: "retention" as const, label: "Retention (Main Street)", desc: "Prioritize customer score & low churn" },
              { id: "margin" as const, label: "Margin (Wall Street)", desc: "Prioritize investor score & ARPU" },
            ].map((obj) => (
              <button
                key={obj.id}
                type="button"
                onClick={() => setOptimizeFor(obj.id)}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  optimizeFor === obj.id
                    ? "border-white bg-white/10 text-white"
                    : "border-white/10 bg-black text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                }`}
              >
                <div className="text-xs font-semibold">{obj.label}</div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{obj.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">Proposed Pricing / Strategy Decision</label>
          <textarea
            required
            rows={3}
            value={scenarioText}
            onChange={(e) => setScenarioText(e.target.value)}
            placeholder="Describe the pricing, packaging, or strategic change to test..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Mandatory Constraint (Optional, Fail-Closed)
            </label>
            <input
              value={userConstraint}
              onChange={(e) => setUserConstraint(e.target.value)}
              placeholder='e.g., "no ad tier" or "gross margin above 60%"'
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Population</label>
              <select
                value={populationSize}
                onChange={(e) => setPopulationSize(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
              >
                <option value={16}>16 personas</option>
                <option value={24}>24 personas</option>
                <option value={32}>32 personas</option>
                <option value={48}>48 personas</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Loop Depth</label>
              <select
                value={maxRounds}
                onChange={(e) => setMaxRounds(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
              >
                <option value={1}>1 (Round 0 only)</option>
                <option value={2}>Up to 2 rounds</option>
                <option value={3}>Up to 3 rounds</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Pasted Context (Optional: customer reviews, pricing page text, earnings highlights)
          </label>
          <textarea
            rows={2}
            value={pastedContext}
            onChange={(e) => setPastedContext(e.target.value)}
            placeholder="Paste raw text for the Researcher chunk retriever..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useSkeptic}
                onChange={(e) => setUseSkeptic(e.target.checked)}
                className="rounded border-white/20 bg-black text-white"
              />
              Enable Skeptic Self-Correction
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={blindPersonas}
                onChange={(e) => setBlindPersonas(e.target.checked)}
                className="rounded border-white/20 bg-black text-white"
              />
              Blind Persona Architect (Debiased)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
          >
            {engineMode === "sandbox" ? "Run Zero-Token Sandbox" : "Launch Live Strategy Review"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Synthetic behavioral simulation only. Investor outputs are not investment advice.
          {engineMode === "sandbox" && " Currently running in Zero-Token UI Sandbox Mode."}
        </div>
      </form>
    </div>
  );
}
