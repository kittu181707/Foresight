"""Deterministic assessment of how much a single run's verdict can be trusted.

A single end-to-end LLM run is noisy (see evals/reports/consistency_netflix.json:
three runs of the same input produced three different verdicts). This module turns
the evidence already collected in a run (paired CI, confirmation pass, Skeptic audit,
constraint status) into an explicit reliability status the UI shows next to the verdict.

It never changes the stored verdict; it only qualifies it.
"""

from __future__ import annotations

from typing import Any, Literal

ReliabilityStatus = Literal["confirmed", "unconfirmed", "inconclusive"]

# Reference run-to-run spread from a real multi-run check (kept in sync with the committed
# report by tests/test_verdict_reliability.py::test_reference_matches_committed_report).
RUN_VARIANCE_REFERENCE: dict[str, Any] = {
    "source": "evals/reports/consistency_netflix.json",
    "company": "Netflix",
    "n_runs": 3,
    "std_alignment_score": 11.06,
    "verdict_stability_pct": 33.3,
    "note": (
        "Re-running the same input produced different verdicts in a real 3-run check. "
        "Treat a single run's verdict as a hypothesis, not a forecast."
    ),
}


def assess_verdict_reliability(
    *,
    winner_is_round0: bool,
    improved_beyond_noise: bool,
    confirmation: dict[str, Any] | None,
    audit_unresolved: bool = False,
    constraint_status: str | None = None,
) -> dict[str, Any]:
    """Return {status, reasons, summary} qualifying the run's verdict."""
    reasons: list[str] = []
    conflicting = False

    if constraint_status == "violated":
        conflicting = True
        reasons.append("The winning strategy violates the stated constraint.")
    elif constraint_status == "unverified":
        conflicting = True
        reasons.append("The selected strategy's constraint could not be verified.")

    if not winner_is_round0 and not improved_beyond_noise:
        conflicting = True
        reasons.append(
            "The winning variant did not beat the original strategy beyond persona-level noise "
            "(paired 95% CI includes zero or the gain is below the minimum effect)."
        )

    if confirmation is not None and not confirmation.get("confirmed", False):
        conflicting = True
        reasons.append("The confirmation re-run did not reproduce the improvement.")

    if conflicting:
        return {
            "status": "inconclusive",
            "reasons": reasons,
            "summary": "Inconclusive: evidence from this run is mixed. Do not treat the verdict as a recommendation.",
        }

    if winner_is_round0:
        reasons.append("No revised strategy beat the original beyond noise; the original stays the baseline.")
    if confirmation is None:
        reasons.append("No confirmation re-run was completed (single run).")
    if audit_unresolved:
        reasons.append("The Skeptic's audit flags on the winner were not fully resolved.")

    if (
        not winner_is_round0
        and improved_beyond_noise
        and confirmation is not None
        and confirmation.get("confirmed", False)
        and not audit_unresolved
    ):
        return {
            "status": "confirmed",
            "reasons": [
                "Improvement is beyond persona-level noise and reproduced in a confirmation re-run.",
                "Still a synthetic simulation: confirmation checks stability, not real-world truth.",
            ],
            "summary": "Confirmed in this run's own re-run. Still a hypothesis, not a forecast.",
        }

    return {
        "status": "unconfirmed",
        "reasons": reasons or ["Evidence is incomplete."],
        "summary": "Unconfirmed: treat this verdict as one sample of a noisy process.",
    }
