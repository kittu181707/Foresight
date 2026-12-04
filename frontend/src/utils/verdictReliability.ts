import type { CompareResponse, ConfirmationResult, ReliabilityStatus, VerdictReliability } from "../types/api";

/** Client-side mirror of backend/app/verdict_reliability.py (used only when compare.verdict_reliability is omitted). */
export function assessVerdictReliability(compare: CompareResponse | null, confirmation: ConfirmationResult | null): VerdictReliability {
  const low = compare?.deltas.paired_ci_low;
  const high = compare?.deltas.paired_ci_high;
  if (low == null || high == null) {
    return { status: "unconfirmed", reasons: ["Paired evidence is unavailable."], summary: "No paired interval or verified lift is available for this comparison." };
  }
  if (low <= 0 && high >= 0) {
    return { status: "inconclusive", reasons: ["The paired interval includes zero."], summary: "The synthetic panels did not establish a material lift over the original strategy." };
  }
  if (compare?.verdict_reliability) return compare.verdict_reliability;

  const winner = compare?.winner;
  const winnerIsRound0 = Boolean(compare && winner && compare.round_0.id === winner.id);
  const improved = Boolean(compare?.deltas.improved_beyond_noise);
  const reasons: string[] = [];
  let conflicting = false;

  if (winner?.constraint_status === "violated") {
    conflicting = true;
    reasons.push("The winning strategy violates the stated constraint.");
  }
  if (winner?.constraint_status === "unverified") {
    conflicting = true;
    reasons.push("The selected strategy's constraint could not be verified.");
  }
  if (!winnerIsRound0 && !improved) {
    conflicting = true;
    reasons.push("The winning variant did not beat the original strategy beyond persona-level noise.");
  }
  if (confirmation && !confirmation.confirmed) {
    conflicting = true;
    reasons.push("The confirmation re-run did not reproduce the improvement.");
  }
  if (conflicting) {
    return { status: "inconclusive", reasons, summary: "Inconclusive: evidence from this run is mixed. Do not treat the verdict as a recommendation." };
  }
  if (!winnerIsRound0 && improved && confirmation?.confirmed && !winner?.audit_unresolved) {
    return {
      status: "confirmed",
      reasons: ["Improvement is beyond persona-level noise and reproduced in a confirmation re-run."],
      summary: "Confirmed in this run's own re-run. Still a hypothesis, not a forecast.",
    };
  }
  if (!confirmation) reasons.push("No confirmation re-run was completed (single run).");
  if (winnerIsRound0) reasons.push("No revised strategy beat the original beyond noise.");
  return { status: "unconfirmed", reasons, summary: "Unconfirmed: treat this verdict as one sample of a noisy process." };
}

export const RELIABILITY_LABEL: Record<ReliabilityStatus, string> = {
  confirmed: "Confirmed in re-run",
  unconfirmed: "Unconfirmed",
  inconclusive: "Inconclusive",
};

/** Primary headline: never let a qualified-away verdict read like a recommendation. */
export function effectiveVerdict(modelVerdict: string | undefined, status: ReliabilityStatus, oneSided = false): string {
  if (status !== "confirmed") return "Inconclusive";
  if (oneSided) return "Trade-off: choose by objective";
  return modelVerdict || "N/A";
}
