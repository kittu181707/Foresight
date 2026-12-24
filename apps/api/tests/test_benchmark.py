from copy import deepcopy

import pytest

from foresight import benchmark, jobs, providers


def ledger():
    return {
        "mode": "live",
        "scheduled": [
            {"run_id": "clean", "engine": "A", "cells": ["p1", "p2"]},
            {"run_id": "failed", "engine": "A", "cells": ["p1", "p2"]},
        ],
        "runs": [
            {
                "run_id": "clean",
                "state": "complete",
                "report_ready": True,
                "elapsed_seconds": 120,
                "decisions": [
                    {"cell": "p1", "result": "accept", "source": "live"},
                    {"cell": "p2", "result": "defer", "source": "live"},
                ],
                "attempts": [{"attempt_id": "a", "billing": "charged", "usd": "0.04"}],
            },
            {
                "run_id": "failed",
                "state": "timeout",
                "report_ready": False,
                "elapsed_seconds": 160,
                "decisions": [],
                "attempts": [
                    {"attempt_id": "b", "billing": "charged", "usd": "0.02"},
                    {"attempt_id": "retry", "billing": "charged", "usd": "0.01"},
                ],
            },
        ],
    }


def test_incomplete_attempts_count_in_rate_and_cost():
    score = benchmark.summarize(ledger())
    row = score["engines"]["A"]
    assert row["completion_rate"] == 0.5
    assert row["cost_per_complete_usd"] == "0.07"
    assert row["median_complete_seconds"] == 120
    assert score["runs"]["failed"]["attempts"] == 2


@pytest.mark.parametrize("case", ["unknown_charge", "missing_run", "not_ready"])
def test_scorer_withholds_unsupported_outcomes(case):
    data = ledger()
    if case == "unknown_charge":
        data["runs"][1]["attempts"][1] = {"attempt_id": "retry", "billing": "unknown"}
    elif case == "missing_run":
        data["runs"].pop()
    else:
        data["runs"][0]["report_ready"] = False
    row = benchmark.summarize(data)["engines"]["A"]
    assert row["cost_per_complete_usd"] is None
    assert row["scheduled"] == 2
    assert row["complete"] == (0 if case == "not_ready" else 1)


@pytest.mark.parametrize(
    "case", ["duplicate_decision", "duplicate_attempt", "global_duplicate", "imputed", "bad_cost"]
)
def test_malformed_contract_fails_closed(case):
    data = ledger()
    run = data["runs"][0]
    if case == "duplicate_decision":
        run["decisions"][1] = deepcopy(run["decisions"][0])
    elif case == "duplicate_attempt":
        run["attempts"].append(deepcopy(run["attempts"][0]))
    elif case == "global_duplicate":
        data["runs"][1]["attempts"][0]["attempt_id"] = run["attempts"][0]["attempt_id"]
    elif case == "imputed":
        run["decisions"][0]["source"] = "imputed"
    else:
        run["attempts"][0]["usd"] = "NaN"
    with pytest.raises(ValueError):
        benchmark.summarize(data)


def test_offline_replay_reports_no_savings():
    data = ledger()
    data["mode"] = "replay"
    for run in data["runs"]:
        for decision in run["decisions"]:
            decision["source"] = "replay"
    row = benchmark.summarize(data)["engines"]["A"]
    assert row["complete"] == 1
    assert row["cost_per_complete_usd"] is None


def test_scheduler_refill_threshold(monkeypatch):
    monkeypatch.delenv("FORESIGHT_REFILL_THRESHOLD", raising=False)
    assert providers.refill_threshold(10) == 5
    assert providers.refill_threshold(1) == 0
    monkeypatch.setenv("FORESIGHT_REFILL_THRESHOLD", "7")
    assert providers.refill_threshold(10) == 7
    monkeypatch.setenv("FORESIGHT_REFILL_THRESHOLD", "9")
    assert providers.refill_threshold(10) == 9


@pytest.mark.parametrize("configured", ["-1", "10", "2.5"])
def test_invalid_refill_pauses_before_provider_calls(configured, monkeypatch):
    monkeypatch.setattr(providers, "parallelism", lambda: 10)
    monkeypatch.setenv("FORESIGHT_REFILL_THRESHOLD", configured)
    states, run = [], {}
    jobs.Worker(None, None).parallel(run, lambda state: states.append(state) or True)
    assert states == ["paused"]
    assert "FORESIGHT_REFILL_THRESHOLD" in run["notice"]
    assert "attempts" not in run
