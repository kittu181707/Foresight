import { useEffect, useRef, useState } from "react";
import { ArrowRight, ListChecks } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { CompanySymbolInput } from "./CompanySymbolInput";
import { LandingLogoRails } from "./LandingLogoRails";
import { MarketMirrorLogo } from "./MarketMirrorLogo";

const fillerWords = new Set([
  "an", "and", "at", "by", "demo", "example", "foo", "bar", "for", "hello", "hi", "in", "is", "it", "just",
  "lorem", "ipsum", "of", "on", "or", "placeholder", "please", "random", "sample", "some", "stuff", "test", "testing",
  "text", "that", "the", "thing", "this", "to", "world",
]);
const keyboardNoise = /asdf|qwer|zxcv|hjkl|([a-z0-9])\1{3,}/i;
const consonantRun = /^[b-df-hj-np-tv-xz]{5,}$/;
const pricedDecision = /^(?:charge|discount|price)\b.*(?:\p{Sc}\s*\d|\d\s*%)/iu;

function isMeaningfulDecision(decision: string): boolean {
  const words = decision.toLowerCase().match(/\p{L}[\p{L}\p{M}\d]*(?:[’'&-]\p{L}[\p{L}\p{M}\d]*)*/gu) ?? [];
  const distinctWords = new Set(words.filter((word) =>
    word.length >= 2 && !fillerWords.has(word) &&
    !keyboardNoise.test(word) && !consonantRun.test(word),
  ));
  return distinctWords.size >= 2 || pricedDecision.test(decision);
}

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
  const [decisionInvalid, setDecisionInvalid] = useState(false);
  const decisionRef = useRef<HTMLTextAreaElement>(null);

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
    if (!cleanCompany) return;
    if (!isMeaningfulDecision(cleanDecision)) {
      setDecisionInvalid(true);
      decisionRef.current?.focus();
      return;
    }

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
    <div className="landing-screen">
      <LandingLogoRails />
      <div className="landing-content">
        <section className="text-center">
          <div className="landing-brand" data-testid="landing-brand">
            <MarketMirrorLogo className="landing-brand-mark" />
            <span className="landing-wordmark">Market Mirror</span>
          </div>
          <h1 className="landing-title font-editorial">
            See both sides<span className="landing-title-break"> of your next move.</span>
          </h1>
          <p className="landing-lede">
            Stress-test a pricing or packaging decision from the customer and investor perspectives.
          </p>
        </section>

        <form onSubmit={handleSubmit} aria-label="Start an analysis" className="landing-form">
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
            <label htmlFor="decisionText" className="landing-field-label">Decision</label>
            <div className="landing-field relative flex items-start">
              <ListChecks aria-hidden="true" className="pointer-events-none mt-3.5 ml-3.5 h-4 w-4 shrink-0 text-indigo-300/75" />
              <div className="relative min-w-0 flex-1">
                {!scenarioText && decisionFocused && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-3 flex items-center text-sm text-zinc-500"
                  >
                    <span className="animate-caret-blink mr-1 inline-block h-4 w-[1.5px] bg-white" />
                    <span>What change are you considering?</span>
                  </div>
                )}
                <textarea
                  id="decisionText"
                  ref={decisionRef}
                  aria-invalid={decisionInvalid || undefined}
                  aria-describedby={decisionInvalid ? "decision-error" : undefined}
                  required
                  rows={3}
                  value={scenarioText}
                  onFocus={() => setDecisionFocused(true)}
                  onBlur={() => setDecisionFocused(false)}
                  onChange={(e) => {
                    setScenarioText(e.target.value);
                    setDecisionInvalid(false);
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder={decisionFocused ? "" : "e.g. Add a lower-priced annual plan"}
                  className={`landing-decision-control block w-full resize-none bg-transparent px-3 py-3 text-white placeholder:text-zinc-500 focus:outline-none ${
                    !scenarioText && decisionFocused ? "caret-transparent" : ""
                  }`}
                />
              </div>
            </div>
            {decisionInvalid && (
              <p id="decision-error" role="alert" className="mt-2 text-sm text-rose-300">
                Please enter a meaningful decision, such as “Raise prices by 10%.”
              </p>
            )}
          </div>

          <div className="landing-form-footer">
            <button
              type="submit"
              disabled={!companyName.trim() || !scenarioText.trim()}
              className="landing-continue inline-flex items-center justify-center gap-2.5 rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed"
            >
              Continue
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
