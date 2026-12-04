import { useState } from "react";
import { ArrowLeft, ArrowRight, Layers, PencilLine, TrendingUp, Users } from "lucide-react";
import type { DecisionResearchPreview, FinancialBaseline, SimulationMode } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { ResearchPreview } from "./ResearchPreview";

export const PERSPECTIVES = {
  dual: {
    title: "Investors vs Customers",
    description: "Compare willingness to pay with margin and growth expectations.",
    running: "Comparing investor and customer reactions",
    icon: Layers,
  },
  customer: {
    title: "Only Customer Demand",
    description: "Test adoption, price sensitivity, and retention.",
    running: "Testing customer demand",
    icon: Users,
  },
  investor: {
    title: "Only Investor Sentiment",
    description: "Test how investors weigh margin, growth, and risk.",
    running: "Evaluating investor sentiment",
    icon: TrendingUp,
  },
} satisfies Record<SimulationMode, { title: string; description: string; running: string; icon: typeof Layers }>;

function StockQuote({ baseline }: { baseline: FinancialBaseline | null }) {
  if (baseline?.current_price == null) return null;
  const amount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signedAmount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const change = baseline.prior_close_change;
  const changePct = baseline.prior_close_change_pct;

  return (
    <div className="setup-quote">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl">{amount.format(baseline.current_price)}</span>
        <span className="text-xs font-medium text-zinc-400">{baseline.currency || "USD"}</span>
        {change != null && (
          <span className={`text-sm font-semibold tabular-nums ${change < 0 ? "text-rose-300" : change > 0 ? "text-emerald-300" : "text-zinc-300"}`}>
            {signedAmount.format(change)}{changePct != null && ` (${signedAmount.format(changePct)}%)`}
          </span>
        )}
      </div>
      <p className="text-xs text-zinc-400">
        {baseline.quote_date ? `Daily close · ${baseline.quote_date}` : "Last available stock price"}
        {change != null && " · vs. prior close"}
        {" · Yahoo Finance"}
      </p>
    </div>
  );
}

export function DecisionSetup({ companyName, ticker, logoUrl, scenario, preview, error, draftGuardrail, onEdit, onRefresh, onStart }: {
  companyName: string;
  ticker: string | null;
  logoUrl: string | null;
  scenario: string;
  preview: DecisionResearchPreview | null;
  error: string;
  draftGuardrail: string;
  onEdit: () => void;
  onRefresh: () => void;
  onStart: (mode: SimulationMode, guardrail: string) => void;
}) {
  const [selected, setSelected] = useState<SimulationMode | null>(null);
  const [guardrail, setGuardrail] = useState(draftGuardrail);
  const baseline = preview?.financial_baseline ?? null;

  return (
    <div data-testid="lens-selector-panel" className={`decision-setup${selected ? " decision-setup--guardrail" : ""}`}>
      <header className="setup-company flex flex-col gap-2 border-b border-white/10">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="xl" />
            <div className="min-w-0">
              <h2 className="truncate font-editorial text-xl font-semibold text-white sm:text-3xl" title={companyName}>{companyName}</h2>
              <p className="text-xs text-zinc-400">
                {ticker || "Unlisted company"}{baseline?.exchange && ` · ${baseline.exchange}`}
              </p>
            </div>
          </div>
          <button type="button" onClick={onEdit} className="review-action shrink-0"><PencilLine aria-hidden="true" size={14} /> Edit</button>
        </div>
        {!selected && <StockQuote baseline={baseline} />}
        <p className="truncate text-xs text-zinc-300" title={scenario}>{scenario}</p>
      </header>

      {selected ? (
        <section aria-labelledby="guardrail-title" className="setup-guardrail">
          <div className="finova-card rounded-2xl p-4 sm:p-6">
            <p className="text-xs font-semibold text-zinc-400">{PERSPECTIVES[selected].title}</p>
            <h3 id="guardrail-title" className="mt-1 font-editorial text-2xl font-semibold text-white">Optional guardrail</h3>
            <form onSubmit={(event) => {
              event.preventDefault();
              if (guardrail.trim()) onStart(selected, guardrail.trim());
            }}>
              <label htmlFor="analysis-guardrail" className="mt-3 block text-sm text-zinc-300">What must the revised strategy preserve?</label>
              <input id="analysis-guardrail" autoFocus maxLength={500} value={guardrail} onChange={(event) => setGuardrail(event.target.value)}
                placeholder="e.g. Keep the free tier available" className="mt-2 w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-base text-white" />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => setSelected(null)} className="review-action"><ArrowLeft aria-hidden="true" size={14} /> Back</button>
                <div className="flex flex-wrap gap-2">
                  {!guardrail.trim() && <button type="button" onClick={() => onStart(selected, "")} className="review-action">Skip</button>}
                  <button type="submit" disabled={!guardrail.trim()} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40">
                    Continue <ArrowRight aria-hidden="true" size={14} />
                  </button>
                </div>
              </div>
            </form>
          </div>
        </section>
      ) : (
        <>
          <ResearchPreview preview={preview} error={error} onRetry={onRefresh} />
          <section aria-labelledby="perspective-title" className="setup-perspectives">
            <h3 id="perspective-title" className="font-editorial text-xl font-semibold tracking-tight text-white sm:text-2xl">Choose your analysis perspective</h3>
            <div className="setup-lens-grid">
              {(Object.keys(PERSPECTIVES) as SimulationMode[]).map((mode) => {
                const { icon: Icon, title, description } = PERSPECTIVES[mode];
                return (
                  <article key={mode} className="finova-card setup-lens rounded-2xl">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-white"><Icon aria-hidden="true" size={17} className="shrink-0 text-zinc-300" />{title}</h4>
                    <p className="setup-lens-description text-xs leading-relaxed text-zinc-400">{description}</p>
                    <button type="button" aria-label={`Analyze now: ${title}`} onClick={() => setSelected(mode)} className="setup-analyze inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-white hover:underline">
                      Analyze now <ArrowRight aria-hidden="true" size={14} />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
