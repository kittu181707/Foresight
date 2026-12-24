"""Sample aggregate strata. Assumed scaffolds stay labeled and never invent income."""

from random import Random
from statistics import correlation, mean
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from .comparison import Strict

MAX_GROUPS = 12
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
Amount = Annotated[float, Field(ge=0, le=1e15, allow_inf_nan=False)]


class Band(Strict):
    group: int | None = Field(strict=True, ge=0, lt=MAX_GROUPS)
    location: Label | None = None
    count: int = Field(strict=True, ge=1, le=10**9)
    age_band: str = Field(max_length=30)
    income: Amount | None
    revenue: Amount | None


class Evidence(Strict):
    source: Label
    period: Label
    currency: str | None = Field(pattern="^[A-Z]{3}$")
    bands: list[Band] = Field(min_length=1, max_length=200)
    provenance: Literal["observed", "assumed"] = "observed"

    @model_validator(mode="after")
    def consistent_scope(self):
        if self.currency is None and any(
            b.income is not None or b.revenue is not None for b in self.bands
        ):
            raise ValueError("Provide a currency for financial observations.")
        if len({b.group is None for b in self.bands}) > 1:
            raise ValueError("Do not mix market-wide shares with group observations.")
        return self


def scaffold(country, currency):
    location = country.strip() if isinstance(country, str) and country.strip() else None
    code = currency if isinstance(currency, str) and len(currency) == 3 else None
    return Evidence(
        source="Assumed adult age scaffold. This is not a customer census.",
        period="assumed",
        currency=code,
        provenance="assumed",
        bands=[
            Band(
                group=None,
                location=location,
                count=1,
                age_band=age,
                income=None,
                revenue=None,
            )
            for age in ("18-24", "25-34", "35-44", "45-54", "55-64", "65+")
        ],
    )


def allocate(design, seed):
    evidence = design.evidence
    if not evidence:
        return {}
    # A customer-wide distribution describes the audience as a whole. It provides
    # no evidence that a given behavioral group is older, richer or more local.
    pools = {}
    pooled = evidence.bands[0].group is None
    for g, group in enumerate(design.groups):
        pools.setdefault(None if pooled else g, []).extend(f"{g}.{p}" for p in range(group.size))
    if {b.group for b in evidence.bands} != set(pools):
        raise ValueError("Supply aggregate observations for each current group.")
    rng = Random(seed)
    assignment = {}
    for g, ids in pools.items():
        bands = [(i, b) for i, b in enumerate(evidence.bands) if b.group == g]
        total = sum(b.count for _, b in bands)
        rng.shuffle(ids)
        for j, pid in enumerate(ids):
            pos = (j + 0.5) * total / len(ids)
            for i, b in bands:
                pos -= b.count
                if pos < 0:
                    assignment[pid] = i
                    break
    return assignment


def statistics(run, pairs, arm):
    result = {"incomeCorrelation": None, "revenueSentiment": None}
    evidence = run.get("evidence") or run["design"].get("evidence")
    assigned = run.get("calibration", {})
    if (
        not evidence
        or evidence.get("provenance") == "assumed"
        or not assigned
        or len(pairs) != len(assigned) * run["design"]["repeats"]
    ):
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
