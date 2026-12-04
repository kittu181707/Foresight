import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Layers, ShieldCheck, TrendingUp, Users } from "lucide-react";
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
  const draftLogoUrl = useMarketMirrorStore((s) => s.draftLogoUrl);
  const draftMode = useMarketMirrorStore((s) => s.draftMode);
  const draftOptimizeFor = useMarketMirrorStore((s) => s.draftOptimizeFor);
  const draftScenarioText = useMarketMirrorStore((s) => s.draftScenarioText);
  const draftUserConstraint = useMarketMirrorStore((s) => s.draftUserConstraint);
  const draftPastedContext = useMarketMirrorStore((s) => s.draftPastedContext);
  const draftPopulationSize = useMarketMirrorStore((s) => s.draftPopulationSize);
  const draftMaxRounds = useMarketMirrorStore((s) => s.draftMaxRounds);
  const draftUseSkeptic = useMarketMirrorStore((s) => s.draftUseSkeptic);
  const draftBlindPersonas = useMarketMirrorStore((s) => s.draftBlindPersonas);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const compatKey = useMarketMirrorStore((s) => s.compatKey);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);

  const [companyName, setCompanyName] = useState(draftCompanyName);
  const [ticker, setTicker] = useState(draftTicker);
  const [logoUrl, setLogoUrl] = useState(draftLogoUrl);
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
    setLogoUrl(draftLogoUrl);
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
    draftLogoUrl,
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
      draftLogoUrl: logoUrl,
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
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Headline */}
      <section className="pt-4 text-center">
        <h1 className="font-editorial text-4xl leading-[1.08] tracking-tight text-white sm:text-5xl">
          Stress-test pricing &amp; packaging
          <span className="mt-1 block text-zinc-400">before Main Street or Wall Street reacts</span>
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
          Simulate how customers and public-market investors respond side by side before rolling out a pricing change.
        </p>
      </section>

      {/* Single Unified Form */}
      <form onSubmit={handleSubmit} className="finova-card space-y-5 rounded-2xl p-6 sm:p-8">
        <CompanySymbolInput
          id="landingCompany"
          label="Company or Ticker"
          companyName={companyName}
          ticker={ticker}
          logoUrl={logoUrl}
          onChange={(nextCompany, nextTicker, nextLogoUrl = "") => {
            setCompanyName(nextCompany);
            setTicker(nextTicker);
            setLogoUrl(nextLogoUrl);
          }}
        />

        {/* Blank-Company Decision Templates */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">Decision Templates</span>
            <span className="text-[11px] text-zinc-500">Optional starting structure</span>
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
            Proposed Decision
          </label>
          <textarea
            id="decisionText"
            required
            rows={3}
            value={scenarioText}
            onChange={(e) => setScenarioText(e.target.value)}
            placeholder="Describe the pricing, packaging, or strategic change to evaluate..."
            className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="optionalConstraint" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Guardrail Constraint (Optional)
            </label>
            <input
              id="optionalConstraint"
              value={userConstraint}
              onChange={(e) => setUserConstraint(e.target.value)}
              placeholder="Optional rule winning strategies must satisfy..."
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Optimize For</label>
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
            Simulation Options ({mode} · {populationSize} profiles · {maxRounds} rounds)
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4 rounded-xl border border-white/10 bg-black/60 p-4">
              <div className="grid gap-2.5 sm:grid-cols-3">
                {[
                  { id: "dual" as const, label: "Dual Audience", icon: Layers },
                  { id: "customer" as const, label: "Customers Only", icon: Users },
                  { id: "investor" as const, label: "Investors Only", icon: TrendingUp },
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
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">Panel Size</label>
                  <select
                    value={populationSize}
                    onChange={(e) => setPopulationSize(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                  >
                    <option value={16}>16 profiles (Standard)</option>
                    <option value={24}>24 profiles</option>
                    <option value={32}>32 profiles</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">Optimization Rounds</label>
                  <select
                    value={maxRounds}
                    onChange={(e) => setMaxRounds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                  >
                    <option value={1}>1 round (Baseline only)</option>
                    <option value={2}>2 rounds (+ Revision &amp; check)</option>
                    <option value={3}>Up to 3 rounds</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                  Additional Context (Optional)
                </label>
                <textarea
                  rows={2}
                  value={pastedContext}
                  onChange={(e) => setPastedContext(e.target.value)}
                  placeholder="Paste customer feedback, pricing notes, or earnings highlights..."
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
                  Run quality cross-check audit
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={blindPersonas}
                    onChange={(e) => setBlindPersonas(e.target.checked)}
                    className="rounded border-white/20 bg-black"
                  />
                  Isolate customer &amp; investor profiles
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
            {submitting ? "Starting…" : "Run Simulation"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
