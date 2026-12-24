"""Private frozen predictions and blind, consent-based validation."""

import csv
import io
import math
import os
import secrets
from datetime import UTC, date, datetime, timedelta
from statistics import mean
from typing import Literal

from fastapi import HTTPException, Request
from pydantic import Field
from sqlalchemy import JSON, Column, Integer, String, Table, select, update

from .comparison import Strict
from .market import Text, analyze, visible


def table(metadata):
    return Table(
        "reality_checks",
        metadata,
        Column("id", String(32), primary_key=True),
        Column("project", String(40), nullable=False, index=True),
        Column("run", String(64), nullable=False, index=True),
        Column("token", String(64), unique=True, nullable=True),
        Column("revision", Integer, nullable=False),
        Column("data", JSON, nullable=False),
    )


class Protocol(Strict):
    eligibility: Text
    target: int = Field(strict=True, ge=2, le=2000)
    effect: float = Field(gt=0, le=100)
    days: int = Field(strict=True, ge=1, le=90)
    comparable: bool = Field(strict=True)
    cutoff: date | None = None


class Window(Strict):
    connector: Literal["csv", "ga4", "posthog"] = "csv"
    start: date
    end: date
    matched_population: bool = Field(default=False, strict=True)
    outcome: Literal["purchases", "signups", "adoption", "retention", "referral", "reactivation"]


class Import(Strict):
    source: Text
    start: date
    end: date
    matched_population: bool = Field(default=False, strict=True)
    outcome: Literal["purchases", "signups", "adoption", "retention", "referral", "reactivation"]
    csv_text: str = Field(min_length=1, max_length=32768)


class Feedback(Strict):
    choice: Literal["buy", "accept", "defer", "competitor", "decline", "uncertain"]
    understood: Text
    unclear: Text


def read_counts(body, arms, protocol):
    if body.end < body.start or body.end > datetime.now(UTC).date():
        raise HTTPException(422, "Choose a completed observation period.")
    if protocol["cutoff"] and body.start.isoformat() <= protocol["cutoff"]:
        raise HTTPException(
            422, "Historical observations must start after the declared evidence cutoff."
        )
    try:
        reader = csv.DictReader(io.StringIO(body.csv_text.lstrip("\ufeff")), strict=True)
        if reader.fieldnames != ["variant_id", "exposures", "events"]:
            raise ValueError
        counts = {}
        for row in reader:
            if None in row or any(
                not x or not x.isascii() or not x.isdigit() for x in row.values()
            ):
                raise ValueError
            i, n, k = (int(row[f]) for f in reader.fieldnames)
            if i in counts or not 0 <= k <= n <= 1_000_000_000:
                raise ValueError
            counts[i] = {"exposures": n, "events": k, "rate": round(100 * k / n, 3) if n else None}
        if set(counts) != set(range(arms)):
            raise ValueError
        return [counts[i] for i in range(arms)]
    except (ValueError, csv.Error) as exc:
        raise HTTPException(
            422,
            "Use variant_id,exposures,events with one row per ID and whole counts. Events cannot exceed exposures.",
        ) from exc


def interval(k, n):
    # Wilson score interval for a binomial proportion, 95 percent.
    if not n:
        return None
    p = k / n
    z = 1.959963984540054
    center = p + z * z / (2 * n)
    margin = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)
    return [
        round(100 * max(0, min(1, (center + x) / (1 + z * z / n))), 3) for x in (-margin, margin)
    ]


def status(row):
    data = row["data"]
    if data.get("closed"):
        return "closed"
    if not data.get("expires"):
        return "frozen"
    if datetime.now(UTC) >= datetime.fromisoformat(data["expires"]):
        return "expired"
    if sum("answer" in v for v in data["people"].values()) >= data["protocol"]["target"]:
        return "complete"
    return "open"


def observed_report(observation, frozen):
    """Compare a single observed window with immutable intent estimates."""
    offers = frozen["offers"]
    behavior = frozen["design"].get("behavior", "purchase")
    event = "purchases" if behavior == "purchase" else behavior
    counts = [
        {**c, "interval": interval(c["events"], c["exposures"]), "gap": None}
        for c in observation["counts"]
    ]
    result = {**observation, "counts": counts, "comparison": None}
    if observation["outcome"] != event:
        result["note"] = f"Different outcome. The frozen study measured {behavior} intent."
    elif not observation.get("matched_population"):
        result["note"] = "Matching audience and offer terms were not confirmed for this import."
    elif any(not c["exposures"] for c in counts):
        result["note"] = "Comparison requires at least one eligible exposure for every offer."
    else:
        predicted = [o["prediction"] for o in offers]
        observed = [100 * c["events"] / c["exposures"] for c in counts]
        errors = [p - r for p, r in zip(predicted, observed, strict=True)]
        for c, error in zip(counts, errors, strict=True):
            c["gap"] = round(error, 3)
        result["comparison"] = {
            "mae": round(mean(abs(x) for x in errors), 3),
            "bias": round(mean(errors), 3),
            "flat": round(mean(abs(predicted[0] - r) for r in observed), 3),
            "lift_mae": round(mean(abs(x - errors[0]) for x in errors[1:]), 3),
        }
        result["note"] = (
            "The observation window starts on or before the freeze date. Earlier outcomes may have influenced this retrospective comparison."
            if observation["start"] <= frozen["created"][:10]
            else "The observation window starts after the prediction was frozen."
        )
    return result


def report(row):
    d = row["data"]
    state = status(row)
    spec = d["protocol"]
    participants = list(d["people"].values())
    arms = []
    warnings = []
    for i, arm in enumerate(d["frozen"]["offers"]):
        assigned = [v for v in participants if v["arm"] == i]
        answers = [v["answer"] for v in assigned if "answer" in v]
        n = len(answers)
        k = sum(a["choice"] in ("buy", "accept") for a in answers)
        rate = round(100 * k / n, 3) if n else None
        gap = round(abs(arm["prediction"] - rate), 3) if n and spec["comparable"] else None
        arms.append(
            {
                **arm,
                "assigned": len(assigned),
                "missing": len(assigned) - n,
                "answered": n,
                "buys": k,
                "rate": rate,
                "interval": interval(k, n),
                "gap": gap,
                "answers": answers,
            }
        )
    total = sum(a["answered"] for a in arms)
    if total < spec["target"]:
        warnings.append("Response target has not been met.")
    if any(a["missing"] for a in arms):
        warnings.append("Some assigned participants have not responded.")
    if min(a["answered"] for a in arms) < 30:
        warnings.append("Small sample. At least one offer has fewer than 30 answers.")
    if max(a["answered"] for a in arms) - min(a["answered"] for a in arms) > 1:
        warnings.append("Response counts are imbalanced.")
    if spec["cutoff"]:
        warnings.append(
            "Retrospective cutoff is self-reported. Prior model knowledge may affect results."
        )
    notes = "Inconclusive. Collect comparable responses for every offer."
    errors = None
    if not spec["comparable"]:
        notes = "Separate audiences. Review the human sample independently."
    elif all(a["answered"] for a in arms):
        baseline = arms[0]["prediction"]
        errors = {
            "model": round(mean(a["gap"] for a in arms), 3),
            "flat": round(mean(abs(a["rate"] - baseline) for a in arms), 3),
        }
        human = sorted(range(len(arms)), key=lambda i: arms[i]["rate"], reverse=True)
        predicted = sorted(range(len(arms)), key=lambda i: arms[i]["prediction"], reverse=True)
        first, second = human[:2]
        clear = all(arms[first]["interval"][0] > arms[j]["interval"][1] for j in human[1:])
        disagreement = first != predicted[0]
        if len({(float(a["price"]) if a["price"] else None, a.get("terms", "")) for a in arms}) < 2:
            notes = "Identical customer-facing offers. Treat this as a consistency check."
        elif arms[predicted[0]]["prediction"] == arms[predicted[1]]["prediction"]:
            notes = "The model predicted a tie. There is no unique predicted leader."
        elif arms[first]["rate"] - arms[second]["rate"] < spec["effect"]:
            notes = "Inconclusive. The human lead falls below the prespecified minimum difference."
        elif total < spec["target"] or not clear:
            notes = (
                "The sample points to a different offer. "
                if disagreement
                else "The sample points to the same offer. "
            ) + "Inconclusive until the target is met and intervals separate."
        elif disagreement:
            notes = "The human sample disagrees with the predicted leader. Review objections and retest with a fresh audience."
        else:
            notes = "The human sample favors the predicted leader. Validate observed behavior before scaling."
    return {
        "id": row["id"],
        "run": row["run"],
        "revision": row["revision"],
        "state": state,
        "token": row["token"] if state == "open" else None,
        "frozen": d["frozen"],
        "protocol": spec,
        "expires": d.get("expires"),
        "closed": d.get("closed"),
        "assigned": len(participants),
        "answered": total,
        "arms": arms,
        "warnings": warnings,
        "errors": errors,
        "verdict": notes,
        "imports": [observed_report(o, d["frozen"]) for o in d["imports"]],
    }


def install(app, engine, checks, runs, project, now, identifier):
    base = "/api/projects/{pid}/market/{rid}/checks"
    t = checks

    def owned(conn, request, pid, rid):
        project(conn, request.state.owner, pid)
        run = (
            conn.execute(select(runs).where(runs.c.project == pid, runs.c.id == rid))
            .mappings()
            .first()
        )
        if not run or run["state"] != "complete":
            raise HTTPException(404, "Completed run unavailable.")
        return run["data"]

    def load(conn, request, pid, rid, cid):
        project(conn, request.state.owner, pid)
        row = (
            conn.execute(select(t).where(t.c.id == cid, t.c.project == pid, t.c.run == rid))
            .mappings()
            .first()
        )
        if not row:
            raise HTTPException(404, "Check unavailable.")
        return dict(row)

    def save(conn, row, revision):
        result = conn.execute(
            update(t)
            .where(t.c.id == row["id"], t.c.revision == revision)
            .values(data=row["data"], token=row["token"], revision=revision + 1)
        )
        if not result.rowcount:
            raise HTTPException(409, "The check changed. Refresh and retry.")
        row["revision"] = revision + 1

    @app.get(base)
    def history(request: Request, pid: str, rid: str):
        with engine.connect() as conn:
            owned(conn, request, pid, rid)
            rows = conn.execute(select(t).where(t.c.project == pid, t.c.run == rid)).mappings()
            return sorted(
                [
                    {
                        "id": r["id"],
                        "created": r["data"]["frozen"]["created"],
                        "state": status(r),
                        "verdict": report(r)["verdict"],
                    }
                    for r in rows
                ],
                key=lambda x: x["created"],
                reverse=True,
            )

    @app.post(base)
    def freeze(request: Request, pid: str, rid: str, body: Protocol):
        with engine.begin() as conn:
            run = owned(conn, request, pid, rid)
            snap = run["snapshot"]
            result = analyze(run)
            if body.target < len(snap["rows"]):
                raise HTTPException(422, "Allow at least one answer per offer.")
            if body.cutoff and body.cutoff >= datetime.now(UTC).date():
                raise HTTPException(422, "Choose a prior cutoff date.")
            inputs = snap["inputs"]
            offers = []
            for i, o in enumerate([inputs["baseline"], *inputs["variants"]]):
                shares = [r["shares"][i] for r in result["rounds"]]
                offers.append(
                    {
                        "id": i,
                        "name": snap["rows"][i]["name"],
                        "price": o["price"],
                        "terms": o.get("terms", ""),
                        "overrides": o.get("overrides", False),
                        "prediction": round(mean(shares), 3),
                        "trials": shares,
                        "feasibility": result["feasibility"][i],
                    }
                )
            frozen = {
                "created": now(),
                "offers": offers,
                "currency": inputs["currency"],
                "model": run["model"],
                "design": run["design"],
                "snapshot": snap,
                "simulation": result["verdict"],
                "seed": run["seed"],
                "facts": run["facts"],
            }
            data = {
                "protocol": body.model_dump(mode="json"),
                "frozen": frozen,
                "people": {},
                "imports": [],
            }
            row = {
                "id": identifier(),
                "project": pid,
                "run": rid,
                "token": None,
                "revision": 1,
                "data": data,
            }
            conn.execute(t.insert().values(**row))
            return report(row)

    @app.get(base + "/{cid}")
    def detail(request: Request, pid: str, rid: str, cid: str):
        with engine.connect() as conn:
            return report(load(conn, request, pid, rid, cid))

    @app.post(base + "/{cid}/analytics")
    def sync(request: Request, pid: str, rid: str, cid: str, revision: int, body: Window):
        from urllib.parse import urlencode, urlsplit
        from urllib.request import HTTPRedirectHandler, build_opener
        from urllib.request import Request as Remote

        class FixedHost(HTTPRedirectHandler):
            def redirect_request(self, *args):
                return None

        with engine.connect() as conn:
            row = load(conn, request, pid, rid, cid)
            if row["revision"] != revision:
                raise HTTPException(409, "Refresh this check.")
        if body.end < body.start or body.end > datetime.now(UTC).date():
            raise HTTPException(422, "Choose a completed period.")
        if body.connector != "csv":
            from .analytics import read

            source, csv_text = read(cid, body)
            return ingest(
                request,
                pid,
                rid,
                cid,
                revision,
                Import(**body.model_dump(exclude={"connector"}), source=source, csv_text=csv_text),
            )
        endpoint = os.getenv("FORESIGHT_ANALYTICS_URL", "")
        key = os.getenv("FORESIGHT_ANALYTICS_KEY", "")
        url = urlsplit(endpoint)
        if (
            url.scheme != "https"
            or not url.hostname
            or url.username
            or url.query
            or url.fragment
            or not key
        ):
            raise HTTPException(503, "Configure the server analytics URL and key first.")
        if body.end < body.start or body.end > datetime.now(UTC).date():
            raise HTTPException(422, "Choose a completed period.")
        params = urlencode(
            dict(
                body.model_dump(mode="json", exclude={"connector", "matched_population"}),
                check_id=cid,
            )
        )
        req = Remote(endpoint + "?" + params, headers={"Accept": "text/csv"})
        req.add_unredirected_header("Authorization", "Bearer " + key)
        try:
            with build_opener(FixedHost).open(req, timeout=20) as response:
                raw = response.read(32769)
            if len(raw) > 32768:
                raise ValueError
            payload = Import(
                **body.model_dump(exclude={"connector"}),
                source=url.hostname,
                csv_text=raw.decode("utf-8-sig"),
            )
        except (OSError, ValueError) as exc:
            raise HTTPException(502, "The analytics connection returned no usable CSV.") from exc
        return ingest(request, pid, rid, cid, revision, payload)

    @app.post(base + "/{cid}/imports")
    def ingest(request: Request, pid: str, rid: str, cid: str, revision: int, body: Import):
        with engine.begin() as conn:
            row = load(conn, request, pid, rid, cid)
            d = row["data"]
            counts = read_counts(body, len(d["frozen"]["offers"]), d["protocol"])
            meta = body.model_dump(mode="json", exclude={"csv_text"})
            if len(d["imports"]) >= 30:
                raise HTTPException(422, "This check already holds 30 observation sets.")
            if any(
                all(x[k] == meta[k] for k in ("source", "start", "end", "outcome"))
                for x in d["imports"]
            ):
                raise HTTPException(409, "This source, outcome and period are already recorded.")
            d["imports"].append({**meta, "created": now(), "counts": counts})
            save(conn, row, revision)
            return report(row)

    @app.post(base + "/{cid}/{action}")
    def access(
        request: Request,
        pid: str,
        rid: str,
        cid: str,
        revision: int,
        action: Literal["open", "close"],
    ):
        with engine.begin() as conn:
            row = load(conn, request, pid, rid, cid)
            d = row["data"]
            if action == "open" and status(row) == "frozen":
                row["token"] = secrets.token_urlsafe(32)
                d["expires"] = (
                    datetime.now(UTC) + timedelta(days=d["protocol"]["days"])
                ).isoformat()
            elif action == "close" and status(row) == "open":
                row["token"] = None
                d["closed"] = now()
            else:
                raise HTTPException(409, "This link cannot change state. Refresh the check.")
            save(conn, row, revision)
            return report(row)

    @app.post("/api/blind/{action}")
    def blind(
        request: Request, action: Literal["info", "consent", "answer"], body: Feedback | None = None
    ):
        token = request.headers.get("x-invitation", "")
        if len(token) != 43:
            raise HTTPException(404, "Invalid invitation.")
        with engine.begin() as conn:
            found = (
                conn.execute(select(t).where(t.c.token == token).with_for_update())
                .mappings()
                .first()
            )
            if not found or status(found) != "open":
                raise HTTPException(410, "This invitation has closed or expired.")
            row = dict(found)
            d = row["data"]
            spec = d["protocol"]
            people = d["people"]
            key = request.state.owner
            entry = people.get(key)
            if not entry:
                if len(people) >= spec["target"]:
                    raise HTTPException(410, "All places are assigned.")
                if action == "answer":
                    raise HTTPException(403, "Consent is required.")
                if action == "info":
                    return {"eligibility": spec["eligibility"]}
                counts = [0] * len(d["frozen"]["offers"])
                for v in people.values():
                    counts[v["arm"]] += 1
                arm = secrets.choice([i for i, n in enumerate(counts) if n == min(counts)])
                entry = {"arm": arm, "consented": now()}
                people[key] = entry
                save(conn, row, row["revision"])
            if "answer" in entry:
                return {"submitted": True}
            if action == "answer":
                if not body:
                    raise HTTPException(422, "Complete all questions.")
                positive = (
                    "buy"
                    if d["frozen"]["design"].get("behavior", "purchase") == "purchase"
                    else "accept"
                )
                if body.choice in ("buy", "accept") and body.choice != positive:
                    raise HTTPException(422, "Choice does not match the study objective.")
                entry.update(answer=body.model_dump(), submitted=now())
                save(conn, row, row["revision"])
                return {"submitted": True}
            frozen = d["frozen"]
            return {
                "behavior": frozen["design"].get("behavior", "purchase"),
                "rival": bool(frozen["design"].get("competitor")),
                "offer": visible(frozen["design"]["public_offer"], frozen["offers"][entry["arm"]]),
                "price": (
                    frozen["currency"] + " " + frozen["offers"][entry["arm"]]["price"]
                ).strip(),
            }
