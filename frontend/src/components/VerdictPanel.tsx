import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { StrategyVariant } from "../types/api";
import { assessVerdictReliability, effectiveVerdict, RELIABILITY_LABEL } from "../utils/verdictReliability";
import netflixVariance from "../data/evals/consistency_netflix.json";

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
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}`;
}

function ScoreCell({ label, value, tone, percent = false }: { label: string; value: number | null | undefined; tone?: string; percent?: boolean }) {
  return (
    <div className="py-2">
      <dt className="text-xs font-medium text-zinc-400">{label}</dt>
      <dd className={`mt-0.5 font-editorial text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl ${tone ?? "text-white"}`}>
        {percent && value != null ? `${value}%` : fmt(value)}
      </dd>
    </div>
  );
}

export function VerdictPanel() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const storeWinner = useMarketMirrorStore((s) => s.winner);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const storeConfirmation = useMarketMirrorStore((s) => s.confirmation);
  const optimizeFor = useMarketMirrorStore((s) => s.optimizeFor);
  const [objective, setObjective] = useState<Objective>(optimizeFor || "balanced");

  useEffect(() => {
    setObjective(optimizeFor || "balanced");
  }, [optimizeFor]);

  const winner = storeWinner || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  if (!winner || !winner.alignment) return null;

  const confirmation = compare?.confirmation ?? storeConfirmation;
  const reliability = assessVerdictReliability(compare, confirmation);
  const variance = compare?.run_variance_reference ?? netflixVariance;
  const cust = winner.alignment.customer_score;
  const inv = winner.alignment.investor_score;
  const hasBoth = cust != null && inv != null;
  const gap = hasBoth ? Math.abs(cust! - inv!) : null;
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
      <div className="flex flex-wrap items-center gap-2">
        <h3 data-testid="headline-verdict" className="mr-2 font-editorial text-3xl font-semibold tracking-tight text-white">
          {headline}
        </h3>
        <span data-testid="reliability-chip" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] ${statusTone}`}>
          <StatusIcon className="h-3.5 w-3.5" />
          {RELIABILITY_LABEL[reliability.status]}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 border-y border-white/10 py-1 sm:flex sm:flex-wrap sm:gap-x-9">
        <ScoreCell label="Combined score" value={winner.alignment.combined_alignment_score} />
        {cust != null && <ScoreCell label="Customer Score" value={cust} tone={cust < 0 ? "text-rose-300" : "text-emerald-300"} />}
        {inv != null && <ScoreCell label="Investor Score" value={inv} tone={inv < 0 ? "text-rose-300" : "text-sky-300"} />}
        {hasBoth && <ScoreCell label="Audience gap" value={gap} tone="text-zinc-200" />}
        <ScoreCell label="Coverage" value={winner.coverage_pct} percent />
      </dl>

      {oneSided && (
        <p className="border-l border-white/20 pl-3 text-sm text-zinc-300">
          <strong>Strategic trade-off:</strong> This option favors one audience over the other ({winner.alignment.quadrant}). Adjust your priority below to inspect alternatives.
        </p>
      )}

      <p className="max-w-4xl text-sm leading-relaxed text-zinc-300">{reliability.summary}</p>
      <p className="text-xs text-zinc-400">{variance.company} run-to-run SD {variance.std_alignment_score.toFixed(2)} points (n={variance.n_runs})</p>

      {hasBoth && picked && (
        <div data-testid="objective-selector" className="space-y-2 border-t border-white/10 pt-3">
          <div className="text-[11px] font-medium tracking-widest text-zinc-400 uppercase">Strategic Priority</div>
          <div className="flex flex-wrap gap-2">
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
          <p className="text-xs text-zinc-300" data-testid="objective-pick">
            Highest score for this priority: <strong className="text-white">{picked.label}</strong> — Customers {fmt(picked.alignment!.customer_score)}, Investors{" "}
            {fmt(picked.alignment!.investor_score)}
          </p>
        </div>
      )}
      <details className="border-t border-white/10 pt-3 text-xs text-zinc-300">
        <summary className="cursor-pointer font-semibold">Hypothesis, not a forecast</summary>
        <p className="mt-2 leading-relaxed">What would change the decision: a pricing pilot measuring retention, uptake, and contribution margin for the affected segments. The Netflix repeatability check is a separate benchmark, not an uncertainty estimate for this run.</p>
      </details>
    </section>
  );
}
