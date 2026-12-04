import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { CompanySymbolInput } from "./CompanySymbolInput";

export function LandingScreen() {
  const draftCompanyName = useMarketMirrorStore((s) => s.draftCompanyName);
  const draftTicker = useMarketMirrorStore((s) => s.draftTicker);
  const draftLogoUrl = useMarketMirrorStore((s) => s.draftLogoUrl);
  const draftScenarioText = useMarketMirrorStore((s) => s.draftScenarioText);
  const setDraftForm = useMarketMirrorStore((s) => s.setDraftForm);
  const beginDataPull = useMarketMirrorStore((s) => s.beginDataPull);

  const [companyName, setCompanyName] = useState(draftCompanyName);
  const [ticker, setTicker] = useState(draftTicker);
  const [logoUrl, setLogoUrl] = useState(draftLogoUrl);
  const [scenarioText, setScenarioText] = useState(draftScenarioText);
  const [decisionFocused, setDecisionFocused] = useState(false);

  useEffect(() => {
    setCompanyName(draftCompanyName);
    setTicker(draftTicker);
    setLogoUrl(draftLogoUrl);
    setScenarioText(draftScenarioText);
  }, [draftCompanyName, draftTicker, draftLogoUrl, draftScenarioText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCompany = companyName.trim();
    const cleanDecision = scenarioText.trim();
    if (!cleanCompany || !cleanDecision) return;

    setDraftForm({
      draftCompanyName: cleanCompany,
      draftTicker: ticker.trim(),
      draftLogoUrl: logoUrl,
      draftScenarioText: cleanDecision,
    });

    beginDataPull({
      companyName: cleanCompany,
      ticker: ticker.trim() || null,
      logoUrl: logoUrl || null,
      scenarioText: cleanDecision,
    });
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-2xl flex-col justify-center py-6">
      <section className="mb-8 text-center">
        <h1 className="font-editorial bg-gradient-to-b from-white via-zinc-100 to-zinc-400 bg-clip-text text-4xl leading-[1.08] tracking-tight text-transparent sm:text-5xl">
          Pricing &amp; strategy intelligence
          <span className="mt-1.5 block text-zinc-400">before the market moves</span>
        </h1>
        <p className="mx-auto mt-3.5 max-w-lg text-sm leading-relaxed text-zinc-400">
          Model how customers and institutional investors respond to any strategic change in seconds.
        </p>
      </section>

      <form onSubmit={handleSubmit} className="finova-card space-y-5 rounded-2xl p-6 shadow-2xl sm:p-8">
        <CompanySymbolInput
          id="landingCompany"
          label="Company"
          companyName={companyName}
          ticker={ticker}
          logoUrl={logoUrl}
          onChange={(nextCompany, nextTicker, nextLogoUrl = "") => {
            setCompanyName(nextCompany);
            setTicker(nextTicker);
            setLogoUrl(nextLogoUrl);
          }}
        />

        <div>
          <label htmlFor="decisionText" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Decision
          </label>
          <div className="relative rounded-xl border border-white/15 bg-black transition focus-within:border-white/45">
            {!scenarioText && decisionFocused && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3.5 top-3 flex items-center text-sm text-zinc-500"
              >
                <span className="animate-caret-blink mr-1 inline-block h-4 w-[1.5px] bg-white" />
                <span>Describe a pricing, packaging, or tier change</span>
              </div>
            )}
            <textarea
              id="decisionText"
              required
              rows={3}
              value={scenarioText}
              onFocus={() => setDecisionFocused(true)}
              onBlur={() => setDecisionFocused(false)}
              onChange={(e) => setScenarioText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={decisionFocused ? "" : "Describe a pricing, packaging, or tier change"}
              className={`w-full resize-none bg-transparent px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none ${
                !scenarioText && decisionFocused ? "caret-transparent" : ""
              }`}
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={!companyName.trim() || !scenarioText.trim()}
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
