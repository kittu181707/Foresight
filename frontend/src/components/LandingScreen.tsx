import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, ChevronDown, ChevronUp, Layers, Server, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { isBackendConfiguredForHost } from "../api/client";
import { runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { OptimizeFor, SimulationMode } from "../types/api";
import { CompanySymbolInput } from "./CompanySymbolInput";

const DECISION_TEMPLATES: { id: string; label: string; text: string }[] = [
  {
    id: "price-increase",
    label: "Price Increase",
    text: "Increase core subscription price by [X]% across monthly and annual plans while [grandfathering / migrating] existing customers.",
  },
  {
    id: "new-tier",
    label: "New Tier",
    text: "Introduce a new [Mid / Enterprise] tier at $[X]/mo with [priority support / SLA / seat controls] alongside existing plans.",
  },
  {
    id: "usage-limits",
    label: "Usage Limits",
    text: "Transition from unlimited usage to metered caps ([X] included units/mo, then $[Y] per additional unit) across paid plans.",
  },
  {
    id: "bundling",
    label: "Bundling",
    text: "Bundle [Product A] and [Product B] into a single integrated plan at $[X]/mo instead of selling add-ons separately.",
  },
  {
    id: "free-tier-change",
    label: "Free-Tier Change",
    text: "Tighten free-tier limits ([active projects / usage cap / export access]) to lift paid conversion without spiking churn.",
  },
];

export function LandingScreen() {
  const draftCompanyName = useMarketMirrorStore((s) => s.draftCompanyName);
  const draftTicker = useMarketMirrorStore((s) => s.draftTicker);
  const draftMode = useMarketMirrorStore((s) => s.draftMode);
  const draftOptimizeFor = useMarketMirrorStore((s) => s.draftOptimizeFor);
  const draftScenarioText = useMarketMirrorStore((s) => s.draftScenarioText);
  const draftUserConstraint = useMarketMirrorStore((s) => s.draftUserConstraint);
  const draftPastedContext = useMarketMirrorStore((s) => s.draftPastedContext);
  const draftPopulationSize = useMarketMirrorStore((s) => s.draftPopulationSize);
  const draftMaxRounds = useMarketMirrorStore((s) => s.draftMaxRounds);
  const draftUseSkeptic = useMarketMirrorStore((s) => s.draftUseSkeptic);
  const draftBlindPersonas = useMarketMirrorStore((s) => s.draftBlindPersonas);
  const backendStatus = useMarketMirrorStore((s) => s.backendStatus);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const [companyName, setCompanyName] = useState(draftCompanyName);
  const [ticker, setTicker] = useState(draftTicker);
  const [scenarioText, setScenarioText] = useState(draftScenarioText);
  const [userConstraint, setUserConstraint] = useState(draftUserConstraint);
  const [optimizeFor, setOptimizeFor] = useState<OptimizeFor>(draftOptimizeFor);
  const [mode, setMode] = useState<SimulationMode>(draftMode);
  const [pastedContext, setPastedContext] = useState(draftPastedContext);
  const [populationSize, setPopulationSize] = useState(draftPopulationSize);
  const [maxRounds, setMaxRounds] = useState(draftMaxRounds);
  const [useSkeptic, setUseSkeptic] = useState(draftUseSkeptic);
  const [blindPersonas, setBlindPersonas] = useState(draftBlindPersonas);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCompanyName(draftCompanyName);
    setTicker(draftTicker);
    setScenarioText(draftScenarioText);
    setUserConstraint(draftUserConstraint);
    setOptimizeFor(draftOptimizeFor);
    setMode(draftMode);
    setPastedContext(draftPastedContext);
    setPopulationSize(draftPopulationSize);
    setMaxRounds(draftMaxRounds);
    setUseSkeptic(draftUseSkeptic);
    setBlindPersonas(draftBlindPersonas);
  }, [
    draftCompanyName,
    draftTicker,
    draftScenarioText,
    draftUserConstraint,
    draftOptimizeFor,
    draftMode,
    draftPastedContext,
    draftPopulationSize,
    draftMaxRounds,
    draftUseSkeptic,
    draftBlindPersonas,
  ]);

  const configuredForHost = isBackendConfiguredForHost();

  const applyTemplate = (templateText: string) => {
    setScenarioText(templateText);
    setDraftForm({ draftScenarioText: templateText });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !scenarioText.trim()) return;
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
    setDraftForm({
      draftCompanyName: req.company_name,
      draftTicker: req.ticker || "",
      draftScenarioText: req.scenario_text,
      draftUserConstraint: req.user_constraint || "",
      draftOptimizeFor: optimizeFor,
      draftMode: mode,
      draftPastedContext: req.pasted_context,
      draftPopulationSize: populationSize,
      draftMaxRounds: maxRounds,
      draftUseSkeptic: useSkeptic,
      draftBlindPersonas: blindPersonas,
    });
    try {
      await runLiveSimulation(req, { geminiKey, groqKey, compatKey });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Headline */}
      <section className="pt-2 text-center">
        <span className="inline-flex items-center rounded-full bg-zinc-100 px-3.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-zinc-950 uppercase">
          Dual-Lens Live Pricing &amp; Strategy Simulator
        </span>

        <h1 className="font-editorial mt-4 text-4xl leading-[1.08] tracking-tight text-white sm:text-5xl">
          Stress-test pricing &amp; packaging
          <span className="mt-1 block text-zinc-400">before Main Street or Wall Street reacts</span>
        </h1>

        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Run live multi-agent simulations contrasting customer retention against public-market margin expectations, audited by a Skeptic and confirmation re-run.
        </p>
      </section>

      {!configuredForHost && (
        <div
          data-testid="backend-status-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              No live backend API URL is configured for this host yet. Set your Backend API URL in Settings or deploy with <code className="font-mono">VITE_API_BASE_URL</code>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black px-3 py-1 text-[11px] font-semibold text-amber-200 hover:border-amber-300"
          >
            <Server className="h-3.5 w-3.5" />
            Configure Backend URL
          </button>
        </div>
      )}

      {configuredForHost && backendStatus === "unreachable" && (
        <div
          data-testid="backend-status-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Server may be asleep (cold start takes ~30–50s) or unreachable. Launching an analysis will automatically wake it up.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black px-3 py-1 text-[11px] font-semibold text-amber-200 hover:border-amber-300"
          >
            <Server className="h-3.5 w-3.5" />
            Backend &amp; Keys
          </button>
        </div>
      )}

      {/* Single Unified Form */}
      <form onSubmit={handleSubmit} className="finova-card space-y-5 rounded-2xl p-6 sm:p-8">
        <CompanySymbolInput
          id="landingCompany"
          label="Company / Product Name (live symbol search for public companies)"
          companyName={companyName}
          ticker={ticker}
          onChange={(nextCompany, nextTicker) => {
            setCompanyName(nextCompany);
            setTicker(nextTicker);
          }}
        />

        {/* Blank-Company Decision Templates */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">Decision Templates (keeps company blank)</span>
            <span className="text-[11px] text-zinc-500">Fill placeholders with your numbers</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {DECISION_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.text)}
                className="rounded-full border border-white/15 bg-black px-3 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/45 hover:text-white"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="decisionText" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Proposed Pricing / Strategy Decision
          </label>
          <textarea
            id="decisionText"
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
            <label htmlFor="optionalConstraint" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Mandatory Constraint (Optional, Fail-Closed)
            </label>
            <input
              id="optionalConstraint"
              value={userConstraint}
              onChange={(e) => setUserConstraint(e.target.value)}
              placeholder="Optional rule that winning strategies must satisfy..."
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Optimize Winner For</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "balanced" as const, label: "Balanced" },
                { id: "retention" as const, label: "Retention" },
                { id: "margin" as const, label: "Margin" },
              ].map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => setOptimizeFor(obj.id)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                    optimizeFor === obj.id
                      ? "border-white bg-white text-black"
                      : "border-white/15 bg-black text-zinc-300 hover:border-white/40 hover:text-white"
                  }`}
                >
                  {obj.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Simulation Controls */}
        <div className="border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
          >
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Simulation Parameters ({mode} · {populationSize} personas · {maxRounds} rounds)
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4 rounded-xl border border-white/10 bg-black/60 p-4">
              <div className="grid gap-2.5 sm:grid-cols-3">
                {[
                  { id: "dual" as const, label: "Dual-Lens", icon: Layers },
                  { id: "customer" as const, label: "Customer Only", icon: Users },
                  { id: "investor" as const, label: "Investor Only", icon: TrendingUp },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMode(item.id)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        mode === item.id
                          ? "border-white bg-white/10 text-white"
                          : "border-white/10 bg-black text-zinc-400 hover:border-white/25"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">Population Depth</label>
                  <select
                    value={populationSize}
                    onChange={(e) => setPopulationSize(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                  >
                    <option value={16}>16 personas (Fast Live Default)</option>
                    <option value={24}>24 personas</option>
                    <option value={32}>32 personas</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">Loop Depth</label>
                  <select
                    value={maxRounds}
                    onChange={(e) => setMaxRounds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                  >
                    <option value={1}>1 round (Round 0 baseline)</option>
                    <option value={2}>2 rounds (+ Strategist + Confirmation)</option>
                    <option value={3}>Up to 3 rounds</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                  Optional Context (customer reviews, pricing docs, earnings excerpts)
                </label>
                <textarea
                  rows={2}
                  value={pastedContext}
                  onChange={(e) => setPastedContext(e.target.value)}
                  placeholder="Optional ground-truth notes to pass to the Researcher..."
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-5 text-xs text-zinc-300">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useSkeptic}
                    onChange={(e) => setUseSkeptic(e.target.checked)}
                    className="rounded border-white/20 bg-black"
                  />
                  Enable Skeptic Audit
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={blindPersonas}
                    onChange={(e) => setBlindPersonas(e.target.checked)}
                    className="rounded border-white/20 bg-black"
                  />
                  Blind Persona Architect (Debiased)
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-2 text-[11px] text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>Synthetic simulation — hypothesis, not a forecast</span>
          </div>

          <button
            type="submit"
            disabled={submitting || !companyName.trim() || !scenarioText.trim()}
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
          >
            {submitting ? "Connecting…" : "Launch Live Analysis"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* How It Works Strip */}
      <section className="metallic-surface rounded-2xl p-5 text-left sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <span className="text-[11px] font-medium tracking-widest text-zinc-400 uppercase">
            How It Works
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            Live Research → Blind Panels → Skeptic Audit → Confirmation
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {[
            { step: "01", title: "Live Market Grounding", desc: "TradingView widgets, yfinance cutoffs & context retrieval" },
            { step: "02", title: "Blind Panel Simulation", desc: "Customer & Investor personas react independently" },
            { step: "03", title: "Skeptic & Strategist", desc: "Flags extreme skew/missing metrics; proposes alternatives" },
            { step: "04", title: "Confirmation & Verdict", desc: "Paired CI + 2-run check qualify Confirmed vs Inconclusive" },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-white/10 bg-black/60 p-3.5">
              <div className="font-mono text-[11px] text-zinc-500">{item.step}</div>
              <div className="mt-1 text-xs font-semibold text-white">{item.title}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-zinc-400">{item.desc}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
