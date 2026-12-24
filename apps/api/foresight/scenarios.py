"""Matched counterfactual paths and exact, demand-independent price search."""

import hashlib
from decimal import ROUND_CEILING, Decimal
from typing import Literal

from pydantic import Field, model_validator

from .comparison import Count, Money, Strict
from .market import Text


class Rival(Strict):
    name: Text
    price: Money
    reaction: Literal["fixed", "match", "undercut"]
    reduction: int = Field(strict=True, ge=0, le=100)

    @model_validator(mode="after")
    def valid(self):
        if self.reaction == "undercut" and self.reduction == 0:
            raise ValueError("Choose a reduction.")
        return self


class Grid(Strict):
    low: Money
    high: Money
    step: Money
    fixed: Money
    target: Money
    volumes: list[Count] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def valid(self):
        if Decimal(self.step) <= 0 or Decimal(self.high) < Decimal(self.low):
            raise ValueError("Check the interval.")
        if len(set(self.volumes)) != len(self.volumes):
            raise ValueError("Duplicate volumes.")
        return self


class Scenario(Strict):
    trial: int = Field(strict=True, ge=1, le=3)
    rounds: int = Field(strict=True, ge=1, le=5)
    rival: Rival | None = None
    peers: int = Field(strict=True, ge=0, le=100)
    grid: Grid | None = None


class Decision(Strict):
    reason: Text
    evidence: Literal["offer", "price", "rival", "peers", "previous"]
    choice: Literal["buy", "defer", "decline", "competitor", "uncertain"]


def search(snap, grid):
    if not grid:
        return None
    lo, hi, step, fixed, target = [
        Decimal(grid[k]) for k in ("low", "high", "step", "fixed", "target")
    ]
    count = int((hi - lo) // step) + 1
    rows = []
    inputs = snap["inputs"]
    for i, offer in enumerate([inputs["baseline"], *inputs["variants"]]):
        for volume in sorted(grid["volumes"]):
            row = {"arm": i, "units": volume, "status": None, "evaluated": [], "minimum": None}
            rows.append(row)
            if offer["cost"] is None or offer["capacity"] is None:
                row["status"] = "Missing cost or capacity"
                continue
            if volume > offer["capacity"]:
                row["status"] = "Exceeds capacity"
                continue
            cost = Decimal(offer["cost"])
            # Profit is monotonic in price at a fixed volume. Inspect both sides of the crossing.
            first = max(
                0,
                int(
                    (((cost - lo) * volume + fixed + target) / (step * volume)).to_integral_value(
                        rounding=ROUND_CEILING
                    )
                ),
            )
            indices = range(count) if count <= 32 else sorted({0, count - 1, first - 1, first})
            for n in indices:
                if not 0 <= n < count:
                    continue
                price = lo + step * n
                net = (price - cost) * volume - fixed
                row["evaluated"].append({"price": format(price, ".2f"), "net": format(net, ".2f")})
                if net >= target and row["minimum"] is None:
                    row["minimum"] = format(price, ".2f")
            row["status"] = "Feasible" if row["minimum"] else "Target out of range"
    return {"count": count, "rows": rows}


def paths(settings):
    names = ["control"]
    if settings["rival"]:
        names.append("rival")
    if settings["peers"]:
        names.append("peers")
    if len(names) == 3:
        names.append("rival + peers")
    return names


def initialize(run, settings):
    trial = settings["trial"] - 1
    if trial >= run["design"]["repeats"]:
        raise ValueError("Choose an existing trial.")
    groups = run["design"]["groups"]
    if settings["rounds"] == 1 and (settings["rival"] or settings["peers"]):
        raise ValueError("Add another round to introduce competitor or peer effects.")
    if settings["peers"] and all(g["size"] == 1 for g in groups):
        raise ValueError("Peer exposure needs two profiles in at least one group.")
    inputs = run["snapshot"]["inputs"]
    profiles = {
        f"{g}.{i}": run["records"][f"{g}.{i}"]
        for g, group in enumerate(groups)
        for i in range(group["size"])
    }
    order = sorted(profiles, key=lambda k: hashlib.sha256(f"{run['seed']}:{k}".encode()).digest())
    arms = []
    for a, offer in enumerate([inputs["baseline"], *inputs["variants"]]):
        # Reuse the user's saved first exposure, including the recorded reasons.
        states = {}
        sales = 0
        for pid in order:
            raw = run["records"][f"{pid}.{trial}.{a}"]
            choice = raw["choice"]
            if choice == "buy" and offer["capacity"] is not None and sales >= offer["capacity"]:
                choice = "waitlist"
            sales += int(choice == "buy")
            states[pid] = {
                "choice": choice,
                "reason": raw["reason"],
                "evidence": raw["passage"],
                "initial": raw["choice"],
            }
        arms.append({"offer": offer, "initial": states})
    return {"profiles": profiles, "order": order, "arms": arms}


def steps(data):
    sim = data["simulation"]
    for name in paths(data["settings"]):
        for r in range(2, data["settings"]["rounds"] + 1):
            for a in range(len(sim["arms"])):
                for pid in sim["order"]:
                    yield name, r, a, pid


def key(name, r, a, pid):
    return f"{name}:{r}:{a}:{pid}"


def record(data, name, r, a, pid):
    if r == 1:
        return data["simulation"]["arms"][a]["initial"][pid]
    return data["events"].get(key(name, r, a, pid))


def rival_price(offer, rival):
    p = Decimal(offer["price"])
    price = Decimal(rival["price"])
    if rival["reaction"] != "fixed" and p < price:
        price = p
        if rival["reaction"] == "undercut":
            price = (p * (100 - rival["reduction"]) / 100).quantize(Decimal(".01"))
    return format(price, ".2f")


def context(data, name, r, a, pid):
    sim = data["simulation"]
    offer = sim["arms"][a]["offer"]
    previous = record(data, name, r - 1, a, pid)
    if not previous or previous["choice"] in ("buy", "waitlist"):
        return None
    settings = data["settings"]
    currency = data["currency"]
    visible = {
        "offer": data["offer"] + ("\n" + offer["terms"] if offer.get("terms") else ""),
        "price": currency + " " + offer["price"],
        "previous": previous["choice"],
    }
    if "rival" in name:
        rival = settings["rival"]
        visible["rival"] = rival["name"] + " · " + currency + " " + rival_price(offer, rival)
    if "peers" in name:
        peers = [x for x in sim["order"] if x != pid and x.split(".")[0] == pid.split(".")[0]]
        seen = [
            x
            for x in peers
            if int(hashlib.sha256(f"{data['seed']}:{pid}:{x}:{r}".encode()).hexdigest(), 16) % 100
            < settings["peers"]
        ]
        states = [record(data, name, r - 1, a, x) for x in seen]
        if seen and all(states):
            visible["peers"] = (
                str(sum(x["choice"] == "buy" for x in states))
                + " of "
                + str(len(states))
                + " simulated peers purchased previously."
            )
    return visible


def transition(data, step, visible, ask):
    name, r, a, pid = step
    sim = data["simulation"]
    profile = sim["profiles"][pid]
    seed = int(hashlib.sha256(f"{data['seed']}:{pid}:{r}".encode()).hexdigest()[:8], 16)
    answer = ask(
        Decision,
        "Choose again after another exposure. Consider the previous choice and only the displayed facts. A competing offer may be selected. Peer activity never forces a choice. Respect any hard budget. Cite an existing visible field key and give one short reason.",
        {
            "customer": {
                k: v for k, v in profile.items() if k not in ("age_band", "name", "location")
            },
            "visible": visible,
        },
        seed,
    )
    if answer["evidence"] not in visible:
        raise ValueError("Unknown source")
    answer["evidence"] = visible[answer["evidence"]]
    offer = sim["arms"][a]["offer"]
    if answer["choice"] == "buy":
        if profile["maximum"] is not None and Decimal(offer["price"]) > Decimal(
            str(profile["maximum"])
        ):
            raise ValueError("Outside budget")
        sales = sum(
            (record(data, name, r, a, x) or record(data, name, r - 1, a, x) or {}).get("choice")
            == "buy"
            for x in sim["order"]
        )
        if offer["capacity"] is not None and sales >= offer["capacity"]:
            answer["choice"] = "waitlist"
    return {**answer, "visible": visible}


def summarize(data):
    sim = data["simulation"]
    results = []
    for name in paths(data["settings"]):
        for r in range(1, data["settings"]["rounds"] + 1):
            rows = []
            for a, arm in enumerate(sim["arms"]):
                states = [record(data, name, r, a, pid) for pid in sim["order"]]
                known = [s["choice"] for s in states if s]
                counts = {choice: known.count(choice) for choice in set(known)}
                weighted = 0
                for g, group in enumerate(data["groups"]):
                    bought = sum(
                        (record(data, name, r, a, f"{g}.{i}") or {}).get("choice") == "buy"
                        for i in range(group["size"])
                    )
                    weighted += group["weight"] * bought / group["size"]
                rows.append(
                    {
                        "counts": counts,
                        "missing": len(states) - len(known),
                        "share": round(weighted, 3) if all(states) else None,
                        "rival": rival_price(arm["offer"], data["settings"]["rival"])
                        if "rival" in name and r > 1
                        else None,
                    }
                )
            scores = [row["share"] for row in rows]
            lead = None
            if None not in scores and scores.count(max(scores)) == 1:
                lead = scores.index(max(scores))
            results.append({"path": name, "round": r, "arms": rows, "leader": lead})
    return results
