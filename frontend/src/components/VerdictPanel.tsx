import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { StrategyVariant } from "../types/api";
import { assessVerdictReliability, effectiveVerdict, RELIABILITY_LABEL } from "../utils/verdictReliability";
import netflixVariance from "../data/evals/consistency_netflix.json";
import { DecisionComparison } from "./DecisionComparison";
import { signedScore } from "./DecisionScoreBar";

type Objective = "balanced" | "retention" | "margin";

const OBJECTIVES: { id: Objective; label: string; hint: string }[] = [
  { id: "balanced", label: "Balanced", hint: "Highest combined alignment score" },
  { id: "retention", label: "Retention (Customers)", hint: "Highest customer score" },
  { id: "margin", label: "Margin (Investors)", hint: "Highest investor score" },
];

function scoreOf(v: StrategyVariant, objective: Objective): number {
  const a = v.alignment;
  if (!a) return -Infinity;
  if (objective === "retention") return a.customer_score ?? -Infinity;
  if (objective === "margin") return a.investor_score ?? -Infinity;
  return a.combined_alignment_score;
}

function fmt(n: number | null | undefined): string {
  return n == null ? "—" : signedScore(n, 1);
}

export function VerdictPanel() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const storeWinner = useMarketMirrorStore((s) => s.winner);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const storeConfirmation = useMarketMirrorStore((s) => s.confirmation);
  const optimizeFor = useMarketMirrorStore((s) => s.optimizeFor);
  const scenario = useMarketMirrorStore((s) => s.scenarioText);
  const [objective, setObjective] = useState<Objective>(optimizeFor || "balanced");

  useEffect(() => {
    setObjective(optimizeFor || "balanced");
  }, [optimizeFor]);

  const winner = storeWinner || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  if (!winner || !winner.alignment) return null;

  const confirmation = compare?.confirmation ?? storeConfirmation;
  const reliability = assessVerdictReliability(compare, confirmation);
  const variance = compare?.run_variance_reference ?? netflixVariance;
  const original = compare?.round_0 ?? variants.find((variant) => variant.round_num === 0) ?? (winner.round_num === 0 ? winner : null);
  const pairedLift = compare?.deltas.paired_delta;
  const hasBoth = winner.alignment.customer_score != null && winner.alignment.investor_score != null;
  const oneSided = winner.alignment.quadrant.includes("Risky");
  const headline = effectiveVerdict(winner.alignment.verdict, reliability.status, oneSided);

  const scored = variants.filter(
    (v) => v.alignment && v.alignment.customer_score != null && v.alignment.investor_score != null && v.constraint_status !== "violated"
  );
  const candidates = scored.some((v) => v.constraint_status === "satisfied") ? scored.filter((v) => v.constraint_status === "satisfied") : scored;
  const picked = candidates.length > 0 ? [...candidates].sort((a, b) => scoreOf(b, objective) - scoreOf(a, objective))[0] : null;

  const StatusIcon = reliability.status === "confirmed" ? CheckCircle2 : reliability.status === "inconclusive" ? AlertTriangle : HelpCircle;
  const statusTone =
    reliability.status === "confirmed"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
      : reliability.status === "inconclusive"
        ? "border-amber-500/50 bg-amber-500/10 text-amber-200"
        : "border-white/20 bg-white/5 text-zinc-200";

  return (
    <section data-testid="verdict-panel" className="space-y-3">
      <div className="decision-verdict">
        <div className="flex flex-wrap items-center gap-2">
        <h3 data-testid="headline-verdict" className="mr-1 font-editorial text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {headline}
        </h3>
        <span data-testid="reliability-chip" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] ${statusTone}`}>
          <StatusIcon className="h-3.5 w-3.5" />
          {RELIABILITY_LABEL[reliability.status]}
        </span>
        </div>
        {pairedLift != null && (
          <p className="decision-lift"><strong className="text-base font-semibold tabular-nums text-white">{fmt(pairedLift)} pts</strong><span>Paired lift</span></p>
        )}
      </div>
      <DecisionComparison original={original} preferred={winner} scenario={scenario} confirmed={reliability.status === "confirmed"} />
      <p className="text-xs leading-relaxed text-zinc-300">{reliability.summary}</p>
      <p className="text-xs text-zinc-400">Synthetic panel scores: −100 to +100, with zero at the midpoint.</p>
      {hasBoth && picked && (
        <details data-testid="objective-selector" className="report-disclosure">
          <summary>Compare by strategic priority</summary>
          {oneSided && <p className="mt-2 text-xs text-zinc-300">This option favors one audience over the other ({winner.alignment.quadrant}).</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {OBJECTIVES.map((o) => (
              <button
                key={o.id}
                type="button"
                title={o.hint}
                onClick={() => setObjective(o.id)}
                aria-pressed={objective === o.id}
                className={`rounded-full border px-3.5 py-1 text-[11px] transition ${
                  objective === o.id ? "border-white bg-white text-black" : "border-white/20 bg-black text-zinc-300 hover:border-white/50"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-300" data-testid="objective-pick">
            Highest score for this priority: <strong className="text-white">{picked.label}</strong> — Customers {fmt(picked.alignment!.customer_score)}, Investors{" "}
            {fmt(picked.alignment!.investor_score)}
          </p>
        </details>
      )}
      <details className="report-disclosure">
        <summary className="cursor-pointer font-semibold">Hypothesis, not a forecast</summary>
        <p className="mt-2 text-xs leading-relaxed">What would change the decision: a pricing pilot measuring retention, uptake, and contribution margin for the affected segments.</p>
        <p className="mt-1 text-xs text-zinc-400">{variance.company} run-to-run SD {variance.std_alignment_score.toFixed(2)} points (n={variance.n_runs}) · separate benchmark, not this run’s uncertainty.</p>
      </details>
    </section>
  );
}
