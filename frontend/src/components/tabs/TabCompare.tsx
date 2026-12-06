import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import type { StrategyVariant } from "../../types/api";
import { plainReportText } from "../../utils/reportLanguage";
import { DecisionScoreBar, scoreColor, signedScore as signed } from "../DecisionScoreBar";

export function StrategyTradeOffs({ variants, winnerId }: { variants: StrategyVariant[]; winnerId: string }) {
  return (
    <section aria-labelledby="strategy-trade-offs-title">
      <h3 id="strategy-trade-offs-title" className="font-editorial text-lg font-semibold">Strategy trade-offs</h3>
      <ul aria-label="Scores for each evaluated strategy" className="mt-2 divide-y divide-white/10 border-y border-white/10">
        {variants.map((variant) => {
          const alignment = variant.alignment;
          if (!alignment) return null;
          return (
            <li key={variant.id} className="space-y-1.5 py-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase text-zinc-400">
                    {variant.round_num === 0 ? "Original" : `Round ${variant.round_num}`}{variant.id === winnerId ? " · Selected" : ""}
                  </p>
                  <h4 className="text-sm font-semibold [overflow-wrap:anywhere]">{plainReportText(variant.label)}</h4>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-editorial text-lg font-semibold tabular-nums" style={{ color: scoreColor(alignment.combined_alignment_score) }}>{signed(alignment.combined_alignment_score)}</p>
                  <p className="text-[11px] text-zinc-400">Combined</p>
                </div>
              </div>
              {alignment.customer_score != null && <DecisionScoreBar label="Customer" value={alignment.customer_score} />}
              {alignment.investor_score != null && <DecisionScoreBar label="Investor" value={alignment.investor_score} />}
              <details className="text-xs text-zinc-300">
                <summary>Read strategy</summary>
                <p className="mt-1 text-sm [overflow-wrap:anywhere]">{plainReportText(variant.strategy_text)}</p>
                <p className="mt-1 text-zinc-400">{variant.coverage_pct}% coverage{variant.constraint_note && ` · ${plainReportText(variant.constraint_note)}`}</p>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StrengthOfEvidence({ winner }: { winner: StrategyVariant }) {
  const compare = useMarketMirrorStore((s) => s.compareData);
  const confirmation = useMarketMirrorStore((s) => s.confirmation);
  const constraintWarning = useMarketMirrorStore((s) => s.constraintWarning);
  const deltas = compare?.deltas;
  const pairedLift = deltas?.paired_delta;
  const interval = deltas?.paired_ci_low != null && deltas.paired_ci_high != null
    ? `[${signed(deltas.paired_ci_low)}, ${signed(deltas.paired_ci_high)}]` : null;
  const repeat = compare?.confirmation ?? confirmation;

  return (
    <section className="border-t border-white/10 pt-3">
      <h3 className="font-editorial text-lg font-semibold">Strength of evidence</h3>
      <dl className={`mt-3 grid gap-3 ${pairedLift == null ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {pairedLift != null && (
          <div>
            <dt className="text-xs text-zinc-400">Paired lift</dt>
            <dd className="mt-1 font-editorial text-2xl font-semibold tabular-nums">{signed(pairedLift)} points</dd>
            {interval && <dd className="mt-1 text-xs text-zinc-400">95% synthetic interval {interval} · n={deltas?.paired_n}</dd>}
          </div>
        )}
        <div>
          <dt className="text-xs text-zinc-400">Repeat check</dt>
          <dd className="mt-1 text-sm">{winner.round_num === 0 ? "No revised strategy to confirm" : repeat ? (repeat.confirmed ? "Passed" : "Did not pass") : "Not performed"}</dd>
          {winner.round_num > 0 && repeat?.repeat_delta != null && <dd className="mt-1 text-xs text-zinc-400">Second-pass lift {signed(repeat.repeat_delta)} points</dd>}
        </div>
        <div>
          <dt className="text-xs text-zinc-400">Constraint and audit</dt>
          <dd className="mt-1 text-sm">{constraintWarning ? plainReportText(constraintWarning) : winner.audit_unresolved ? "Skeptic flags remain open" : `Constraint ${winner.constraint_status}`}</dd>
        </div>
      </dl>
    </section>
  );
}
