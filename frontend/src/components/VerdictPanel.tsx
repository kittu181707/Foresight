import { CheckCircle2 } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { plainReportText } from "../utils/reportLanguage";
import { assessVerdictReliability, effectiveVerdict, RELIABILITY_LABEL } from "../utils/verdictReliability";
import { DecisionComparison } from "./DecisionComparison";
import { ReportEvidence } from "./ReportEvidence";

export function VerdictPanel() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const storeWinner = useMarketMirrorStore((s) => s.winner);
  const compare = useMarketMirrorStore((s) => s.compareData);
  const storeConfirmation = useMarketMirrorStore((s) => s.confirmation);
  const scenario = useMarketMirrorStore((s) => s.scenarioText);

  const winner = storeWinner || variants.find((variant) => variant.is_winner) || variants[variants.length - 1];
  if (!winner?.alignment) return null;

  const repeat = compare?.confirmation ?? storeConfirmation;
  const reliability = assessVerdictReliability(compare, repeat);
  const original = compare?.round_0 ?? variants.find((variant) => variant.round_num === 0) ?? (winner.round_num === 0 ? winner : null);
  const headline = effectiveVerdict(winner.alignment.verdict, reliability.status, winner.alignment.quadrant.includes("Risky"));
  const confirmed = reliability.status === "confirmed";
  const reason = winner.round_num === 0 ? "The simulation retained the original proposal and did not confirm a separate revision."
    : reliability.reasons[0] || "The evidence from this run is incomplete.";

  return (
    <section data-testid="verdict-panel" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 data-testid="headline-verdict" className="mr-1 font-editorial text-2xl font-semibold tracking-tight text-white sm:text-3xl">{headline}</h3>
        {confirmed && (
          <span data-testid="reliability-chip" className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-0.5 text-[11px] text-emerald-200">
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            {RELIABILITY_LABEL.confirmed}
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-zinc-300" data-testid="verdict-reason">{plainReportText(reason)}</p>
      <DecisionComparison original={original} preferred={winner} scenario={scenario} confirmed={confirmed} />
      <ReportEvidence variants={variants} winner={winner} repeat={repeat} plan={compare?.pilot_plan} />
    </section>
  );
}
