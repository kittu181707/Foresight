"""Single-process durable queue for local market experiments."""

import hashlib
import logging
import threading
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from itertools import islice
from queue import Queue
from typing import Literal

from fastapi import HTTPException, Request
from sqlalchemy import JSON, Column, Integer, String, Table, select, update
from sqlalchemy.exc import IntegrityError

from . import advisor, diversity, insights, market, providers


def job_table(metadata, name="market_runs"):
    return Table(
        name,
        metadata,
        Column("id", String(64), primary_key=True),
        Column("project", String(40), index=True, nullable=False),
        Column("state", String(16), nullable=False),
        Column("created", String(50), nullable=False),
        Column("revision", Integer, nullable=False),
        Column("data", JSON, nullable=False),
    )


def infer_metered(data, keys, usage):
    with providers.measure() as meter:
        try:
            if keys[0].count(".") == 1:
                return market.panel(data, keys)
            return market.reactions(data, keys)
        finally:
            usage.update(meter)


def record(data, stage, meter, elapsed):
    stats = data.setdefault("execution", {}).setdefault(
        stage, {"seconds": 0.0, "calls": 0, "cost_count": 0, "cost_usd": 0.0}
    )
    stats["seconds"] = round(stats["seconds"] + elapsed, 3)
    for field in ("calls", "cost_count", "cost_usd"):
        stats[field] = round(stats[field] + meter.get(field, 0), 9)
    if stage in ("profiles", "decisions", "diversity"):
        data["inference_seconds"] = round(data.get("inference_seconds", 0) + elapsed, 3)
        if meter.get("cost_count"):
            data["cost_count"] = data.get("cost_count", 0) + meter["cost_count"]
            data["cost_usd"] = round(data.get("cost_usd", 0) + meter["cost_usd"], 9)


class Worker:
    def __init__(self, engine, table):
        self.engine = engine
        self.table = table
        self.queue = Queue()
        self.stop = threading.Event()

    def start(self):
        with self.engine.begin() as conn:
            conn.execute(
                update(self.table)
                .where(self.table.c.state.in_(["running", "queued"]))
                .values(state="paused", revision=self.table.c.revision + 1)
            )
        self.thread = threading.Thread(target=self.loop, daemon=True)
        self.thread.start()

    def close(self):
        self.stop.set()
        self.queue.put(None)
        self.thread.join(timeout=1)

    def loop(self):
        while not self.stop.is_set():
            rid = self.queue.get()
            if rid is None:
                return
            try:
                self.work(rid)
            except Exception:
                logging.getLogger(__name__).exception("Market job interrupted")
                with self.engine.begin() as conn:
                    conn.execute(
                        update(self.table)
                        .where(
                            self.table.c.id == rid, self.table.c.state.in_(["running", "queued"])
                        )
                        .values(state="paused", revision=self.table.c.revision + 1)
                    )

    def work(self, rid):
        t = self.table
        with self.engine.begin() as conn:
            row = (
                conn.execute(select(t).where(t.c.id == rid, t.c.state == "queued"))
                .mappings()
                .first()
            )
        if not row:
            return
        rev = row["revision"]
        data = row["data"]

        def checkpoint(state):
            nonlocal rev
            if self.stop.is_set():
                return False
            if "records" in data:
                data["progress"] = {
                    "completed": len(data["records"]),
                    "failed": len(data["errors"]),
                    **{
                        k: data.get(k)
                        for k in (
                            "attempts",
                            "stage",
                            "execution",
                            "cost_count",
                            "cost_usd",
                            "inference_seconds",
                            "diversity",
                            "notice",
                        )
                        if k in data
                    },
                }
            with self.engine.begin() as conn:
                saved = conn.execute(
                    update(t)
                    .where(t.c.id == rid, t.c.revision == rev)
                    .values(state=state, revision=rev + 1, data=data)
                )
            rev += 1
            return bool(saved.rowcount)

        def progress(state):
            if (
                state == "complete"
                and data.get("design", {}).get("automate")
                and not finish(data, checkpoint)
            ):
                return False
            return checkpoint(state)

        self.execute(data, progress)

    def parallel(self, data, checkpoint):
        # Reserve a wave before dispatch. Refill half-empty pools to avoid waiting
        # for the slowest response before submitting any more requests.
        width = providers.parallelism()
        try:
            refill = providers.refill_threshold(width)
        except ValueError as exc:
            data["notice"] = str(exc)
            checkpoint("paused")
            return
        with ThreadPoolExecutor(max_workers=width) as pool:
            # Two targeted repair waves for returned invalid profile data, never for
            # ambiguous dispatched requests. Each wave recalculates available calls.
            phases = (
                (1, "profiles"),
                (2, "profiles"),
                (2, "profiles"),
                (3, "decisions"),
                (4, "decisions"),
                (4, "decisions"),
            )
            for phase, stage in phases:
                if phase == 3 and not data.get("previous") and not data.get("diversity"):
                    try:
                        if market.model_info() != data["model"] or (
                            data.get("diversity_model")
                            and providers.model("embed") != data["diversity_model"]
                        ):
                            raise ValueError
                    except (ValueError, KeyError, OSError):
                        data["notice"] = (
                            "Restore the original provider and embedding model to resume."
                        )
                        checkpoint("paused")
                        return
                    if not diversity.screen(data, checkpoint, record):
                        return
                if phase == 4:
                    # Retry only validated-invalid decisions. Ambiguous provider
                    # failures stay paused so a dispatched call is never replayed.
                    available = data["limit"] - data["attempts"]
                    retry = [
                        k
                        for k, msg in data["errors"].items()
                        if msg == "Invalid response or inference failure"
                        and k.count(".") == 3
                        and k not in data["records"]
                        and data["tries"].get(k, 0) < 3
                    ]
                    size = 1 if data.get("batch_size", 1) == 1 else market.PROFILE_BATCH
                    pending = iter(
                        [
                            tuple(retry[start : start + size])
                            for start in range(0, len(retry), size)
                        ][: max(0, available)]
                    )
                elif phase == 2:
                    # A malformed batch can leave slots empty. Generate only those
                    # slots individually within the approved simulation ceiling.
                    count = sum(g["size"] for g in data["design"]["groups"])
                    available = (
                        data["limit"]
                        - data["attempts"]
                        - (data["steps"] - count - sum(k.count(".") == 3 for k in data["records"]))
                        - int(bool(data.get("diversity_model")))
                    )
                    pending = iter(
                        [
                            (k,)
                            for k, msg in data["errors"].items()
                            if msg == "Invalid profile slot"
                            and k not in data["records"]
                            and 0 < data["tries"].get(k, 0) < 3
                        ][: max(0, available)]
                    )
                else:
                    pending = diversity.batches(data, phase)
                active = {}
                failure = None
                exhausted = False
                invalid = 0
                while active or not exhausted:
                    if not failure and not exhausted:
                        batch = list(islice(pending, width - len(active)))
                        if not batch:
                            exhausted = True
                        else:
                            try:
                                if market.model_info() != data["model"]:
                                    raise ValueError
                            except (ValueError, KeyError, OSError):
                                failure = "Restore the original inference provider to resume."
                            if not failure:
                                data.pop("notice", None)
                                for keys in batch:
                                    for key in keys:
                                        data["tries"][key] = data["tries"].get(key, 0) + 1
                                data["attempts"] += len(batch)
                                if not checkpoint("running"):
                                    return
                                start = time.monotonic()
                                for keys in batch:
                                    usage = {}
                                    active[pool.submit(infer_metered, data, keys, usage)] = (
                                        keys,
                                        usage,
                                    )
                    if not active:
                        break
                    # Drain the outstanding requests on failure, without dispatching new work.
                    target = 0 if failure or exhausted else refill
                    while active:
                        done, _ = wait(active, return_when=FIRST_COMPLETED)
                        for f in done:
                            keys, usage = active.pop(f)
                            try:
                                results = f.result()
                                missing_label = (
                                    "Invalid profile slot"
                                    if keys[0].count(".") == 1
                                    else "Invalid response or inference failure"
                                )
                                for missing in set(keys) - results.keys():
                                    data["errors"][missing] = missing_label
                                for key, answer in results.items():
                                    answer.pop("_usd", None)
                                    data["records"][key] = answer
                                    data["errors"].pop(key, None)
                                invalid = 0
                            except providers.Deferred as exc:
                                # No usable completion: blocked before dispatch, or a rate limit.
                                for key in keys:
                                    if phase == 2:
                                        data["tries"][key] -= 1
                                    else:
                                        data["tries"].pop(key, None)
                                data["attempts"] -= 1
                                failure = str(exc)
                            except providers.RemoteFailure as exc:
                                failure = str(exc)
                                for key in keys:
                                    data["errors"][key] = failure
                            except OSError:
                                failure = "Inference outcome could not be confirmed."
                                for key in keys:
                                    data["errors"][key] = failure
                            except (
                                ValueError,
                                KeyError,
                                TypeError,
                                IndexError,
                                AttributeError,
                            ):
                                for key in keys:
                                    data["errors"][key] = (
                                        "Invalid profile slot"
                                        if phase in (1, 2)
                                        else "Invalid response or inference failure"
                                    )
                                invalid += 1
                                if invalid >= width:
                                    failure = "No valid responses in the latest requests."
                            finally:
                                record(data, stage, usage, 0)
                        if len(active) <= target:
                            break
                    record(data, stage, {}, time.monotonic() - start)
                    start = time.monotonic()
                    if not checkpoint("running"):
                        return
                    if failure and not active:
                        break
                if failure:
                    data["notice"] = (
                        failure + " Paused to limit spend. Resume skips dispatched calls."
                    )
                    checkpoint("paused")
                    return
        count = len(data["records"])
        checkpoint("complete" if count == data["steps"] else "partial" if count else "failed")

    def execute(self, data, checkpoint):
        if data["model"].get("remote"):
            return self.parallel(data, checkpoint)
        for key in market.schedule(data):
            if key in data["records"]:
                continue
            if key.count(".") == 3 and key.rsplit(".", 2)[0] not in data["records"]:
                continue
            while data["tries"].get(key, 0) < (1 if data["model"].get("remote") else 2):
                try:
                    if market.model_info() != data["model"]:
                        raise ValueError
                except (ValueError, OSError, KeyError):
                    data["notice"] = (
                        "Model unavailable or changed. Restore the frozen model to resume."
                    )
                    checkpoint("paused")
                    return
                data.pop("notice", None)
                data["tries"][key] = data["tries"].get(key, 0) + 1
                data["attempts"] += 1
                if not checkpoint("running"):
                    return
                began = time.monotonic()
                try:
                    answer = market.infer(data, key)
                    if key.count(".") == 1:
                        existing = {k: v for k, v in data["records"].items() if k.count(".") == 1}
                        if diversity.duplicates({**existing, key: answer})[0]:
                            raise ValueError("Repeated profile")
                    data["records"][key] = answer
                    data["errors"].pop(key, None)
                except (ValueError, OSError, KeyError, TypeError):
                    data["errors"][key] = "Invalid response or inference failure"
                record(
                    data,
                    "profiles" if key.count(".") == 1 else "decisions",
                    {},
                    time.monotonic() - began,
                )
                if not checkpoint("running"):
                    return
                if key in data["records"]:
                    break
        count = len(data["records"])
        checkpoint("complete" if count == data["steps"] else "partial" if count else "failed")


def report_readiness(data, state, analysis):
    """Qualify a full report independently of the simulation state."""
    arm = data.get("previous", {}).get("arm") or analysis["winner"] or 1
    missing = [
        stage
        for stage, value in (
            ("themes", data.get("themes", {}).get(str(arm))),
            ("diagnosis", data.get("diagnostic")),
            ("playbook", data.get("advice")),
        )
        if value is None
    ]
    if not data.get("design", {}).get("automate"):
        status = "not_requested"
    elif state in {"ready", "queued", "running", "paused"}:
        status = "pending"
    elif state == "complete" and not missing:
        status = "ready"
    else:
        status = "incomplete"
    return {"status": status, "missing": missing}


def finish(data, checkpoint):
    # Reserve optional paid stages before dispatch so resuming never repeats a charge.
    analysis = market.analyze(data)
    arm = data.get("previous", {}).get("arm") or analysis["winner"] or 1
    for stage in ("themes", "diagnostic", "playbook"):
        if stage in data.setdefault("reserved_stages", []):
            continue
        data["reserved_stages"].append(stage)
        data["stage"] = stage
        if not checkpoint("running"):
            return False
        started = time.monotonic()
        try:
            with providers.measure() as meter:
                if stage == "themes":
                    data["themes"] = {str(arm): insights.all_themes(data, arm)}
                elif stage == "diagnostic":
                    data["diagnostic"] = advisor.diagnose(data)
                else:
                    data["advice"] = advisor.generate(data)
        except (
            HTTPException,
            ValueError,
            KeyError,
            TypeError,
            OSError,
            IndexError,
            AttributeError,
        ):
            data.setdefault("stage_errors", []).append(stage)
        finally:
            record(data, stage, meter, time.monotonic() - started)
        if not checkpoint("running"):
            return False
    data.pop("stage", None)
    missed = [
        s
        for s, k in (("themes", "themes"), ("diagnostic", "diagnostic"), ("playbook", "advice"))
        if not data.get(k)
    ]
    if missed:
        data["notice"] = (
            "Simulation complete. Unavailable stages: "
            + ", ".join(missed)
            + ". Review provider settings before retrying manually."
        )
    return True


def prepare_recovery(data, rid):
    # Work on the loaded JSON snapshot. The parent remains immutable.
    if data["model"] != market.model_info():
        raise ValueError("Restore the original simulation model before recovery.")
    missing = [k for k in market.schedule(data) if k not in data["records"]]
    profiles = sum(k.count(".") == 1 for k in missing)
    if not missing:
        raise ValueError("No missing steps.")
    preserved = [k for k in data["records"] if k.count(".") == 1]
    extra = (
        providers.analysis_calls((len(preserved) + profiles) * data["design"]["repeats"])
        if data["design"].get("automate")
        else 0
    )
    cap = providers.max_calls() - extra
    if data["model"].get("remote") and len(missing) > cap:
        raise ValueError("Recovery would exceed the server call limit.")
    for k in (
        "stage",
        "progress",
        "cost_usd",
        "cost_count",
        "execution",
        "inference_seconds",
        "themes",
        "advice",
        "diagnostic",
        "reserved_stages",
        "stage_errors",
        "notice",
        "screened",
        "screen_flags",
        "advising",
        "report_retry",
    ):
        data.pop(k, None)
    if profiles:
        data.pop("diversity", None)
    data.update(
        batch_size=1,
        profile_batches=profiles,
        attempts=0,
        tries={},
        errors={},
        limit=min(len(missing) + profiles + 2, cap)
        if data["model"].get("remote")
        else len(missing) * 2,
        recovery={
            "parent": rid,
            "preserved": preserved,
            "missing": len(missing),
            "depth": data.get("recovery", {}).get("depth", 0) + 1,
        },
    )
    return data


def install(app, worker, project, now):
    t = worker.table
    base = "/api/projects/{pid}/market"

    def get(conn, pid, rid):
        row = conn.execute(select(t).where(t.c.project == pid, t.c.id == rid)).mappings().first()
        if not row:
            raise HTTPException(404, "Run not found.")
        return dict(row)

    insights.install(app, worker, project, get)
    advisor.install(app, worker, project, get)

    def view(row):
        analysis = market.analyze(row["data"])
        return {
            **row,
            "analysis": analysis,
            "report": report_readiness(row["data"], row["state"], analysis),
        }

    @app.get(base)
    def history(request: Request, pid: str):
        with worker.engine.connect() as conn:
            project(conn, request.state.owner, pid)
            return [
                dict(r)
                for r in conn.execute(
                    select(
                        t.c.id,
                        t.c.created,
                        t.c.state,
                        t.c.data["design"]["behavior"].as_string().label("behavior"),
                        t.c.data["design"]["competitor"].as_string().label("competitor"),
                    )
                    .where(t.c.project == pid)
                    .order_by(t.c.created.desc())
                ).mappings()
            ]

    @app.get(base + "/{rid}/progress")
    def progress(request: Request, pid: str, rid: str):
        with worker.engine.connect() as conn:
            project(conn, request.state.owner, pid)
            row = (
                conn.execute(
                    select(t.c.state, t.c.revision, t.c.data["progress"].label("progress")).where(
                        t.c.project == pid, t.c.id == rid
                    )
                )
                .mappings()
                .first()
            )
            if not row:
                raise HTTPException(404, "Run not found.")
            return dict(row)

    @app.get(base + "/{rid}")
    def replay(request: Request, pid: str, rid: str):
        with worker.engine.connect() as conn:
            project(conn, request.state.owner, pid)
            return view(get(conn, pid, rid))

    @app.post(base)
    def preview(request: Request, pid: str, body: market.Design):
        owner = request.state.owner
        rid = hashlib.sha256((pid + body.nonce).encode()).hexdigest()
        with worker.engine.connect() as conn:
            doc = project(conn, owner, pid)
        try:
            data = market.freeze(doc, body)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        except (OSError, KeyError) as exc:
            raise HTTPException(503, "Check the configured inference provider.") from exc
        try:
            with worker.engine.begin() as conn:
                if project(conn, owner, pid)["revision"] != body.revision:
                    raise HTTPException(409, "Reload the project.")
                conn.execute(
                    t.insert().values(
                        id=rid, project=pid, state="ready", created=now(), revision=1, data=data
                    )
                )
        except IntegrityError:
            pass
        with worker.engine.connect() as conn:
            row = get(conn, pid, rid)
            if row["data"]["design"] != body.model_dump():
                raise HTTPException(409, "Preview inputs changed.")
            return view(row)

    @app.post(base + "/{rid}/recover")
    def recover(request: Request, pid: str, rid: str):
        child = hashlib.sha256((rid + ":recover").encode()).hexdigest()
        try:
            with worker.engine.begin() as conn:
                doc = project(conn, request.state.owner, pid)
                parent = get(conn, pid, rid)
                if conn.scalar(select(t.c.id).where(t.c.id == child, t.c.project == pid)):
                    return view(get(conn, pid, child))
                if (
                    parent["state"] not in ("partial", "failed")
                    or parent["data"]["design"]["revision"] != doc["revision"]
                ):
                    raise HTTPException(
                        409, "Recovery needs an incomplete study and its unchanged baseline."
                    )
                try:
                    data = prepare_recovery(parent["data"], rid)
                except (OSError, KeyError, ValueError) as exc:
                    raise HTTPException(
                        409, "Check the original provider, model and call limit."
                    ) from exc
                data["design"]["nonce"] = child[:32]
                conn.execute(
                    t.insert().values(
                        id=child, project=pid, state="ready", created=now(), revision=1, data=data
                    )
                )
        except IntegrityError:
            pass
        with worker.engine.connect() as conn:
            return view(get(conn, pid, child))

    @app.post(base + "/{rid}/iterate")
    def iterate(
        request: Request, pid: str, rid: str, price_arm: int | None = None, price: str | None = None
    ):
        from . import pricing

        if (price_arm is None) != (price is None):
            raise HTTPException(422, "Select an offer and its screened price.")
        # Each approved price experiment and the terms pivot have distinct immutable children.
        suffix = ":pivot" if price_arm is None else f":price:{price_arm}:{price}"
        child = hashlib.sha256((rid + suffix).encode()).hexdigest()
        with worker.engine.connect() as conn:
            doc = project(conn, request.state.owner, pid)
            parent = get(conn, pid, rid)
            if conn.scalar(select(t.c.id).where(t.c.id == child, t.c.project == pid)):
                return view(get(conn, pid, child))
        data = parent["data"]
        advice = data.get("advice") or {}
        if parent["state"] != "complete" or (
            price_arm is None
            and (advice.get("recommendation") != "Pivot" or not advice.get("revision_terms"))
        ):
            raise HTTPException(409, "A completed pivot with revised terms is required.")
        if doc["revision"] != data["design"]["revision"]:
            raise HTTPException(409, "The baseline changed. Start a fresh experiment.")
        try:
            current_model = market.model_info()
        except (ValueError, OSError, KeyError) as exc:
            raise HTTPException(503, "Check inference configuration.") from exc
        if current_model != data["model"]:
            raise HTTPException(
                409, "Restore the original simulation model for a matched revision."
            )
        snap = data["snapshot"]
        analysis = market.analyze(data)
        arm = advice.get("revision_arm") or analysis["winner"] or 1
        if price_arm is not None:
            if not 1 <= price_arm <= len(snap["inputs"]["variants"]):
                raise HTTPException(422, "Unknown price experiment.")
            arm = price_arm
        new_calls = analysis["profiles"] * data["design"]["repeats"]
        if (
            data["model"].get("remote")
            and new_calls + providers.analysis_calls(new_calls) > providers.max_calls()
        ):
            raise HTTPException(422, "The revision exceeds the current server limit.")
        variant = snap["inputs"]["variants"][arm - 1]
        prior_choices = {
            key.rsplit(".", 1)[0]: answer["choice"]
            for key, answer in data["records"].items()
            if key.count(".") == 3 and int(key.split(".")[-1]) == arm
        }
        data["previous"] = {
            "choices": prior_choices,
            "id": rid,
            "arm": arm,
            "terms": variant.get("terms", ""),
            "price": variant.get("price"),
            "offer": snap["rows"][arm]["name"],
            "shares": [r["shares"][arm] for r in analysis["rounds"]],
            "iteration": data.get("previous", {}).get("iteration", 0) + 1,
        }
        if price_arm is not None:
            try:
                pricing.apply(data, arm, price)
            except ValueError as exc:
                raise HTTPException(409, str(exc)) from exc
        else:
            variant.update(terms=advice["revision_terms"])
        if not snap["version"]:
            variant["overrides"] = True
        variant["name"] = (
            "Revision "
            + str(data["previous"]["iteration"])
            + " · "
            + variant["name"].split(" · ")[-1]
        )[:64]
        snap["rows"][arm]["name"] = variant["name"]
        row = snap["rows"][arm]
        if price_arm is None:
            row["changes"] = list(dict.fromkeys([*row["changes"], "terms"]))
        if not snap["version"]:
            data["design"].update(proposal=variant["terms"], levers={})
        data["design"]["automate"] = True
        data["design"]["nonce"] = child[:32]
        data["records"] = {
            k: v
            for k, v in data["records"].items()
            if k.count(".") == 1 or int(k.split(".")[-1]) != arm
        }
        for k in (
            "recovery",
            "progress",
            "cost_usd",
            "cost_count",
            "inference_seconds",
            "execution",
            "diagnostic",
            "notice",
            "advice",
            "themes",
            "reserved_stages",
            "stage_errors",
            "stage",
            "advising",
            "report_retry",
        ):
            data.pop(k, None)
        data.update(
            tries={},
            attempts=0,
            errors={},
            limit=new_calls if data["model"].get("remote") else new_calls * 2,
        )
        try:
            with worker.engine.begin() as conn:
                if project(conn, request.state.owner, pid)["revision"] != doc["revision"]:
                    raise HTTPException(409, "Refresh the study.")
                conn.execute(
                    t.insert().values(
                        id=child, project=pid, state="queued", created=now(), revision=1, data=data
                    )
                )
            worker.queue.put(child)
        except IntegrityError:
            pass
        with worker.engine.connect() as conn:
            return view(get(conn, pid, child))

    @app.post(base + "/{rid}/stress")
    def sensitivity(request: Request, pid: str, rid: str, body: market.Stress):
        with worker.engine.connect() as conn:
            project(conn, request.state.owner, pid)
            row = get(conn, pid, rid)
        if row["state"] != "complete":
            raise HTTPException(409, "Complete the run first.")
        try:
            return market.stress(row["data"], body)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.post(base + "/{rid}/{action}")
    def control(
        request: Request,
        pid: str,
        rid: str,
        action: Literal["approve", "cancel", "resume"],
        revision: int,
    ):
        with worker.engine.begin() as conn:
            doc = project(conn, request.state.owner, pid)
            row = get(conn, pid, rid)
            if (
                row["state"]
                not in {
                    "approve": ["ready"],
                    "cancel": ["queued", "running", "paused"],
                    "resume": ["paused", "cancelled"],
                }[action]
            ):
                return view(row)
            if action != "cancel" and revision != row["revision"]:
                raise HTTPException(409, "Refresh the run before continuing.")
            if action == "approve" and doc["revision"] != row["data"]["design"]["revision"]:
                raise HTTPException(409, "The project changed. Create a fresh preview.")
            state = "cancelled" if action == "cancel" else "queued"
            where = [t.c.id == rid, t.c.revision == row["revision"]]
            if action == "cancel":
                where = [t.c.id == rid, t.c.state.in_(["queued", "running", "paused"])]
            changed = conn.execute(
                update(t).where(*where).values(state=state, revision=t.c.revision + 1)
            )
            row = get(conn, pid, rid)
        if changed.rowcount and state == "queued":
            worker.queue.put(rid)
        return view(row)
