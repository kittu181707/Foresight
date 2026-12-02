import { useState } from "react";
import { Play, ShieldCheck, Sparkles, TrendingUp, Users, Layers } from "lucide-react";
import { runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { SimulationMode } from "../types/api";
import { runSandboxSimulation, SANDBOX_PRESETS, type SandboxPreset } from "../utils/sandboxSimulator";

export function SetupScreen() {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);

  const [companyName, setCompanyName] = useState(SANDBOX_PRESETS[0].req.company_name);
  const [ticker, setTicker] = useState(SANDBOX_PRESETS[0].req.ticker || "");
  const [mode, setMode] = useState<SimulationMode>("dual");
  const [scenarioText, setScenarioText] = useState(SANDBOX_PRESETS[0].req.scenario_text);
  const [userConstraint, setUserConstraint] = useState(SANDBOX_PRESETS[0].req.user_constraint || "");
  const [pastedContext, setPastedContext] = useState("");
  const [populationSize, setPopulationSize] = useState(24);
  const [maxRounds, setMaxRounds] = useState(2);
  const [useSkeptic, setUseSkeptic] = useState(true);
  const [blindPersonas, setBlindPersonas] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: SandboxPreset) => {
    setCompanyName(preset.req.company_name);
    setTicker(preset.req.ticker || "");
    setMode(preset.req.mode);
    setScenarioText(preset.req.scenario_text);
    setUserConstraint(preset.req.user_constraint || "");
    setPopulationSize(preset.req.population_size);
    setMaxRounds(preset.req.max_rounds);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    };

    try {
      if (engineMode === "sandbox") {
        await runSandboxSimulation(req);
      } else {
        await runLiveSimulation(req, { geminiKey, groqKey });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start simulation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Hero */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 p-6 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" />
          Autonomous Strategy-Review Crew · Synthetic Simulation
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Stress-test pricing & packaging changes against Main Street and Wall Street.
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">
          Built for <strong>startup founders and product leaders</strong> testing pricing, packaging, and policy shifts before launch
          — and also useful for strategy consultants and equity analysts tracking public market reactions.
        </p>
      </div>

      {/* Quick Presets */}
      <div className="grid gap-3 sm:grid-cols-3">
        {SANDBOX_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p)}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-indigo-500/60 hover:bg-slate-900"
          >
            <span className="inline-block rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
              {p.badge}
            </span>
            <p className="mt-2 text-sm font-semibold text-white">{p.title}</p>
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.req.scenario_text}</p>
          </button>
        ))}
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Company / Product Name</label>
            <input
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., DevFlow Cloud, Netflix, Antalpha"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Public Ticker (Optional, TradingView)</label>
            <input
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="e.g., NFLX, ANT, DDOG"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm uppercase text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Mode Switcher */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Simulation Lens</label>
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
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-indigo-500 bg-indigo-500/10 text-white"
                      : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  <Icon className={`mt-0.5 h-4 w-4 ${active ? "text-indigo-400" : "text-slate-500"}`} />
                  <div>
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-xs text-slate-400">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Proposed Pricing / Strategy Decision</label>
          <textarea
            required
            rows={3}
            value={scenarioText}
            onChange={(e) => setScenarioText(e.target.value)}
            placeholder="Describe the pricing, packaging, or strategic change to test..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Mandatory Constraint (Optional, Fail-Closed)
            </label>
            <input
              value={userConstraint}
              onChange={(e) => setUserConstraint(e.target.value)}
              placeholder='e.g., "no ad tier" or "gross margin above 60%"'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Population</label>
              <select
                value={populationSize}
                onChange={(e) => setPopulationSize(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value={16}>16 personas</option>
                <option value={24}>24 personas</option>
                <option value={32}>32 personas</option>
                <option value={48}>48 personas</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Max Rounds</label>
              <select
                value={maxRounds}
                onChange={(e) => setMaxRounds(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value={1}>1 (Round 0 only)</option>
                <option value={2}>Up to 2 rounds</option>
                <option value={3}>Up to 3 rounds</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">
            Pasted Context (Optional: customer reviews, pricing page text, earnings highlights)
          </label>
          <textarea
            rows={2}
            value={pastedContext}
            onChange={(e) => setPastedContext(e.target.value)}
            placeholder="Paste raw text for the Researcher chunk retriever..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useSkeptic}
                onChange={(e) => setUseSkeptic(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500"
              />
              Enable Skeptic Self-Correction
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={blindPersonas}
                onChange={(e) => setBlindPersonas(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500"
              />
              Blind Persona Architect (Debiased)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {engineMode === "sandbox" ? "Run Zero-Token Sandbox" : "Launch Live Strategy Review"}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Synthetic behavioral simulation only. Investor outputs are not investment advice.
          {engineMode === "sandbox" && " Currently running in Zero-Token UI Sandbox Mode."}
        </div>
      </form>
    </div>
  );
}
