"""Sample observed aggregate strata without inventing customer attributes."""

from random import Random
from statistics import mean, correlation
from typing import Annotated
from pydantic import Field, StringConstraints
from .comparison import Strict

MAX_GROUPS = 12
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
Amount = Annotated[float, Field(ge=0, le=1e15, allow_inf_nan=False)]


class Band(Strict):
    group: int = Field(strict=True, ge=0, lt=MAX_GROUPS)
    count: int = Field(strict=True, ge=1, le=10**9)
    age_band: str = Field(max_length=30)
    income: Amount | None
    revenue: Amount | None


class Evidence(Strict):
    source: Label
    period: Label
    currency: str = Field(pattern="^[A-Z]{3}$")
    bands: list[Band] = Field(min_length=1, max_length=200)


def allocate(design, seed):
    evidence = design.evidence
    if not evidence:
        return {}
    if {b.group for b in evidence.bands} != set(range(len(design.groups))):
        raise ValueError("Supply aggregate observations for each current group.")
    rng = Random(seed)
    assignment = {}
    for g, group in enumerate(design.groups):
        bands = [(i, b) for i, b in enumerate(evidence.bands) if b.group == g]
        total = sum(b.count for _, b in bands)
        ids = list(range(group.size))
        rng.shuffle(ids)
        for j, p in enumerate(ids):
            pos = (j + 0.5) * total / group.size
            for i, b in bands:
                pos -= b.count
                if pos < 0:
                    assignment[f"{g}.{p}"] = i
                    break
    return assignment


def statistics(run, pairs, arm):
    result = {"incomeCorrelation": None, "revenueSentiment": None}
    evidence = run["design"].get("evidence")
    assigned = run.get("calibration", {})
    if not evidence or not assigned or len(pairs) != len(assigned) * run["design"]["repeats"]:
        return result
    scores = {pid: [] for pid in assigned}
    for pid, _, responses in pairs:
        score = responses[arm].get("sentiment_score")
        if score is None:
            return result
        scores[pid].append(score)
    # Each observed stratum gets its original population weight, even after rounding.
    by_band = [[] for _ in evidence["bands"]]
    for pid, i in assigned.items():
        by_band[i].append(mean(scores[pid]))
    if not all(by_band):
        return result
    bands = evidence["bands"]
    incomes = [b["income"] for b in bands]
    feelings = list(map(mean, by_band))
    if len(bands) >= 3 and None not in incomes and len(set(incomes)) > 1 and len(set(feelings)) > 1:
        result["incomeCorrelation"] = round(correlation(incomes, feelings), 3)
    if all(b["revenue"] is not None for b in bands):
        weights = [b["count"] * b["revenue"] for b in bands]
        if sum(weights):
            result["revenueSentiment"] = round(
                sum(w * s for w, s in zip(weights, feelings)) / sum(weights), 3
            )
    return result
