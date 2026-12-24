import json

import pytest

from foresight import jobs, market


@pytest.mark.parametrize("second", ["missing", "malformed", "extra"])
def test_panel_keeps_valid_profile(second, monkeypatch):
    profile = {"goal": "learn", "constraint": "daytime", "alternative": "other", "maximum": None}
    members = {"member_0": profile}
    if second == "malformed":
        members["member_1"] = {}
    if second == "extra":
        members["unexpected"] = profile
    monkeypatch.setattr(market, "payload", lambda *_: (None, "fixture", {}))
    monkeypatch.setattr(market, "decorate", lambda *_: None)
    monkeypatch.setattr(
        market, "complete", lambda *_: {"message": {"content": json.dumps(members)}}
    )
    run = {"model": {"name": "offline"}, "seed": 0}
    result = market.panel(run, ["0.0", "0.1"])
    assert list(result) == ["0.0"]
    assert result["0.0"]["goal"] == profile["goal"]


def test_report_readiness_does_not_follow_simulation_completion():
    analysis = {"winner": 2}
    data = {"design": {"automate": True}, "themes": {"1": {"items": []}}}
    assert jobs.report_readiness(data, "complete", analysis) == {
        "status": "incomplete",
        "missing": ["themes", "diagnosis", "playbook"],
    }
    data["themes"]["2"] = {"items": []}
    data["diagnostic"] = {"summary": "fixture"}
    data["advice"] = {"verdict": "Insufficient evidence"}
    assert jobs.report_readiness(data, "running", analysis)["status"] == "pending"
    assert jobs.report_readiness(data, "complete", analysis) == {"status": "ready", "missing": []}
    data["design"]["automate"] = False
    assert jobs.report_readiness(data, "complete", analysis)["status"] == "not_requested"
