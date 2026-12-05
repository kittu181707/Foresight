import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp, Users } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import type { AlignmentScore, PanelMetrics, Persona, PersonaReaction, SentimentLabel } from "../../types/api";
import { signedScore } from "../DecisionScoreBar";
import { StrategyTradeOffs, StrengthOfEvidence } from "./TabCompare";

function AudiencePanel({ metrics }: { metrics: PanelMetrics }) {
  const investor = metrics.panel_type === "investor";
  const Icon = investor ? TrendingUp : Users;
  return (
    <article className="report-audience-panel" aria-label={investor ? "Wall Street" : "Main Street"}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h4 className="flex items-center gap-2 font-editorial text-base font-semibold text-white sm:text-lg">
          <Icon aria-hidden="true" size={17} className={investor ? "text-sky-300" : "text-emerald-300"} />
          {investor ? "Wall Street" : "Main Street"}
        </h4>
        <span className="text-xs text-zinc-400">{metrics.sample_size} simulated {investor ? "investors" : "customers"}</span>
      </div>
      <dl className="mt-2 grid gap-x-3 gap-y-2 border-t border-white/10 pt-2 sm:grid-cols-3">
        {[
          { label: "NPS-style score", value: signedScore(metrics.nps_style_score, 1), color: "text-white" },
          { label: investor ? "Buying intent" : "Adoption intent", value: `${metrics.adopt_or_buy_pct}%`, color: "text-emerald-300" },
          { label: investor ? "Selling risk" : "Churn risk", value: `${metrics.churn_or_sell_risk_pct}%`, color: "text-rose-300" },
        ].map(({ label, value, color }) => (
          <div key={label}>
            <dt className="text-xs text-zinc-400">{label}</dt>
            <dd className={`font-editorial text-xl font-semibold tabular-nums sm:text-2xl ${color}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

const SERIES = [
  { key: "combined_alignment_score", name: "Combined", color: "#d4dbe8" },
  { key: "customer_score", name: "Customers", color: "#63d6b0" },
  { key: "investor_score", name: "Investors", color: "#76bafa" },
] as const;

function ScoreChangeChart({ original, preferred }: { original: AlignmentScore | null; preferred: AlignmentScore | null }) {
  const series = SERIES.flatMap(({ key, name, color }) => {
    const before = original?.[key];
    const after = preferred?.[key];
    return before == null || after == null ? [] : [{ name, color, before, after }];
  });
  if (!series.length) return <p className="mt-1 text-sm text-zinc-400">There are no scores available for both decisions.</p>;

  const position = (value: number) => (Math.max(-100, Math.min(value, 100)) + 100) / 2;
  const labels = series.map(({ name, before, after }) => `${name}: ${signedScore(before, 1)} to ${signedScore(after, 1)} (${signedScore(after - before, 1)} points)`);
  return (
    <div className="report-score-movement" role="img" aria-label={`Score changes from original to selected. ${labels.join("; ")}`}>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300" aria-hidden="true">
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full border border-zinc-300" /> Original</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-zinc-200" /> Selected</span>
      </div>
      <div className="report-movement-rows" aria-hidden="true">
        {series.map(({ name, color, before, after }) => {
          const delta = Number((after - before).toFixed(1));
          const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
          const tone = delta > 0 ? "text-emerald-300" : delta < 0 ? "text-rose-300" : "text-zinc-400";
          return (
            <div className="report-movement-row" key={name}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-zinc-100">{name}</p>
                <p className={`inline-flex items-center gap-1 text-sm font-semibold tabular-nums ${tone}`}><Icon size={14} /> {signedScore(delta, 1)} pts</p>
              </div>
              <div className="report-movement-track" style={{ color }}>
                <span className="report-movement-line" style={{ left: `${Math.min(position(before), position(after))}%`, width: `${Math.abs(position(after) - position(before))}%` }} />
                <span className="report-movement-dot report-movement-dot--original" style={{ left: `${position(before)}%` }} />
                <span className="report-movement-dot report-movement-dot--selected" style={{ left: `${position(after)}%` }} />
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 text-xs tabular-nums text-zinc-400">
                <span>Original <b className="font-medium text-zinc-200">{signedScore(before, 1)}</b></span>
                <span>Selected <b className="font-medium text-zinc-200">{signedScore(after, 1)}</b></span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="report-movement-axis" aria-hidden="true"><span>−100</span><span>0</span><span>+100</span></div>
    </div>
  );
}

const SENTIMENT = {
  positive: { label: "Positive", style: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" },
  negative: { label: "Negative", style: "border-rose-500/30 bg-rose-500/10 text-rose-200" },
  neutral: { label: "Neutral", style: "border-zinc-500/40 bg-white/5 text-zinc-200" },
} satisfies Record<SentimentLabel, { label: string; style: string }>;

function PersonaRoster({ personas, reactions }: { personas: Persona[]; reactions: PersonaReaction[] }) {
  if (!personas.length) return null;
  const byPersona = new Map(reactions.map((reaction) => [reaction.persona_id, reaction]));
  return (
    <section aria-labelledby="persona-roster-title" className="border-t border-white/10 pt-3">
      <h3 id="persona-roster-title" className="font-editorial text-lg font-semibold text-white">Simulated personas <span className="ml-1 text-sm text-zinc-400">· {personas.length}</span></h3>
      <p className="mt-1 text-xs text-zinc-400">Recorded reactions to the selected decision.</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {personas.map((persona) => {
          const reaction = byPersona.get(persona.id);
          const sentiment = reaction && SENTIMENT[reaction.sentiment_label];
          return (
            <li key={persona.id} className="report-persona-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-zinc-100 [overflow-wrap:anywhere]">{persona.name}</h4>
                  <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]">{persona.archetype_name} · {persona.panel_type === "investor" ? "Investor" : "Customer"}</p>
                </div>
                {sentiment && <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${sentiment.style}`}>{sentiment.label}</span>}
              </div>
              {reaction?.reasoning ? <p className="mt-2 border-t border-white/10 pt-2 text-sm leading-relaxed text-zinc-300 [overflow-wrap:anywhere]">“{reaction.reasoning}”</p>
                : <p className="mt-2 text-xs text-zinc-400">No opinion was recorded for this decision.</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function TabMetrics() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const personas = useMarketMirrorStore((s) => s.personas);
  const reactions = useMarketMirrorStore((s) => s.reactions);
  const winner = useMarketMirrorStore((s) => s.winner) ?? variants.find((variant) => variant.is_winner) ?? variants[variants.length - 1];
  const compare = useMarketMirrorStore((s) => s.compareData);
  const original = compare?.round_0 ?? variants.find((variant) => variant.round_num === 0);
  if (!winner) return <p className="text-sm text-zinc-400">Strategy comparison appears after scoring.</p>;

  const audiences = [winner.investor_metrics, winner.customer_metrics].filter((metrics): metrics is PanelMetrics => !!metrics && metrics.sample_size > 0);
  return (
    <div className="space-y-4">
      {audiences.length > 0 && (
        <section aria-labelledby="audience-response-title">
          <h3 id="audience-response-title" className="font-editorial text-lg font-semibold text-white">Audience response</h3>
          <div className={`mt-2 grid gap-3 ${audiences.length > 1 ? "grid-cols-2" : ""}`}>
            {audiences.map((metrics) => <AudiencePanel key={metrics.panel_type} metrics={metrics} />)}
          </div>
        </section>
      )}
      <div className="report-analysis-grid">
        <section aria-labelledby="score-change-title" className="report-analysis-panel">
          <h3 id="score-change-title" className="font-editorial text-lg font-semibold text-white">How the scores changed</h3>
          {winner.round_num === 0 || winner.id === original?.id ? (
            <p className="mt-1 text-sm text-zinc-400">The original decision was retained. There is no separate revision to compare.</p>
          ) : <ScoreChangeChart original={original?.alignment ?? null} preferred={winner.alignment} />}
        </section>
        <div className="report-analysis-panel">
          <StrategyTradeOffs variants={variants} winnerId={winner.id} />
        </div>
      </div>
      <StrengthOfEvidence winner={winner} />
      <PersonaRoster personas={personas} reactions={reactions} />
    </div>
  );
}
