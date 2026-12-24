"""Screen price experiments using saved simulated reservation prices only."""

from bisect import bisect_left
from decimal import ROUND_DOWN, Decimal

from .comparison import Comparison, calculate


def screen(data):
    snap = data["snapshot"]
    if not snap["version"]:
        return []
    inputs = snap["inputs"]
    return [
        dict(
            arm=i,
            offer=variant["name"],
            current=variant["price"],
            currency=inputs["currency"],
            **_evaluate(data, i, variant),
        )
        for i, variant in enumerate(inputs["variants"], 1)
    ]


def _evaluate(data, arm, variant):
    design = data["design"]
    trials = design["repeats"]
    inputs = data["snapshot"]["inputs"]
    base = inputs["baseline"]
    if trials < 2:
        return {"reason": "Repeat the comparison to check price sensitivity across trials."}
    if not variant["capacity"] or variant["cost"] is None or base["cost"] is None:
        return {"reason": "Supply both unit costs and the offer capacity in a new comparison."}
    target = (Decimal(base["price"]) - Decimal(base["cost"])) * inputs["units"]
    if target <= 0:
        return {"reason": "Baseline contribution must be positive to define a financial floor."}
    cost = Decimal(variant["cost"])
    current = Decimal(variant["price"])
    revenue = Decimal(base["price"]) * inputs["units"] if design["constraint"] == "revenue" else 0
    groups = design["groups"]
    candidates = {current}
    arrays = []
    known = 0
    for g, group in enumerate(groups):
        strata = []
        for t in range(trials):
            limits = []
            for i in range(group["size"]):
                record = data["records"].get(f"{g}.{i}.{t}.{arm}", {})
                amount = record.get("willingness_to_pay")
                if amount is None or record.get("wtp_currency") != inputs["currency"]:
                    continue
                ceiling = Decimal(str(amount)).quantize(Decimal(".01"), rounding=ROUND_DOWN)
                limits.append(ceiling)
                if ceiling < Decimal("1e8"):
                    candidates.add(ceiling)
            if not limits:
                return {
                    "reason": "At least one segment lacks valid willingness-to-pay data for a trial."
                }
            known += len(limits)
            strata.append(sorted(limits))
        arrays.append(strata)
    # At a fixed affordable share, contribution rises with price. Only a
    # reservation-price breakpoint can maximize the minimum gain across trials.
    feasible = sorted(
        p
        for p in candidates
        if (p - cost) * variant["capacity"] >= target and p * variant["capacity"] >= revenue
    )
    coverage = {"known": known, "total": trials * sum(g["size"] for g in groups)}
    if not feasible:
        return dict(
            **coverage, reason="No observed price meets the financial threshold within capacity."
        )

    def curve(price):
        return [
            [(price - cost) * (len(a) - bisect_left(a, price)) / group["size"] for a in strata]
            for group, strata in zip(groups, arrays)
        ]

    initial = curve(current)
    best = None
    segments = [None] * len(groups)
    for price in feasible:
        values = curve(price)
        gains = [[x - y for x, y in zip(row, original)] for row, original in zip(values, initial)]
        for g, row in enumerate(gains):
            gain = min(row) * 100
            if (
                min(values[g]) > 0
                and gain.quantize(Decimal(".01")) > 0
                and (segments[g] is None or gain > segments[g][0])
            ):
                segments[g] = (gain, price)
        weighted = [
            sum(group["weight"] * gains[g][t] for g, group in enumerate(groups))
            for t in range(trials)
        ]
        if (
            all(any(row[t] > 0 for row in values) for t in range(trials))
            and min(weighted).quantize(Decimal(".01")) > 0
            and (best is None or min(weighted) > min(best[1]))
        ):
            best = price, weighted
    result = dict(
        **coverage,
        candidates=len(feasible),
        segments=[
            {"group": g, "price": format(item[1], ".2f"), "gain": format(item[0], ".2f")}
            for g, item in enumerate(segments)
            if item
        ],
    )
    if not best:
        return dict(
            **result,
            reason="No feasible shared price improves the contribution proxy in every trial.",
        )
    price, gains = best
    for i, other in enumerate([base, *inputs["variants"]]):
        if (
            i != arm
            and Decimal(other["price"]) == price
            and other.get("terms", "") == variant.get("terms", "")
        ):
            return dict(
                **result, reason="The strongest price is already represented by another offer."
            )
    body = Comparison.model_validate(inputs)
    body.variants[arm - 1].price = format(price, ".2f")
    row = calculate(body)[arm]
    return dict(
        **result,
        price=format(price, ".2f"),
        gains=[format(g, ".2f") for g in gains],
        required=row["contribution"]["required"],
        capacity=variant["capacity"],
    )


def apply(data, arm, price):
    """Apply only a fresh server-calculated candidate to its approved offer."""
    option = next((r for r in screen(data) if r["arm"] == arm), None)
    if not option or not price or option.get("price") != price:
        raise ValueError("Reopen the saved pricing analysis before revising.")
    snap = data["snapshot"]
    snap["inputs"]["variants"][arm - 1]["price"] = price
    snap["rows"] = calculate(Comparison.model_validate(snap["inputs"]))
