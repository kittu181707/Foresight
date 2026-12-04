"""Tests for verdict reliability qualification (never changes the verdict, only qualifies it)."""

from __future__ import annotations

import json
from pathlib import Path

from app.verdict_reliability import RUN_VARIANCE_REFERENCE, assess_verdict_reliability

CONFIRMED = {"run_count": 2, "round0_mean": -10.0, "winner_mean": 20.0, "confirmed_delta": 30.0, "confirmed": True}
NOT_CONFIRMED = {**CONFIRMED, "confirmed": False, "confirmed_delta": 1.0}


def test_confirmed_when_beyond_noise_and_reproduced() -> None:
    r = assess_verdict_reliability(
        winner_is_round0=False, improved_beyond_noise=True, confirmation=CONFIRMED, constraint_status="satisfied"
    )
    assert r["status"] == "confirmed"
    assert "hypothesis" in r["summary"].lower()


def test_inconclusive_when_confirmation_fails() -> None:
    r = assess_verdict_reliability(winner_is_round0=False, improved_beyond_noise=True, confirmation=NOT_CONFIRMED)
    assert r["status"] == "inconclusive"
    assert any("confirmation" in x.lower() for x in r["reasons"])


def test_inconclusive_when_gain_within_noise() -> None:
    r = assess_verdict_reliability(winner_is_round0=False, improved_beyond_noise=False, confirmation=CONFIRMED)
    assert r["status"] == "inconclusive"


def test_inconclusive_when_constraint_violated() -> None:
    r = assess_verdict_reliability(
        winner_is_round0=False, improved_beyond_noise=True, confirmation=CONFIRMED, constraint_status="violated"
    )
    assert r["status"] == "inconclusive"


def test_inconclusive_when_constraint_was_not_verified() -> None:
    r = assess_verdict_reliability(
        winner_is_round0=False, improved_beyond_noise=True, confirmation=CONFIRMED, constraint_status="unverified"
    )
    assert r["status"] == "inconclusive"
    assert any("could not be verified" in reason for reason in r["reasons"])


def test_unconfirmed_without_confirmation_or_when_baseline_wins_or_audit_unresolved() -> None:
    assert (
        assess_verdict_reliability(winner_is_round0=False, improved_beyond_noise=True, confirmation=None)["status"]
        == "unconfirmed"
    )
    assert (
        assess_verdict_reliability(winner_is_round0=True, improved_beyond_noise=False, confirmation=None)["status"]
        == "unconfirmed"
    )
    assert (
        assess_verdict_reliability(
            winner_is_round0=False, improved_beyond_noise=True, confirmation=CONFIRMED, audit_unresolved=True
        )["status"]
        == "unconfirmed"
    )


def test_reference_matches_committed_report() -> None:
    report = Path(__file__).resolve().parents[2] / "evals" / "reports" / "consistency_netflix.json"
    if not report.exists():  # backend-only checkout / Docker build context
        return
    data = json.loads(report.read_text())
    assert RUN_VARIANCE_REFERENCE["n_runs"] == data["n_runs"]
    assert RUN_VARIANCE_REFERENCE["std_alignment_score"] == data["std_alignment_score"]
    assert RUN_VARIANCE_REFERENCE["verdict_stability_pct"] == data["verdict_stability_pct"]
