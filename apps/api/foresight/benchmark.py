"""Summarize pre-registered Foresight benchmark runs from a local JSON ledger."""

import argparse
import json
from decimal import Decimal, InvalidOperation
from math import isfinite
from pathlib import Path
from statistics import median

RESULTS = {"accept", "decline", "defer"}
TERMINAL = {"complete", "failed", "partial", "timeout", "aborted"}
BILLING = {"charged", "not_charged", "unknown"}


def index(rows, key):
    items = {}
    for row in rows:
        value = row.get(key)
        if not isinstance(value, str) or not value or value in items:
            raise ValueError(f"Missing, invalid or duplicate {key}.")
        items[value] = row
    return items


def price(value):
    if not isinstance(value, (int, float, str)) or isinstance(value, bool):
        raise TypeError("Charged attempts require a nonnegative USD amount.")
    try:
        amount = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValueError("Invalid USD amount.") from exc
    if not amount.is_finite() or amount < 0:
        raise ValueError("Invalid USD amount.")
    return amount


def measure(scheduled, run, mode):
    cells = scheduled["cells"]
    if not cells or any(not isinstance(cell, str) or not cell for cell in cells):
        raise ValueError("Register at least one nonempty decision ID per run.")
    expected = set(cells)
    if len(cells) != len(expected):
        raise ValueError("Duplicate registered decision ID.")
    if run is None:
        return {"state": "missing", "coverage": 0, "attempts": None, "elapsed": None}, None, 0

    state = run["state"]
    if state not in TERMINAL or type(run["report_ready"]) is not bool:
        raise ValueError("Invalid terminal state or report readiness.")
    elapsed = run["elapsed_seconds"]
    if type(elapsed) not in (int, float) or not isfinite(elapsed) or elapsed < 0:
        raise ValueError("Invalid end-to-end elapsed time.")

    decisions = index(run["decisions"], "cell")
    if decisions.keys() - expected or any(
        row.get("result") not in RESULTS or row.get("source") != mode
        for row in decisions.values()
    ):
        raise ValueError("Unregistered, imputed or malformed decision.")
    attempts = index(run["attempts"], "attempt_id")
    if mode == "live" and decisions and not attempts:
        raise ValueError("Live decisions require a provider attempt ledger.")
    cost = Decimal(0)
    unknown = 0
    for row in attempts.values():
        billed = row.get("billing")
        usd = row.get("usd")
        if billed not in BILLING or (billed != "charged" and usd is not None):
            raise ValueError("Invalid attempt billing record.")
        if billed == "charged":
            cost += price(usd)
        unknown += billed == "unknown"
    complete = state == "complete" and run["report_ready"] and decisions.keys() == expected
    return {
        "state": state,
        "coverage": len(decisions) / len(expected),
        "attempts": len(attempts),
        "elapsed": elapsed,
        "complete": complete,
        "reported_cost_usd": str(cost) if not unknown and mode == "live" else None,
        "known_cost_usd": str(cost) if mode == "live" else None,
        "unknown_charge_count": unknown,
    }, cost, unknown


def summarize(ledger):
    mode = ledger["mode"]
    if mode not in ("live", "replay"):
        raise ValueError("Run live and replay benchmarks separately.")
    scheduled = index(ledger["scheduled"], "run_id")
    observed = index(ledger["runs"], "run_id")
    if not scheduled or observed.keys() - scheduled.keys():
        raise ValueError("Missing schedule or unregistered runs.")

    index(
        (attempt for run in observed.values() for attempt in run["attempts"]),
        "attempt_id",
    )
    runs = {}
    systems = {}
    for run_id, case in scheduled.items():
        engine = case["engine"]
        if not isinstance(engine, str) or not engine:
            raise ValueError("Each scheduled run needs an engine.")
        run, cost, unknown = measure(case, observed.get(run_id), mode)
        runs[run_id] = {"engine": engine, **run}
        systems.setdefault(engine, []).append((run, cost, unknown))

    summary = {}
    for engine, rows in systems.items():
        finished = [row["elapsed"] for row, _, _ in rows if row.get("complete")]
        unknown = sum(count for _, _, count in rows)
        priced = mode == "live" and not unknown and all(cost is not None for _, cost, _ in rows)
        total = sum((cost for _, cost, _ in rows if cost is not None), Decimal(0))
        summary[engine] = {
            "scheduled": len(rows),
            "complete": len(finished),
            "completion_rate": len(finished) / len(rows),
            "median_complete_seconds": median(finished) if finished else None,
            "known_cost_usd": str(total) if mode == "live" else None,
            "cost_per_complete_usd": str(total / len(finished)) if priced and finished else None,
            "unknown_charge_count": unknown,
        }
    return {"mode": mode, "engines": summary, "runs": runs}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ledger", type=Path)
    args = parser.parse_args()
    try:
        result = summarize(json.loads(args.ledger.read_text(encoding="utf-8")))
    except (KeyError, OSError, TypeError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
