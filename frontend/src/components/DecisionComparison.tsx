import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { StrategyVariant } from "../types/api";
import { DecisionScoreBar, signedScore } from "./DecisionScoreBar";

function DecisionSignals({ variant, benefit }: { variant: StrategyVariant | null; benefit: boolean }) {
  const themes = (variant?.themes ?? [])
    .filter((theme) => benefit ? theme.avg_sentiment > 0 : theme.avg_sentiment < 0)
    .sort((left, right) => right.share_pct - left.share_pct)
    .slice(0, 2);
  const panels = [variant?.customer_metrics, variant?.investor_metrics];
  const metrics = panels.flatMap((metrics) => {
    if (!metrics || metrics.sample_size <= 0) return [];
    const percent = benefit ? metrics.adopt_or_buy_pct : metrics.churn_or_sell_risk_pct;
    if (!Number.isFinite(percent) || percent <= 0) return [];
    const audience = metrics.panel_type === "customer" ? "customers" : "investors";
    const action = metrics.panel_type === "customer"
      ? benefit ? "signaled adoption" : "signaled churn risk"
      : benefit ? "signaled buying intent" : "signaled selling risk";
    return [`${Number(percent.toFixed(1))}% of simulated ${audience} ${action}.`];
  });
  const Icon = benefit ? ArrowUpRight : ArrowDownRight;

  return (
    <section className={`decision-signals ${benefit ? "decision-signals--positive" : "decision-signals--risk"}`}>
      <h4 className="flex items-center gap-1.5 text-sm font-semibold"><Icon aria-hidden="true" size={15} />{benefit ? "Benefits" : "Drawbacks"}</h4>
      {themes.length > 0 ? (
        <ul className="mt-1.5 space-y-1.5">
          {themes.map((theme) => (
            <li key={`${theme.panel_type}-${theme.cluster_id}`}>
              <p className="text-sm font-medium">{theme.label} <span className="decision-panel-muted ml-1 text-xs capitalize">{theme.panel_type}</span></p>
              {theme.representative_quote && <p className="decision-panel-muted mt-0.5 text-xs leading-relaxed">“{theme.representative_quote}”</p>}
            </li>
          ))}
        </ul>
      ) : metrics.length > 0 ? (
        <ul className="decision-panel-muted mt-1.5 space-y-1 text-xs leading-relaxed">
          {metrics.map((metric) => <li key={metric}>{metric}</li>)}
        </ul>
      ) : (
        <p className="decision-panel-muted mt-1.5 text-xs leading-relaxed">{benefit ? "No benefit signal recorded." : "No drawback signal recorded."}</p>
      )}
    </section>
  );
}

function DecisionPanel({ variant, description, preferred, retained, confirmed }: {
  variant: StrategyVariant | null;
  description: string;
  preferred?: boolean;
  retained?: boolean;
  confirmed?: boolean;
}) {
  const title = preferred ? "Preferred decision" : "Current decision";
  const score = variant?.alignment;
  const label = preferred
    ? retained ? "Original strategy retained" : variant?.label
    : "Original proposal";

  return (
    <article data-testid={preferred ? "winning-strategy-card" : "current-strategy-card"}
      className={`decision-panel${preferred ? " decision-panel--preferred" : ""}`} aria-label={title}>
      <header className="decision-panel-header">
        <p className="decision-panel-kicker">{title}</p>
        <h3 className="font-editorial text-xl font-semibold tracking-tight">{label}</h3>
        <p className="decision-panel-muted mt-1 text-sm leading-relaxed">{description}</p>
        {preferred && !retained && !confirmed && <p className="decision-panel-muted mt-1 text-xs">Model-selected candidate · not confirmed</p>}
      </header>
      <section className="decision-outcome" aria-label={`${title} simulated scores`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <strong className="font-editorial text-2xl font-semibold tracking-tight tabular-nums">{score ? signedScore(score.combined_alignment_score, 1) : "—"}</strong>
            <span className="decision-panel-muted text-xs">Combined score</span>
          </div>
          {variant?.coverage_pct != null && <span className="decision-coverage">{variant.coverage_pct}% coverage</span>}
        </div>
        {score ? (
          <div className="mt-1 space-y-1">
            {score.customer_score != null && <DecisionScoreBar label="Customers" value={score.customer_score} color="bg-emerald-600" />}
            {score.investor_score != null && <DecisionScoreBar label="Investors" value={score.investor_score} color="bg-sky-600" />}
          </div>
        ) : <p className="decision-panel-muted mt-1 text-xs">No score was recorded for this strategy.</p>}
      </section>
      {retained ? (
        <p className="decision-panel-muted flex items-start gap-2 text-sm"><Minus aria-hidden="true" size={16} /> The simulation selected the original proposal, so there is no separate preferred revision to compare.</p>
      ) : (
        <div className="decision-tradeoffs">
          <DecisionSignals variant={variant} benefit />
          <DecisionSignals variant={variant} benefit={false} />
        </div>
      )}
    </article>
  );
}

export function DecisionComparison({ original, preferred, scenario, confirmed }: {
  original: StrategyVariant | null;
  preferred: StrategyVariant;
  scenario: string;
  confirmed: boolean;
}) {
  const retained = preferred.round_num === 0 || preferred.id === original?.id;
  return (
    <div className="decision-comparison">
      <DecisionPanel variant={original} description={original?.strategy_text || scenario} />
      <DecisionPanel variant={preferred} description={retained ? "No revised strategy was selected." : preferred.strategy_text} preferred retained={retained} confirmed={confirmed} />
    </div>
  );
}
