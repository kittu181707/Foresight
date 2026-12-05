import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { assessVerdictReliability, effectiveVerdict, RELIABILITY_LABEL } from "../utils/verdictReliability";
import { DecisionComparison } from "./DecisionComparison";

const STATUS_STYLES = {
  confirmed: { icon: CheckCircle2, tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" },
  inconclusive: { icon: AlertTriangle, tone: "border-amber-500/50 bg-amber-500/10 text-amber-200" },
  unconfirmed: { icon: HelpCircle, tone: "border-white/20 bg-white/5 text-zinc-200" },
};

export function VerdictPanel() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const storeWinner = useMarketMirrorStore((s) => s.winner);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const storeConfirmation = useMarketMirrorStore((s) => s.confirmation);
  const scenario = useMarketMirrorStore((s) => s.scenarioText);

  const winner = storeWinner || variants.find((variant) => variant.is_winner) || variants[variants.length - 1];
  if (!winner?.alignment) return null;

  const reliability = assessVerdictReliability(compare, compare?.confirmation ?? storeConfirmation);
  const original = compare?.round_0 ?? variants.find((variant) => variant.round_num === 0) ?? (winner.round_num === 0 ? winner : null);
  const headline = effectiveVerdict(winner.alignment.verdict, reliability.status, winner.alignment.quadrant.includes("Risky"));
  const { icon: StatusIcon, tone } = STATUS_STYLES[reliability.status];

  return (
    <section data-testid="verdict-panel" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 data-testid="headline-verdict" className="mr-1 font-editorial text-2xl font-semibold tracking-tight text-white sm:text-3xl">{headline}</h3>
        <span data-testid="reliability-chip" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] ${tone}`}>
          <StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />
          {RELIABILITY_LABEL[reliability.status]}
        </span>
      </div>
      <DecisionComparison original={original} preferred={winner} scenario={scenario} confirmed={reliability.status === "confirmed"} />
      <p className="text-xs leading-relaxed text-zinc-300">{reliability.summary}</p>
    </section>
  );
}
