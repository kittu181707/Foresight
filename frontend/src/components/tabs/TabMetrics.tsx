import { TrendingUp, Users } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import type { AlignmentScore, PanelMetrics, Persona } from "../../types/api";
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

  const scale = (value: number) => 48 - Math.max(-100, Math.min(value, 100)) * 0.36;
  const labels = series.map(({ name, before, after }) => `${name}: ${signedScore(before, 1)} to ${signedScore(after, 1)}`);
  return (
    <div className="report-score-trend">
      <svg viewBox="0 0 440 106" role="img" aria-label={`Score changes from original to selected. ${labels.join("; ")}`}>
        {[{ y: 12, text: "+100" }, { y: 48, text: "0" }, { y: 84, text: "−100" }].map(({ y, text }) => (
          <g key={text} aria-hidden="true">
            <line x1="39" x2="427" y1={y} y2={y} stroke={text === "0" ? "#686d78" : "#32363d"} strokeDasharray={text === "0" ? undefined : "3 4"} />
            <text x="33" y={y + 3} textAnchor="end" className="decision-chart-tick">{text}</text>
          </g>
        ))}
        {series.map(({ name, color, before, after }) => (
          <g key={name}>
            <title>{name}: {signedScore(before, 1)} to {signedScore(after, 1)}</title>
            <line x1="64" x2="402" y1={scale(before)} y2={scale(after)} stroke={color} strokeWidth="2" />
            <circle cx="64" cy={scale(before)} r="3.5" fill={color} />
            <circle cx="402" cy={scale(after)} r="3.5" fill={color} />
          </g>
        ))}
        <text x="64" y="101" textAnchor="middle" className="decision-chart-label" aria-hidden="true">Original</text>
        <text x="402" y="101" textAnchor="middle" className="decision-chart-label" aria-hidden="true">Selected</text>
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300">
        {series.map(({ name, color }) => (
          <li key={name} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />{name}</li>
        ))}
      </ul>
    </div>
  );
}

function PersonaRoster({ personas }: { personas: Persona[] }) {
  if (!personas.length) return null;
  return (
    <section aria-labelledby="persona-roster-title" className="border-t border-white/10 pt-3">
      <h3 id="persona-roster-title" className="font-editorial text-lg font-semibold text-white">Simulated personas <span className="ml-1 text-sm text-zinc-400">· {personas.length}</span></h3>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        {personas.map((persona) => (
          <li key={persona.id} className="min-w-0 border-b border-white/10 pb-2">
            <p className="text-sm font-medium text-zinc-100 [overflow-wrap:anywhere]">{persona.name}</p>
            <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]">{persona.archetype_name} · {persona.panel_type === "investor" ? "Investor" : "Customer"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TabMetrics() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const personas = useMarketMirrorStore((s) => s.personas);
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
      <div className="grid items-start gap-4 border-t border-white/10 pt-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-5">
        <section aria-labelledby="score-change-title" className="min-w-0">
          <h3 id="score-change-title" className="font-editorial text-lg font-semibold text-white">How the scores changed</h3>
          {winner.round_num === 0 || winner.id === original?.id ? (
            <p className="mt-1 text-sm text-zinc-400">The original decision was retained. There is no separate revision to compare.</p>
          ) : <ScoreChangeChart original={original?.alignment ?? null} preferred={winner.alignment} />}
        </section>
        <div className="min-w-0 border-t border-white/10 pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-5">
          <StrategyTradeOffs variants={variants} winnerId={winner.id} />
        </div>
      </div>
      <StrengthOfEvidence winner={winner} />
      <PersonaRoster personas={personas} />
    </div>
  );
}
