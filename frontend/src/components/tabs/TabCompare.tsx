import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { runLiveSimulation } from "../../api/liveRunner";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

function signed(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const halfWidth = Math.min(Math.abs(value), 100) / 2;
  return (
    <div className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-xs">
      <span className="text-zinc-400">{label}</span>
      <div aria-hidden="true" className="relative h-2 rounded-full bg-white/5">
        <div className="absolute left-1/2 h-full border-l border-zinc-500" />
        <div className={`absolute h-full rounded-full ${color}`} style={{ left: `${value >= 0 ? 50 : 50 - halfWidth}%`, width: `${halfWidth}%` }} />
      </div>
      <span className="text-right font-mono text-zinc-100">{signed(value)}</span>
    </div>
  );
}

export function TabCompare() {
  const { variants, winner, compareData, confirmation, lastRequest, constraintWarning, geminiKey, groqKey, compatKey } = useMarketMirrorStore();
  const [resimulating, setResimulating] = useState(false);

  if (!winner) return <p className="finova-card rounded-2xl p-6 text-sm text-zinc-400">Strategy comparison appears after scoring.</p>;

  const deltas = compareData?.deltas;
  const interval = deltas?.paired_ci_low != null && deltas.paired_ci_high != null
    ? `[${signed(deltas.paired_ci_low)}, ${signed(deltas.paired_ci_high)}]` : null;
  const repeat = compareData?.confirmation ?? confirmation;

  async function resimulate() {
    if (!lastRequest || !winner) return;
    setResimulating(true);
    try {
      await runLiveSimulation({ ...lastRequest, scenario_text: winner.strategy_text }, { geminiKey, groqKey, compatKey });
    } finally {
      setResimulating(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="finova-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="font-editorial text-xl">Strategy trade-offs</h3>
            <p className="mt-1 text-sm text-zinc-400">Each bar runs from −100 to +100. The midpoint is zero.</p>
          </div>
          {lastRequest && <button type="button" onClick={resimulate} disabled={resimulating} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-xs hover:border-white/50 disabled:opacity-50"><RotateCcw size={14} /> Run selected strategy again</button>}
        </div>
        <ul aria-label="Scores for each evaluated strategy" className="mt-4 grid gap-3 lg:grid-cols-2">
          {variants.filter((variant) => variant.alignment).map((variant) => {
            const alignment = variant.alignment!;
            const selected = variant.id === winner.id;
            return (
              <li key={variant.id} className={`space-y-2 rounded-xl border p-4 ${selected ? "border-sky-400/40 bg-sky-500/5" : "border-white/10 bg-black/60"}`}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{[variant.round_num === 0 ? "Original" : `Round ${variant.round_num}`, selected ? "Selected" : "Candidate"].join(" · ")}</p>
                <h4 className="text-sm font-semibold">{variant.label}</h4>
                {alignment.customer_score != null && <ScoreBar label="Customer" value={alignment.customer_score} color="bg-emerald-300" />}
                {alignment.investor_score != null && <ScoreBar label="Investor" value={alignment.investor_score} color="bg-sky-300" />}
                <p className="text-xs text-zinc-400">Combined {signed(alignment.combined_alignment_score)} · Coverage {variant.coverage_pct}% · Constraint {variant.constraint_status}</p>
                <details className="border-t border-white/10 pt-2 text-xs text-zinc-300">
                  <summary className="cursor-pointer">Read strategy</summary>
                  <p className="mt-2">{variant.strategy_text}</p>
                  {variant.constraint_note && <p className="mt-1 text-zinc-400">{variant.constraint_note}</p>}
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="finova-card rounded-2xl p-5">
        <h3 className="font-editorial text-xl">Strength of evidence</h3>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black p-3">
            <dt className="text-xs text-zinc-400">Paired lift</dt>
            <dd className="mt-1 font-mono text-sm">{deltas?.paired_delta == null ? "Not available" : `${signed(deltas.paired_delta)} points`}</dd>
            <p className="mt-1 text-xs text-zinc-400">{interval ? `95% synthetic interval ${interval} · n=${deltas?.paired_n}` : "No paired bootstrap was reported."}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black p-3">
            <dt className="text-xs text-zinc-400">Repeat check</dt>
            <dd className="mt-1 text-sm">{winner.round_num === 0 ? "No revised strategy to confirm" : repeat ? (repeat.confirmed ? "Passed" : "Did not pass") : "Not performed"}</dd>
            {winner.round_num > 0 && repeat?.repeat_delta != null && <p className="mt-1 text-xs text-zinc-400">Second-pass lift {signed(repeat.repeat_delta)} points</p>}
          </div>
          <div className="rounded-xl border border-white/10 bg-black p-3">
            <dt className="text-xs text-zinc-400">Constraint and audit</dt>
            <dd className="mt-1 text-sm">{constraintWarning || (winner.audit_unresolved ? "Skeptic flags remain open" : `Constraint ${winner.constraint_status}`)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
