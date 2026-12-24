import os
import secrets
import time
from threading import Event

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from foresight import market
from foresight.main import create_app


@pytest.fixture
def prepared(tmp_path, monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    monkeypatch.setenv("FORESIGHT_BATCH_PROFILES", "0")
    monkeypatch.delenv("FORESIGHT_ACCESS_CODE", raising=False)
    monkeypatch.setattr(
        market, "model_info", lambda: {"name": "test", "digest": "test", "prompt": market.PROMPT}
    )
    monkeypatch.setattr(market, "lab_info", market.model_info)
    db = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'test.db'}"
    with TestClient(create_app(db), headers={"X-Foresight": "workspace"}) as c:
        intro = {"question": "private question", "objective": "private objective"}
        p = c.post("/api/projects", json=intro).json()
        path = "/api/projects/" + p["id"]
        assert c.put(
            path,
            json={
                **intro,
                "facts": {"offer": {"value": "private description"}},
                "revision": 1,
                "confirm": True,
            },
        ).is_success
        p = c.post(
            path + "/compare?save=true",
            json={
                "revision": 2,
                "currency": "USD",
                "units": 1,
                "baseline": {"price": "20", "cost": "7", "capacity": 1},
                "variants": [
                    {"name": "private variant", "price": "15", "cost": "6", "capacity": 3}
                ],
            },
        ).json()
        design = {
            "revision": 3,
            "version": 1,
            "nonce": secrets.token_hex(16),
            "public_offer": "Public trial",
            "groups": [
                {"name": "A", "brief": "ski", "weight": 65, "size": 1},
                {"name": "B", "brief": "sail", "weight": 35, "size": 1},
            ],
            "repeats": 2,
            "constraint": "contribution",
        }
        yield c, path + "/market", design, p


def response(run, key):
    if key.count(".") == 1:
        group = run["design"]["groups"][int(key.split(".")[0])]
        return {
            "goal": "learn " + group["brief"],
            "constraint": "daytime",
            "alternative": "other",
            "maximum": None,
        }
    group, _, _, arm = key.split(".")
    bought = group == arm
    return {
        "choice": "buy" if bought else "decline",
        "reason": "Test choice",
        "passage": "Public trial",
        "evidence": "offer",
        "understood": "Included",
        "unclear": "None",
        "concern": "None" if bought else "Price",
        "sentiment": "positive" if bought else "negative",
        "sentiment_score": 0.6 if bought else -0.6,
        "recommendation": 9 if bought else 3,
        "engagement": "maintain",
    }


def filled(design, p):
    run = market.freeze(p, market.Design(**design))
    for key in market.schedule(run):
        run["records"][key] = response(run, key)
    return run


def test_paired_replay_sensitivity_and_exclusions(prepared):
    _, _, design, p = prepared
    run = filled(design, p)
    original = market.analyze(run)
    assert original["winner"] == 0
    assert original["rounds"][0]["shares"] == [65, 35]
    assert market.stress(run, market.Stress(weights=[10, 90], costs=["7", "6"]))["winner"] == 1
    assert market.stress(run, market.Stress(weights=[10, 90], costs=["7", "15"]))["winner"] is None
    assert market.analyze(run) == original
    records = run["records"]
    records["0.0.1.0"]["choice"] = "decline"
    assert market.analyze(run)["winner"] is None
    records["1.0.0.0"]["choice"] = "buy"
    assert market.analyze(run)["rounds"][0]["sales"][0] == 1
    del records["0.0.0.1"]
    trial = market.analyze(run)["rounds"][0]
    assert trial["valid"] == [2, 1] and trial["matched"] == 1 and trial["shares"] is None
    assert trial["buys"] == [1, 1]
    run["design"]["repeats"] = 1
    records["0.0.0.1"] = response(run, "0.0.0.1")
    assert market.analyze(run)["winner"] is None


def test_isolated_inputs_and_rejected_outputs(prepared, monkeypatch):
    _, _, design, p = prepared
    run = filled(design, p)
    first = market.payload(run, "0.0.0.0")[2]
    second = market.payload(run, "0.0.0.1")[2]
    assert first["customer"] == second["customer"]
    assert first["price"] == "USD 20" and second["price"] == "USD 15"
    assert set(first) == {"price", "offer", "customer"} and "private" not in str(first)
    with pytest.raises(ValidationError):
        market.Choice(
            choice="buy",
            understood="ok",
            reason="ok",
            unclear="none",
            concern="none",
            evidence="invented",
            sentiment="neutral",
            sentiment_score=0,
            recommendation=5,
        )
    run["records"]["0.0"]["maximum"] = 10
    answer = market.Choice(
        choice="buy",
        understood="ok",
        reason="ok",
        unclear="none",
        concern="none",
        evidence="price",
        sentiment="neutral",
        sentiment_score=0,
        recommendation=5,
    )
    monkeypatch.setattr(
        market,
        "complete",
        lambda *_: {"done": True, "message": {"content": answer.model_dump_json()}},
    )
    with pytest.raises(ValueError, match="maximum"):
        market.infer(run, "0.0.0.0")


def wait_for(c, url, state):
    for _ in range(160):
        data = c.get(url).json()
        if data["state"] == state:
            return data
        time.sleep(0.05)
    pytest.fail(str(data))


def test_cancel_resume_and_ownership(prepared, monkeypatch):
    c, path, design, _ = prepared
    started, release = Event(), Event()

    def slow(run, key):
        started.set()
        release.wait(timeout=4)
        return response(run, key)

    monkeypatch.setattr(market, "infer", slow)
    r = c.post(path, json=design).json()
    assert r["state"] == "ready" and r["data"]["limit"] == 20
    assert c.post(path, json=design).json() == r
    assert c.post(path, json={**design, "public_offer": "changed"}).status_code == 409
    url = path + "/" + r["id"]
    assert c.post(url + "/approve?revision=1").is_success
    assert started.wait(timeout=3)
    assert c.post(url + "/approve?revision=1").json()["state"] == "running"
    cancelled = c.post(url + "/cancel?revision=1").json()
    release.set()
    assert cancelled["state"] == "cancelled"
    assert c.post(url + "/resume?revision=" + str(cancelled["revision"])).is_success
    saved = wait_for(c, url, "complete")
    assert saved["data"]["attempts"] == 11
    assert c.get(url).json() == saved
    assert (
        c.post(url + "/stress", json={"weights": [20, 80], "costs": ["7", "6"]}).json()["winner"]
        == 1
    )
    cookies = dict(c.cookies)
    c.cookies.clear()
    assert c.get(url).status_code == 404
    assert c.post(url + "/approve?revision=1").status_code == 404
    c.cookies.update(cookies)
    assert c.delete(path.removesuffix("/market") + "?revision=3").is_success
    assert c.get(url).status_code == 404


def test_bounded_retry_and_missing_profiles(prepared, monkeypatch):
    c, path, design, _ = prepared

    def broken(run, key):
        if key == "0.0":
            raise ValueError
        return response(run, key)

    monkeypatch.setattr(market, "infer", broken)
    r = c.post(path, json=design).json()
    url = path + "/" + r["id"]
    c.post(url + "/approve?revision=1")
    result = wait_for(c, url, "partial")
    assert result["data"]["tries"]["0.0"] == 2
    assert result["analysis"]["winner"] is None
    assert result["analysis"]["rounds"][0]["matched"] == 1
    design["groups"][0]["weight"] = 45
    assert c.post(path, json=design).status_code == 422


def test_model_drift_pauses_without_spending_budget(prepared, monkeypatch):
    c, path, design, _ = prepared
    ready = c.post(path, json=design).json()
    url = path + "/" + ready["id"]
    original = market.model_info
    monkeypatch.setattr(market, "model_info", lambda: {"digest": "changed"})
    c.post(url + "/approve?revision=1")
    paused = wait_for(c, url, "paused")
    assert paused["data"]["attempts"] == 0
    monkeypatch.setattr(market, "model_info", original)
    monkeypatch.setattr(market, "infer", response)
    c.post(url + "/resume?revision=" + str(paused["revision"]))
    assert wait_for(c, url, "complete")["data"]["attempts"] == 10


def test_identical_public_prices_cannot_produce_a_winner(prepared):
    _, _, design, p = prepared
    run = filled(design, p)
    run["snapshot"]["inputs"]["variants"][0]["price"] = "20.00"
    assert market.analyze(run)["winner"] is None


@pytest.fixture
def completed(prepared, monkeypatch):
    c, path, design, _ = prepared

    monkeypatch.setattr(market, "infer", response)
    r = c.post(path, json=design).json()
    url = path + "/" + r["id"]
    c.post(url + "/approve?revision=1")
    wait_for(c, url, "complete")
    yield c, url


def test_blind_recruitment_import_and_freeze(completed):
    c, run = completed
    checks = run + "/checks"
    spec = {"target": 4, "days": 1, "eligibility": "Participants", "effect": 5, "comparable": True}
    frozen = c.post(checks, json=spec).json()
    path = checks + "/" + frozen["id"]
    opened = c.post(path + "/open?revision=1").json()
    headers = {"X-Invitation": opened["token"]}
    owner = dict(c.cookies)
    c.cookies.clear()
    assert c.get(path).status_code == 404
    assert c.get(run + "/lab").status_code == 404
    prices = []
    for _ in range(2):
        c.cookies.clear()
        assert c.post("/api/blind/info", headers=headers).json() == {
            "eligibility": spec["eligibility"]
        }
        assert c.post("/api/blind/answer", headers=headers).status_code == 403
        offer = c.post("/api/blind/consent", headers=headers).json()
        assert set(offer) == {"offer", "price", "behavior", "rival"}
        assert offer["behavior"] == "purchase" and offer["rival"] is False
        prices.append(offer["price"])
        assert c.post("/api/blind/consent", headers=headers).json() == offer
        body = {"choice": "defer", "understood": "visible", "unclear": "none"}
        for _attempt in range(2):
            assert c.post("/api/blind/answer", json=body, headers=headers).json() == {
                "submitted": True
            }
    assert len(set(prices)) == 2
    c.cookies.clear()
    c.cookies.update(owner)
    detail = c.get(path).json()
    assert detail["answered"] == detail["assigned"] == 2
    assert detail["frozen"] == frozen["frozen"] and "Inconclusive" in detail["verdict"]
    assert c.post(path + "/close?revision=2").status_code == 409
    closed = c.post(path + "/close?revision=" + str(detail["revision"])).json()
    assert closed["state"] == "closed"
    assert c.post("/api/blind/info", headers=headers).status_code == 410
    data = {
        "source": "QA",
        "start": "2025-01-01",
        "end": "2025-01-02",
        "outcome": "signups",
        "csv_text": "variant_id,exposures,events\n0,1,2\n1,0,0",
    }
    ingest = path + "/imports?revision=" + str(closed["revision"])
    assert c.post(ingest, json=data).status_code == 422
    data["csv_text"] = data["csv_text"].replace("0,1,2", "0,2,1")
    result = c.post(ingest, json=data).json()
    assert [x["rate"] for x in result["imports"][0]["counts"]] == [50, None]
    assert result["frozen"] == frozen["frozen"]
    assert c.post(ingest, json=data).status_code == 409


def test_scenarios_and_agent_isolation(completed, monkeypatch):
    from foresight import lab, signals

    c, run = completed
    calls = []

    def ask(data, schema, task, context, seed):
        calls.append(context)
        if schema is lab.scenarios.Decision:
            assert set(context) == {"visible", "customer"}
            return {"reason": "Testing", "choice": "buy", "evidence": "price"}
        finding = {"finding": "Result", "limitation": "Test", "references": [1]}
        if schema is lab.Strategy:
            finding["focus"] = ["ScenarioTimeline"]
        if schema is lab.Audience:
            finding.update(segment="Segment", brief="Group")
        return schema.model_validate(finding).model_dump()

    monkeypatch.setattr(lab, "ask", ask)
    monkeypatch.setattr(
        signals,
        "sources",
        lambda _: ([{"id": 1, "excerpt": "A price", "published": None, "kind": "QA"}], []),
    )
    plan = {
        "nonce": secrets.token_hex(16),
        "query": "Check",
        "country": "",
        "indicator": "",
        "urls": [],
        "news": True,
        "store": False,
        "brave": False,
        "trial": 1,
        "rounds": 2,
        "peers": 0,
        "rival": {"name": "Alternative", "price": "21", "reaction": "match", "reduction": 0},
        "grid": {
            "low": "1",
            "high": "100",
            "step": ".01",
            "fixed": "1",
            "target": "1",
            "volumes": [1, 2],
        },
    }
    path = run + "/lab"
    assert c.post(path, json={**plan, "peers": 50}).status_code == 422
    preview = c.post(path, json=plan).json()
    assert preview["data"]["settings"]["grid"]["step"] == "0.01"
    assert not calls
    assert preview["data"]["search"]["rows"][0]["minimum"] == "9.00"
    assert preview["data"]["search"]["rows"][1]["status"] == "Exceeds capacity"
    url = path + "/" + preview["id"]
    c.post(url + "/approve?revision=1")
    result = wait_for(c, url, "complete")
    assert set(result["data"]["reports"]) == set(lab.ROLES)
    assert result["timeline"][-1]["arms"][0]["counts"] == {"buy": 1, "waitlist": 1}
    assert result["timeline"][-1]["arms"][1]["rival"] == "15.00"
    assert len(c.get(path).json()) == 1
    assert c.get(url).json() == result
    c.cookies.clear()
    assert c.get(url).status_code == 404


def test_missing_sources_and_invalid_citations(completed, monkeypatch):
    from foresight import lab, signals

    c, run = completed
    monkeypatch.setattr(signals, "sources", lambda _: ([], ["No data"]))
    monkeypatch.setattr(lab, "ask", lambda *_: {"finding": "Untrusted", "references": [999]})
    plan = {
        "nonce": secrets.token_hex(16),
        "query": "Check",
        "country": "",
        "indicator": "",
        "urls": [],
        "news": True,
        "store": False,
        "brave": False,
        "trial": 1,
        "rounds": 1,
        "peers": 0,
    }
    path = run + "/lab"
    r = c.post(path, json=plan).json()
    url = path + "/" + r["id"]
    c.post(url + "/approve?revision=1")
    result = wait_for(c, url, "partial")
    assert result["data"]["attempts"] == 4
    assert not any(result["data"]["reports"].values())


def test_peer_controls_are_matched_and_opt_in(prepared):
    from foresight import scenarios

    _, _, design, project = prepared
    design["groups"] = [{**design["groups"][0], "size": 2, "weight": 100}]
    run = filled(design, project)
    settings = {"rounds": 2, "trial": 1, "peers": 100, "rival": None}
    sim = scenarios.initialize(run, settings)
    data = {
        "simulation": sim,
        "seed": run["seed"],
        "settings": settings,
        "currency": "USD",
        "offer": "Public trial",
    }
    sim["arms"][0]["initial"]["0.0"]["choice"] = "buy"
    sim["arms"][0]["initial"]["0.1"]["choice"] = "defer"
    assert scenarios.paths(settings) == ["control", "peers"]
    original = scenarios.context(data, "control", 2, 0, "0.1")
    exposed = scenarios.context(data, "peers", 2, 0, "0.1")
    assert exposed.pop("peers").startswith("1 of 1")
    assert original == exposed
    assert scenarios.context(data, "control", 2, 0, "0.0") is None
    settings["peers"] = 0
    assert scenarios.paths(settings) == ["control"]


def test_free_read_retries_without_repeating_paid_search(monkeypatch):
    import io

    from foresight import signals

    attempts = []

    def transient(req, timeout):
        attempts.append(req.full_url)
        if len(attempts) == 1:
            raise TimeoutError
        return io.BytesIO(b"retrieved")

    monkeypatch.setattr(signals, "urlopen", transient)
    monkeypatch.setattr(signals.time, "sleep", lambda _: None)
    assert signals.fetch("https://example.org") == b"retrieved"
    assert len(attempts) == 2
    attempts.clear()
    with pytest.raises(TimeoutError):
        signals.fetch("https://example.org", {"X-Subscription-Token": "test"})
    assert len(attempts) == 1


def test_small_controlled_grid_matches_enumeration(prepared):
    from decimal import Decimal

    from foresight.scenarios import search

    _, _, _, project = prepared
    for maximum in ("3", "20", "100"):
        grid = {
            "low": "0",
            "high": maximum,
            "step": "0.25",
            "fixed": "3",
            "target": "4",
            "volumes": [1, 2, 3],
        }
        report = search(project["comparisons"][0], grid)
        for row in report["rows"]:
            cost, cap = [(7, 1), (6, 3)][row["arm"]]
            prices = [Decimal(i) / 4 for i in range(int(maximum) * 4 + 1)]
            minimum = next(
                (p for p in prices if row["units"] <= cap and (p - cost) * row["units"] - 3 >= 4),
                None,
            )
            assert row["minimum"] == (format(minimum, ".2f") if minimum is not None else None)


def test_offer_terms_persist_across_equal_price_trials(prepared):
    from foresight import insights
    from foresight.comparison import Comparison, calculate

    _, _, design, doc = prepared
    snap = doc["comparisons"][0]
    values = snap["inputs"]
    option = values["variants"][0]
    option.update(values["baseline"], terms="Includes offline access")
    snap["rows"] = calculate(Comparison.model_validate(values))
    assert snap["rows"][1]["changes"] == ["terms"]
    run = filled(design, doc)
    assert market.payload(run, "0.0.0.0")[2]["offer"] == "Public trial"
    assert market.payload(run, "0.0.0.1")[2]["offer"].endswith(option["terms"])
    assert market.analyze(run)["winner"] == 0
    metrics = insights.indicators(run)
    assert metrics[1]["weighted"] == 35
    assert metrics[1]["changed"] == 100
    assert metrics[1]["net"] == 0
    assert metrics[1]["recommendation"] == 0
    assert metrics[1]["adopt"] == 50
    assert metrics[1]["abandon"] == 50
    del run["records"]["0.0.0.1"]
    assert insights.indicators(run)[0]["weighted"] is None
    assert insights.indicators(run)[0]["coverage"] == 75


def test_population_ceiling_and_remote_budget(prepared, monkeypatch):
    _, _, design, doc = prepared
    monkeypatch.setattr(market, "model_info", lambda: {"remote": "example.invalid"})
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    design["groups"][0]["size"] = 99
    data = market.freeze(doc, market.Design(**design))
    assert data["steps"] == len(list(market.schedule(data))) == 500
    assert data["limit"] == 580
    design["groups"][0]["size"] = 100
    with pytest.raises(ValueError, match="100 profiles"):
        market.freeze(doc, market.Design(**design))


def test_unverified_discovery_quotes_are_removed(prepared, monkeypatch):
    import json

    from foresight import discovery

    client, path, design, _ = prepared
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "Public page",
                    "excerpt": "Public plan",
                    "url": "https://example.invalid",
                    "captured": "today",
                }
            ],
            [],
        ),
    )
    monkeypatch.setattr(
        market,
        "complete",
        lambda *_: {
            "message": {
                "content": json.dumps(
                    {
                        "claims": [{"topic": "Pricing", "source": 1, "quote": "Unsupported"}],
                        "segments": [],
                    }
                )
            }
        },
    )
    payload = {
        "revision": design["revision"],
        "query": "plan",
        "country": "",
        "url": "",
        "news": True,
        "store": False,
        "brave": False,
        "demographics": False,
    }
    response = client.post(path.removesuffix("/market") + "/discover", json=payload)
    assert response.is_success
    doc = response.json()
    assert doc["confirmed"] is None
    assert doc["sources"][-1]["research"]["claims"] == []
    assert doc["sources"][-1]["research"]["gaps"]


def test_discovery_accepts_twenty_five_claims(prepared, monkeypatch):
    import json

    from foresight import discovery

    client, path, design, _ = prepared
    excerpt = " ".join(f"Public plan detail {i}." for i in range(25))
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "Public page",
                    "excerpt": excerpt,
                    "url": "https://example.invalid",
                    "captured": "today",
                }
            ],
            [],
        ),
    )
    calls = {"n": 0}

    def complete(*_):
        calls["n"] += 1
        if calls["n"] == 1:
            return {
                "message": {
                    "content": json.dumps(
                        {
                            "claims": [
                                {
                                    "topic": "Product",
                                    "source": 1,
                                    "quote": f"Public plan detail {i}.",
                                }
                                for i in range(25)
                            ],
                            "customer_locations": [],
                            "industry": None,
                        }
                    )
                }
            }
        return {
            "message": {
                "content": json.dumps(
                    {
                        "segments": [
                            {
                                "name": "Current members",
                                "brief": "People already using the public plan.",
                                "source": 1,
                                "weight": 100,
                            }
                        ]
                    }
                )
            }
        }

    monkeypatch.setattr(market, "complete", complete)
    payload = {
        "revision": design["revision"],
        "query": "plan",
        "country": "",
        "url": "",
        "news": True,
        "store": False,
        "brave": False,
        "demographics": False,
    }
    response = client.post(path.removesuffix("/market") + "/discover", json=payload)
    assert response.is_success, response.text
    research = response.json()["sources"][-1]["research"]
    assert len(research["claims"]) == 25
    assert research["segments"]
    assert "No complete audience proposal. Define groups manually." not in research["gaps"]
    assert not any("at most 24 items" in gap for gap in research["gaps"])


def test_concept_uses_no_price(prepared):
    from foresight import insights

    _, _, design, doc = prepared
    design.update(version=0, proposal="Additional access", constraint="none")
    run = filled(design, doc)
    assert "price" not in market.payload(run, "0.0.0.1")[2]
    assert market.payload(run, "0.0.0.1")[2]["offer"].endswith("Additional access")
    assert insights.indicators(run)[1]["aboveBudget"] is None
    assert market.analyze(run)["winner"] == 0


def test_cloud_schema_keeps_maximum_and_one_attempt(prepared, monkeypatch):
    from foresight import jobs, providers

    _, _, design, doc = prepared
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    # This fixture substitutes inference only. Keep the independent embedding gateway offline.
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    monkeypatch.setattr(market, "model_info", lambda: providers.info("market", market.PROMPT))
    assert "maximum" in providers.strict_schema(market.Profile.model_json_schema())["required"]
    run = market.freeze(doc, market.Design(**design))

    def answer(data, key):
        if key.count(".") == 3:
            assert key.rsplit(".", 2)[0] in data["records"]
        return response(data, key)

    monkeypatch.setattr(market, "infer", answer)
    states = []
    jobs.Worker(None, None).execute(run, lambda state: states.append(state) or True)
    assert states[-1] == "complete"
    assert run["attempts"] == run["steps"] == len(run["records"])
    assert "offline-unit-test" not in str(run)


def test_invalid_decision_is_repaired_twice(prepared, monkeypatch):
    from foresight import jobs, providers

    _, _, design, doc = prepared
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    monkeypatch.setattr(market, "model_info", lambda: providers.info("market", market.PROMPT))
    run = market.freeze(doc, market.Design(**design))
    failed = {"n": 0}

    def answer(data, key):
        if key == "0.0.0.0" and failed["n"] < 2:
            failed["n"] += 1
            raise ValueError("bad json")
        return response(data, key)

    monkeypatch.setattr(market, "infer", answer)
    states = []
    jobs.Worker(None, None).execute(run, lambda state: states.append(state) or True)
    assert states[-1] == "complete"
    assert "0.0.0.0" in run["records"]
    assert run["tries"]["0.0.0.0"] == 3
    assert run["attempts"] == run["steps"] + 2 <= run["limit"]


def test_named_profile_batch_and_concept_citations(prepared, monkeypatch):
    import json

    _, _, design, doc = prepared
    design["groups"][0]["size"] = 2
    run = market.freeze(doc, market.Design(**design))

    def batch(path, body):
        assert set(body["format"]["required"]) == {"member_0", "member_1"}
        return {
            "message": {
                "content": json.dumps(
                    {
                        f"member_{i}": {
                            "goal": str(i),
                            "constraint": "schedule",
                            "alternative": "wait",
                            "maximum": None,
                        }
                        for i in (1, 0)
                    }
                )
            }
        }

    monkeypatch.setattr(market, "complete", batch)
    profiles = market.panel(run, ("0.0", "0.1"))
    assert [profiles[k]["goal"] for k in ("0.0", "0.1")] == ["0", "1"]
    for schema in (market.Intent, market.ConceptChoice):
        assert market.output_schema(schema)["properties"]["evidence"]["enum"] == ["offer"]


def test_profile_similarity_ignores_names_and_checks_semantics(monkeypatch):
    from foresight import diversity, providers

    profiles = {
        "0.0": {"name": "A", "goal": "leave early"},
        "0.1": {"name": "B", "goal": "depart before noon"},
    }
    monkeypatch.setattr(providers, "embed", lambda *_: [[0, 1], [0, 1]])
    assert diversity.duplicates(profiles, "offline") == ({"0.1": "0.0"}, True)
    profiles["0.1"]["goal"] = "leave early"
    assert diversity.duplicates(profiles) == ({"0.1": "0.0"}, False)


def test_screened_price_only_changes_one_arm(prepared):
    from foresight import pricing

    _, _, design, doc = prepared
    run = filled(design, doc)
    for k, v in run["records"].items():
        if k.count(".") == 3 and k.endswith(".1"):
            v.update(willingness_to_pay=18, wtp_currency="USD")
    option = pricing.screen(run)[0]
    assert option["price"] == "18.00"
    with pytest.raises(ValueError):
        pricing.apply(run, 1, "19.00")
    pricing.apply(run, 1, option["price"])
    assert run["snapshot"]["inputs"]["baseline"]["price"] == "20"
    assert run["snapshot"]["inputs"]["variants"][0]["price"] == "18.00"


def test_complete_customer_mix_requires_dated_attributed_shares():
    from foresight import demographics

    item = {
        "kind": "Public page",
        "id": 1,
        "excerpt": "Example customers in 2024 by age: 18-24 40%; 25+ 60%",
    }
    assert demographics.extract("Other", "", [item], []) is None
    mix = demographics.extract("Example", "", [item], [])
    assert [b["count"] for b in mix["evidence"]["bands"]] == [4000, 6000]
    item["excerpt"] = item["excerpt"].replace("40%", "35%")
    assert demographics.extract("Example", "", [item], []) is None


def test_batch_repair_preserves_successful_members_and_call_limit(prepared, monkeypatch):
    from foresight import jobs, providers

    _, _, design, doc = prepared
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    monkeypatch.setattr(market, "model_info", lambda: providers.info("market", market.PROMPT))
    monkeypatch.setenv("FORESIGHT_BATCH_PROFILES", "1")
    design["groups"][0]["size"] = 3
    frozen = market.freeze(doc, market.Design(**design))
    calls = []

    def panel(run, keys):
        calls.append(keys)
        result = {}
        for key in keys:
            if len(keys) > 1 and key == "0.1":
                continue
            result[key] = {**response(run, key), "goal": key.replace(".", "x")}
        return result

    monkeypatch.setattr(market, "panel", panel)
    monkeypatch.setattr(market, "infer", response)
    monkeypatch.setattr(
        market,
        "reactions",
        lambda run, keys: {key: response(run, key) for key in keys},
    )
    states = []
    jobs.Worker(None, None).execute(frozen, lambda state: states.append(state) or True)
    assert states[-1] == "complete"
    assert not frozen["errors"]
    assert calls.count(("0.1",)) == 1
    assert frozen["attempts"] <= frozen["limit"]


def test_decision_batch_repair_retries_missing_slots(prepared, monkeypatch):
    from foresight import jobs, providers

    _, _, design, doc = prepared
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    monkeypatch.setattr(market, "model_info", lambda: providers.info("market", market.PROMPT))
    monkeypatch.delenv("FORESIGHT_BATCH_PROFILES", raising=False)
    design["groups"][0]["size"] = 2
    design["groups"][1]["size"] = 2
    design["repeats"] = 1
    frozen = market.freeze(doc, market.Design(**design))
    calls = []

    def reactions(run, keys):
        calls.append(keys)
        result = {}
        for key in keys:
            if len(keys) > 1 and key == "0.0.0.0":
                continue
            result[key] = response(run, key)
        return result

    monkeypatch.setattr(
        market,
        "panel",
        lambda run, keys: {
            key: {**response(run, key), "goal": key.replace(".", "x")} for key in keys
        },
    )
    monkeypatch.setattr(market, "infer", response)
    monkeypatch.setattr(market, "reactions", reactions)
    states = []
    jobs.Worker(None, None).execute(frozen, lambda state: states.append(state) or True)
    assert states[-1] == "complete"
    assert not frozen["errors"]
    assert ("0.0.0.0",) in calls
    assert frozen["attempts"] <= frozen["limit"]


def test_playbook_requires_one_action_per_group():
    from foresight import advisor, providers

    schema = providers.strict_schema(advisor.playbook_schema(3, 4, 1))
    assert schema["properties"]["actions"]["required"] == ["group_0", "group_1", "group_2"]
    assert schema["properties"]["sources"]["items"]["enum"] == [1, 2, 3, 4]
    assert schema["properties"]["revision_arm"]["anyOf"][0]["enum"] == [1]


def test_recovery_preview_is_idempotent_and_preserves_responses(prepared, monkeypatch):
    c, path, design, _ = prepared

    def incomplete(run, key):
        if key == "0.0.0.1":
            raise ValueError("Failed completion")
        return response(run, key)

    monkeypatch.setattr(market, "infer", incomplete)
    first = c.post(path, json=design).json()
    parent = path + "/" + first["id"]
    c.post(parent + "/approve?revision=1")
    partial = wait_for(c, parent, "partial")
    preview = c.post(parent + "/recover").json()
    assert preview["state"] == "ready"
    assert preview["data"]["recovery"]["missing"] == 1
    assert preview == c.post(parent + "/recover").json()
    monkeypatch.setattr(market, "infer", response)
    child = path + "/" + preview["id"]
    c.post(child + "/approve?revision=1")
    done = wait_for(c, child, "complete")
    assert done["data"]["attempts"] == 1
    assert c.get(parent).json() == partial
    for k, v in partial["data"]["records"].items():
        assert done["data"]["records"][k] == v


def test_retry_report_never_replays_simulation_or_duplicate_request(prepared, monkeypatch):
    from uuid import uuid4

    from foresight import advisor, insights

    c, path, design, _ = prepared
    monkeypatch.setattr(market, "infer", response)
    calls = []

    def fail(*_):
        raise ValueError("fixture failure")

    monkeypatch.setattr(insights, "all_themes", fail)
    monkeypatch.setattr(advisor, "diagnose", fail)
    monkeypatch.setattr(advisor, "generate", fail)
    run = c.post(path, json={**design, "automate": True}).json()
    run_url = path + "/" + run["id"]
    c.post(run_url + "/approve?revision=1")
    result = wait_for(c, run_url, "complete")
    assert result["report"]["status"] == "incomplete"
    before = result["data"]["records"]

    def themes(_run, arm):
        calls.append(arm)
        return {"items": []}

    monkeypatch.setattr(insights, "all_themes", themes)
    operation = uuid4()
    retry = f"{run_url}/report/retry?revision={result['revision']}&operation={operation}"
    monkeypatch.setenv("FORESIGHT_ACCESS_CODE", "test-report-access")
    assert c.post(retry).status_code == 403
    assert not calls
    monkeypatch.delenv("FORESIGHT_ACCESS_CODE")
    repaired = c.post(retry).json()
    assert repaired["data"]["records"] == before
    assert repaired["report"]["missing"] == ["diagnosis", "playbook"]
    assert repaired["data"]["report_retry"]["status"] == "complete"
    replay = c.post(retry).json()
    assert replay == repaired
    assert len(calls) == 1
    stale = f"{run_url}/report/retry?revision={result['revision']}&operation={uuid4()}"
    assert c.post(stale).status_code == 409
    second = f"{run_url}/report/retry?revision={repaired['revision']}&operation={uuid4()}"
    failed = c.post(second).json()
    assert failed["data"]["report_retry"]["status"] == "failed"
    assert failed["data"]["records"] == before
    assert c.post(second).json() == failed


def test_remote_incomplete_profile_repairs_twice_without_replaying_valid_work(
    prepared, monkeypatch
):
    from foresight import jobs, providers

    _, _, design, doc = prepared
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-test-placeholder")
    monkeypatch.setenv("FORESIGHT_EMBED_MODEL", "")
    monkeypatch.setattr(providers, "parallelism", lambda: 4)
    monkeypatch.setattr(market, "model_info", lambda: providers.info("market", market.PROMPT))
    calls = []

    def infer(run, key):
        calls.append(key)
        if key == "0.0" and calls.count(key) < 3:
            raise ValueError("invalid returned profile fixture")
        return response(run, key)

    monkeypatch.setattr(market, "infer", infer)
    data = market.freeze(doc, market.Design(**design))
    # Model a run whose confirmed plan reserved two spare calls for repairs.
    data["limit"] += 2
    states = []
    jobs.Worker(None, None).execute(data, lambda state: states.append(state) or True)
    assert states[-1] == "complete"
    assert data["tries"]["0.0"] == calls.count("0.0") == 3
    assert all(calls.count(key) == 1 for key in set(calls) - {"0.0"})
    assert data["attempts"] == len(calls) <= data["limit"]
    assert not data["errors"]


def test_assumed_scaffold_keeps_preview_inputs_and_skips_income_correlation(prepared):
    from foresight import insights

    _, _, design, doc = prepared
    frozen = market.Design(**design)
    run = market.freeze(doc, frozen)
    assert run["design"] == frozen.model_dump()
    assert run["design"]["evidence"] is None
    assert run["evidence"]["provenance"] == "assumed"
    assert all(band["income"] is None for band in run["evidence"]["bands"])
    assert set(run["calibration"]) == {"0.0", "1.0"}
    filled_run = filled(design, doc)
    assert insights.indicators(filled_run)[0]["incomeCorrelation"] is None
    customer = market.payload(filled_run, "0.0.0.0")[2]["customer"]
    assert "annual_income" not in customer and "demographic_provenance" not in customer


def test_bimodal_sentiment_and_segment_risk_are_deterministic():
    from foresight import insights

    assert insights.modes([-0.8] * 4 + [0.8] * 4) == 1
    assert insights.modes([0.1] * 8) == 0
    assert insights.modes([-0.8, 0.8]) is None
    assert market.behavior_label({"choice": "decline", "engagement": "maintain"}) == "abandon"
    assert market.behavior_label({"choice": "buy", "engagement": "increase"}) == "increase"
    assert market.behavior_label({"choice": "buy", "engagement": "join"}) == "adopt"
