"""Exact monetary comparisons. All amounts use the user's selected currency."""

from decimal import ROUND_CEILING, Decimal
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def normalize_money(value):
    # Number inputs can submit a fraction without a leading zero.
    if isinstance(value, str) and value.startswith("."):
        return "0" + value
    return value


Money = Annotated[
    str,
    StringConstraints(pattern=r"^(0|[1-9][0-9]{0,7})(\.[0-9]{1,2})?$"),
    BeforeValidator(normalize_money),
]
Count = Annotated[int, Field(strict=True, ge=1, le=100000)]


class Offer(Strict):
    price: Money
    cost: Money | None = None
    capacity: Count | None = None


class Option(Offer):
    terms: Annotated[str, StringConstraints(strip_whitespace=True, max_length=400)] = ""
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class Comparison(Strict):
    revision: Count
    currency: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12)]
    units: Count
    baseline: Offer
    variants: list[Option] = Field(min_length=1, max_length=6)


def metric(unit, target, capacity, units, cost):
    """Calculate a match only for a positive target and positive unit contribution."""
    result = {
        "unit": unit,
        "at_volume": None,
        "required": None,
        "shortfall": None,
        "floor": None,
        "status": "Missing cost",
    }
    if unit is None or target is None:
        return result
    if capacity is None or capacity >= units:
        result["at_volume"] = unit * units
    if target <= 0:
        result["status"] = "No positive target"
        return result
    if capacity:
        result["floor"] = (cost + target / capacity).quantize(
            Decimal("0.01"), rounding=ROUND_CEILING
        )
    if unit <= 0:
        result["status"] = "Nonpositive per unit"
        return result
    required = int((target / unit).to_integral_value(rounding=ROUND_CEILING))
    result["required"] = required
    result["status"] = "Capacity unknown"
    if capacity:
        result["shortfall"] = max(Decimal(0), target - capacity * unit)
        result["status"] = "Within capacity" if required <= capacity else "Exceeds capacity"
    return result


def calculate(body: Comparison):
    base = body.baseline
    if base.capacity and body.units > base.capacity:
        raise ValueError("Baseline sales exceed baseline capacity.")
    price = Decimal(base.price)
    cost = Decimal(base.cost) if base.cost is not None else None
    target = (price - cost) * body.units if cost is not None else None
    rows = []
    names = {"baseline"}
    for option in [base, *body.variants]:
        changes = []
        if isinstance(option, Option):
            if option.name.casefold() in names:
                raise ValueError("Use a distinct name for each variant.")
            names.add(option.name.casefold())
            if option.terms:
                changes.append("terms")
            for k in ("price", "cost", "capacity"):
                v, w = getattr(option, k), getattr(base, k)
                if v != w and (v is None or w is None or Decimal(v) != Decimal(w)):
                    changes.append(k)
        p = Decimal(option.price)
        c = Decimal(option.cost) if option.cost is not None else None
        rows.append(
            {
                "name": getattr(option, "name", "Baseline"),
                "changes": changes,
                "revenue": metric(p, price * body.units, option.capacity, body.units, Decimal(0)),
                "contribution": metric(
                    p - c if c is not None else None, target, option.capacity, body.units, c
                ),
            }
        )
    for row in rows:
        for key in ("revenue", "contribution"):
            values = row[key]
            for name, value in values.items():
                if isinstance(value, Decimal):
                    values[name] = format(value, ".2f")
    return rows
