import { ArrowRight, Layers, TrendingUp, Users } from "lucide-react";
import type { DecisionResearchPreview, FinancialBaseline, SimulationMode } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { ResearchPreview, ResearchSource, sourceHref } from "./ResearchPreview";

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

function StockQuote({ baseline, href }: { baseline: FinancialBaseline | null; href: string | null }) {
  if (baseline?.current_price == null || !href) return null;
  const amount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signedAmount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const change = baseline.prior_close_change;
  const changePct = baseline.prior_close_change_pct;

  return (
    <div className="setup-quote">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-editorial text-lg font-semibold tracking-tight text-white sm:text-2xl">{amount.format(baseline.current_price)}</span>
        <span className="text-xs font-medium text-zinc-400">{baseline.currency}</span>
        {change != null && (
          <span className={`text-sm font-semibold tabular-nums ${change < 0 ? "text-rose-300" : change > 0 ? "text-emerald-300" : "text-zinc-300"}`}>
            {signedAmount.format(change)}{changePct != null && ` (${signedAmount.format(changePct)}%)`}
          </span>
        )}
        <ResearchSource href={href} label="Share price and daily change" />
      </div>
    </div>
  );
}

export function DecisionSetup({ companyName, ticker, logoUrl, preview, error, onRefresh, onStart }: {
  companyName: string;
  ticker: string | null;
  logoUrl: string | null;
  preview: DecisionResearchPreview | null;
  error: string;
  onRefresh: () => void;
  onStart: (mode: SimulationMode) => void;
}) {
  const baseline = preview?.financial_baseline ?? null;
  const marketHref = baseline?.data_citations?.map((citation) => sourceHref(citation.url)).find(Boolean) ?? null;

  return (
    <div data-testid="lens-selector-panel" className="decision-setup">
      <header className="setup-company flex flex-col gap-2 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="md" />
            <div className="min-w-0">
              <h2 className="truncate font-editorial text-base font-semibold text-white sm:text-xl" title={companyName}>{companyName}</h2>
              <p className="text-xs text-zinc-400">
                {ticker || "No ticker selected"}{marketHref && baseline?.exchange && <> · {baseline.exchange}<ResearchSource href={marketHref} label="Listing exchange" /></>}
              </p>
            </div>
          </div>
          <StockQuote baseline={baseline} href={marketHref} />
        </div>
      </header>

      <ResearchPreview preview={preview} error={error} onRetry={onRefresh} />
      <section aria-labelledby="perspective-title" className="setup-perspectives">
        <h3 id="perspective-title" className="font-editorial text-xl font-semibold tracking-tight text-white sm:text-2xl">Choose your analysis perspective</h3>
        <div className="setup-lens-grid">
          {(Object.keys(PERSPECTIVES) as SimulationMode[]).map((mode) => {
            const { icon: Icon, title, description } = PERSPECTIVES[mode];
            return (
              <article key={mode} className="finova-card setup-lens rounded-2xl">
                <h4 className="setup-lens-title flex items-center gap-2 font-semibold text-white"><Icon aria-hidden="true" size={19} className="shrink-0 text-zinc-300" />{title}</h4>
                <p className="setup-lens-description leading-relaxed text-zinc-300">{description}</p>
                <button type="button" aria-label={`Analyze now: ${title}`} onClick={() => onStart(mode)} className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-semibold text-white hover:underline">
                  Analyze now <ArrowRight aria-hidden="true" size={14} />
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
