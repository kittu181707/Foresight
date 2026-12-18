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
    monkeypatch.setattr(
        market, "model_info", lambda: {"name": "test", "digest": "test", "prompt": market.PROMPT}
    )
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
        return {"goal": "learn", "constraint": "daytime", "alternative": "other", "maximum": None}
    group, _, _, arm = key.split(".")
    return {"choice": "buy" if group == arm else "decline"}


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
            choice="buy", understood="ok", reason="ok", unclear="none", evidence="invented"
        )
    run["records"]["0.0"]["maximum"] = 10
    answer = market.Choice(
        choice="buy", understood="ok", reason="ok", unclear="none", evidence="price"
    )
    monkeypatch.setattr(
        market, "local", lambda *_: {"done": True, "message": {"content": answer.model_dump_json()}}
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
