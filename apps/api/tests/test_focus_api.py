"""API integration tests for the focus-group pipeline, saved runs and actuals."""

import copy
import json
import threading

import pytest
from fastapi.testclient import TestClient

from foresight import focus, focus_analysis, focus_pipeline, providers
from foresight.focus_llm import FocusError
from foresight.main import create_app

PROFILE = {
    "company_name": "Acme",
    "product_description": "Streaming widgets for busy professionals",
    "list_of_products": ["Widget Basic", "Widget Pro"],
    "target_audience": "Urban professionals aged 25-45",
    "pricing_model": "Subscription",
    "key_competitors": ["Globex"],
    "market_position": "Premium",
    "unique_value_proposition": "Fast widgets that save time",
    "core_pain_points_solved": ["Slow widgets"],
}

DEMOGRAPHICS = {
    "age_distribution": "Primary 25-45",
    "income_distribution": "60k-140k",
    "geographic_trends": "Urban",
    "behavioral_segments": ["Commuters", "Remote workers"],
    "price_sensitivity": "Moderate",
}

ARCHETYPES = [
    {
        "archetype_name": "Loyalists",
        "weight_percentage": 60,
        "min_age": 25,
        "max_age": 45,
        "min_income": 60000,
        "max_income": 140000,
        "category_familiarity": "Expert",
        "price_sensitivity": "Low",
        "customer_status": "Loyal Customer",
        "core_pain_points": ["Value"],
    },
    {
        "archetype_name": "Bargain Hunters",
        "weight_percentage": 40,
        "min_age": 18,
        "max_age": 34,
        "min_income": 20000,
        "max_income": 50000,
        "category_familiarity": "Novice",
        "price_sensitivity": "High",
        "customer_status": "Casual Buyer",
        "core_pain_points": ["Price"],
    },
]

PLAN = {
    "delta_analysis": {
        "metrics_comparison": [
            {
                "metric": "Net Promoter Score",
                "current_baseline": "32",
                "simulated_outcome": "20",
                "delta": "-12",
                "severity": "high",
            }
        ],
        "net_assessment": "Loyalists gain while casual buyers threaten to churn.",
    },
    "segment_specific_advice": [
        {
            "segment_name": "Loyalists",
            "current_status_insight": "High-value core.",
            "simulated_impact": "They welcome the added value.",
            "recommended_approach": "Offer early access and expansion tiers.",
            "profit_consideration": "Raise their willingness to pay.",
        }
    ],
    "overall_strategy": {
        "strategic_verdict": "Pivot",
        "strategic_rationale": "Protect casual buyers with a phased rollout.",
        "key_tradeoffs": ["Margin vs. adoption"],
        "profit_optimization_notes": "Bundle the increase with a prepay discount.",
    },
    "revised_scenario": "Phase the price increase",
    "advisor_message": "Pilot the lighter price increase first.",
}


def persona_row(pid, archetype, status="Casual Buyer"):
    return {
        "persona_id": pid,
        "name": f"Persona {pid}",
        "age": 30,
        "income": 50000,
        "location": "Metro City",
        "archetype_name": archetype,
        "category_familiarity": "Novice",
        "price_sensitivity": "High",
        "customer_status": status,
        "core_pain_points": ["Price"],
    }


class FakeModel:
    """Deterministic stand-in for chat_text, dispatching on prompt content."""

    def __init__(self):
        self.lock = threading.Lock()
        self.calls = {
            "profile": 0,
            "demographic": 0,
            "archetype": 0,
            "simulate": 0,
            "cluster": 0,
            "diagnostic": 0,
            "baseline": 0,
            "advisor": 0,
        }
        self.not_found = set()
        self.broken = set()
        self.garbage_simulation = set()
        self.fatal_simulation = set()

    def bump(self, kind):
        with self.lock:
            self.calls[kind] += 1
            return self.calls[kind]

    def __call__(self, prompt, *, role="market", **kwargs):
        if "expert business research assistant" in prompt:
            count = self.bump("profile")
            if "profile" in self.not_found:
                return "NOT_FOUND", {"input_tokens": 10, "output_tokens": 5}
            if "profile" in self.broken:
                return "Here is some text without fields.", {
                    "input_tokens": 10,
                    "output_tokens": 5,
                }
            assert count >= 1
            return "```json\n" + json.dumps({"company_profile": PROFILE}) + "\n```", {
                "input_tokens": 10,
                "output_tokens": 5,
            }
        if "Research real-world demographic" in prompt:
            self.bump("demographic")
            return json.dumps(DEMOGRAPHICS), {"input_tokens": 10, "output_tokens": 5}
        if "Lead Behavioral Data Scientist" in prompt:
            self.bump("archetype")
            return json.dumps({"archetypes": ARCHETYPES}), {"input_tokens": 10, "output_tokens": 5}
        if "participant in a focus group" in prompt:
            self.bump("simulate")
            if any(name in prompt for name in self.fatal_simulation):
                raise FocusError(
                    "Provider authentication failed. Check the API key in your provider settings.",
                    503,
                    retry=False,
                    fatal=True,
                )
            if any(name in prompt for name in self.garbage_simulation):
                return "I refuse to answer in the requested format.", {
                    "input_tokens": 10,
                    "output_tokens": 5,
                }
            if '"archetype_name": "Bargain Hunters"' in prompt:
                reaction = {
                    "persona_name": "ignored",
                    "sentiment": "Strongly Negative",
                    "sentiment_score": -0.9,
                    "behavioral_prediction": "Cancel Subscription",
                    "reasoning": "Too expensive; I will cancel and switch to a cheaper rival.",
                    "key_concern": "Price",
                    "willingness_to_pay": "0",
                    "likelihood_to_recommend": 2,
                }
            else:
                reaction = {
                    "persona_name": "ignored",
                    "sentiment": "Very Positive",
                    "sentiment_score": 9,
                    "behavioral_prediction": "Increase Engagement",
                    "reasoning": "I love the added value and will upgrade my plan.",
                    "key_concern": "None",
                    "willingness_to_pay": "$25/mo",
                    "likelihood_to_recommend": 10,
                }
            return (
                "```json\n" + json.dumps(reaction) + "\n```",
                {"input_tokens": 10, "output_tokens": 5},
            )
        if "Read this user quote" in prompt:
            self.bump("cluster")
            return "Price Shock", {"input_tokens": 10, "output_tokens": 5}
        if "Chief Market Diagnostician" in prompt:
            self.bump("diagnostic")
            diagnostic = {
                "situation_assessment": "Price-sensitive casual buyers push back hard.",
                "headline_findings": [
                    "Loyal customers welcome the added value.",
                    "Casual buyers threaten to cancel.",
                ],
                "segment_classifications": [
                    {
                        "segment_name": "loyalists",
                        "status": "neutral",
                        "headline": "They actually welcome it.",
                    }
                ],
            }
            return json.dumps(diagnostic), {"input_tokens": 10, "output_tokens": 5}
        if "Financial and Market Researcher" in prompt:
            self.bump("baseline")
            baseline = {
                "current_estimated_churn": "~9%",
                "current_estimated_nps": "32",
                "current_revenue_context": "$1.2B annual revenue",
                "recent_market_moves": "Expanded subscription tiers",
                "key_baseline_sources": ["https://example.test/acme"],
            }
            return json.dumps(baseline), {"input_tokens": 10, "output_tokens": 5}
        if "Strategic Consultant" in prompt:
            self.bump("advisor")
            plan = copy.deepcopy(PLAN)
            plan["overall_strategy"]["strategic_verdict"] = "PIVOT NOW"
            plan["revised_scenario"] = '"Raise prices 10% with an annual prepay discount"'
            return json.dumps({"strategic_plan": plan}), {"input_tokens": 10, "output_tokens": 5}
        raise AssertionError(f"Unexpected prompt: {prompt[:120]}")


def install_fake_model(monkeypatch, model):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    monkeypatch.setenv("FORESIGHT_MODEL", "qwen3:4b")
    monkeypatch.setenv("FORESIGHT_FOCUS_RETRY_DELAY", "0")
    monkeypatch.setenv("FORESIGHT_FOCUS_RESEARCH", "0")
    monkeypatch.delenv("FORESIGHT_FOCUS_MODEL", raising=False)
    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    monkeypatch.setattr(focus_pipeline, "research_items", lambda name: [])
    monkeypatch.setattr(focus_analysis, "research_items", lambda name: [])
    monkeypatch.setattr(focus_pipeline, "chat_text", model)
    monkeypatch.setattr(focus_analysis, "chat_text", model)


def make_app(tmp_path):
    return create_app(f"sqlite:///{tmp_path / 'focus.db'}")


def run_payload(**overrides):
    payload = {
        "company_name": "Acme",
        "scenario": "Raise prices 20%",
        "persona_count": 1,
        "company_profile": PROFILE,
        "demographic_map": DEMOGRAPHICS,
        "metrics": {"global_metrics": {"net_promoter_score": 12.5}, "segment_metrics": {}},
        "strategic_plan": copy.deepcopy(PLAN),
        "tags": ["pricing"],
    }
    payload.update(overrides)
    return payload


def test_focus_pipeline_end_to_end_with_mocked_model(tmp_path, monkeypatch):
    model = FakeModel()
    install_fake_model(monkeypatch, model)
    scenario = "Raise prices 20% and add an annual prepay discount"

    with TestClient(make_app(tmp_path), headers={"X-Foresight": "workspace"}) as client:
        # --- 1. Company intel ------------------------------------------------
        response = client.post("/api/focus/company_intel", json={"company_name": "Acme"})
        assert response.status_code == 200, response.text
        intel = response.json()
        assert intel["company_profile"]["company_name"] == "Acme"
        assert intel["company_profile"]["key_competitors"] == ["Globex"]
        assert intel["demographic_map"]["behavioral_segments"] == [
            "Commuters",
            "Remote workers",
        ]
        assert intel["meta"]["input_tokens"] == 20
        assert intel["meta"]["output_tokens"] == 10
        assert intel["meta"]["time_taken_sec"] >= 0
        profile = intel["company_profile"]
        demographics = intel["demographic_map"]

        # --- 2. Generate personas using custom archetypes (no LLM) ----------
        response = client.post(
            "/api/focus/generate_personas",
            json={
                "scenario": scenario,
                "company_profile": profile,
                "demographic_map": demographics,
                "persona_count": 5,
                "custom_archetypes": ARCHETYPES,
            },
        )
        assert response.status_code == 200, response.text
        generated = response.json()
        assert model.calls["archetype"] == 0
        assert generated["meta"] == {
            "time_taken_sec": generated["meta"]["time_taken_sec"],
            "input_tokens": 0,
            "output_tokens": 0,
        }
        archetypes = generated["archetypes"]["archetypes"]
        assert [(a["archetype_name"], a["weight_percentage"]) for a in archetypes] == [
            ("Loyalists", 60),
            ("Bargain Hunters", 40),
        ]
        personas = generated["personas"]
        assert len(personas) == 5
        counts = {
            name: sum(1 for p in personas if p["archetype_name"] == name)
            for name in ("Loyalists", "Bargain Hunters")
        }
        assert counts == {"Loyalists": 3, "Bargain Hunters": 2}
        assert len({p["persona_id"] for p in personas}) == 5
        for item in personas:
            assert item["name"] and item["location"]
            assert 18 <= item["age"] <= 45

        # --- 3. Simulate ------------------------------------------------------
        response = client.post(
            "/api/focus/simulate",
            json={"personas": personas, "company_profile": profile, "scenario": scenario},
        )
        assert response.status_code == 200, response.text
        simulated = response.json()
        assert len(simulated["reactions"]) == 5
        assert simulated["failed_personas"] == 0
        assert simulated["warnings"] == []
        assert simulated["meta"]["input_tokens"] == 50
        assert simulated["meta"]["output_tokens"] == 25
        assert model.calls["simulate"] == 5
        reactions = simulated["reactions"]
        for index, item in enumerate(reactions):
            persona = personas[index]
            assert item["persona"]["persona_id"] == persona["persona_id"]
            assert item["reaction"]["persona_name"] == persona["name"]
            if persona["archetype_name"] == "Loyalists":
                assert item["reaction"]["sentiment"] == "positive"
                assert item["reaction"]["behavioral_prediction"] == "increase_engagement"
                assert item["reaction"]["sentiment_score"] == 9.0
            else:
                assert item["reaction"]["sentiment"] == "negative"
                assert item["reaction"]["behavioral_prediction"] == "abandon"
                assert item["reaction"]["sentiment_score"] == -0.9
        # No raw names leaked from the model response.
        assert all(item["reaction"]["persona_name"] != "ignored" for item in reactions)

        # --- 4. Analyze -------------------------------------------------------
        response = client.post(
            "/api/focus/analyze", json={"reactions": reactions, "scenario": scenario}
        )
        assert response.status_code == 200, response.text
        analyzed = response.json()
        metrics = analyzed["metrics"]
        global_metrics = metrics["global_metrics"]
        assert global_metrics["net_promoter_score"] == 20.0
        assert global_metrics["churn_risk_rate"] == 0.4
        assert global_metrics["loyalty_paradox_rate"] == 0.0
        assert global_metrics["polarization_index_std_dev"] > 0
        assert "Loyalists" in metrics["segment_metrics"]
        assert list(metrics["segment_metrics"]) == ["Bargain Hunters", "Loyalists"]
        loyal = metrics["segment_metrics"]["Loyalists"]
        assert loyal["size_percentage"] == pytest.approx(0.6)
        assert loyal["churn_rate"] == 0.0
        assert loyal["avg_sentiment"] == pytest.approx((9 - 5.5) / 4.5, abs=0.01)
        assert loyal["pre_calculated_status"] == "strong_positive"
        assert loyal["median_willingness_to_pay"] == 25.0
        bargain = metrics["segment_metrics"]["Bargain Hunters"]
        assert bargain["size_percentage"] == pytest.approx(0.4)
        assert bargain["churn_rate"] == 1.0
        assert bargain["avg_sentiment"] == -0.9
        assert bargain["pre_calculated_status"] == "critical_risk"
        assert bargain["median_willingness_to_pay"] == 0.0

        voices = analyzed["voices"]
        assert len(voices) == 4
        assert all(key.startswith("Price Shock") for key in voices)
        assert set(voices.values()) == {
            "Too expensive; I will cancel and switch to a cheaper rival.",
            "I love the added value and will upgrade my plan.",
        }
        diagnostic = analyzed["diagnostic_report"]
        assert diagnostic["situation_assessment"]
        assert len(diagnostic["headline_findings"]) >= 3
        assert "Loyal customers welcome the added value." in diagnostic["headline_findings"]
        classifications = diagnostic["segment_classifications"]
        assert [item["segment_name"] for item in classifications] == [
            "Bargain Hunters",
            "Loyalists",
        ]
        assert classifications[0]["status"] == "critical_risk"
        assert classifications[0]["headline"]
        assert classifications[1]["status"] == "strong_positive"
        assert classifications[1]["headline"] == "They actually welcome it."
        assert analyzed["meta"]["input_tokens"] == 10
        assert analyzed["meta"]["output_tokens"] == 5
        assert model.calls["cluster"] == 4 and model.calls["diagnostic"] == 1

        # --- 5. Baseline ------------------------------------------------------
        response = client.post("/api/focus/baseline", json={"company_name": "Acme"})
        assert response.status_code == 200, response.text
        baseline = response.json()["baseline"]
        assert baseline["current_estimated_nps"] == "32"
        assert baseline["key_baseline_sources"] == ["https://example.test/acme"]
        assert response.json()["meta"]["input_tokens"] == 10
        assert model.calls["baseline"] == 1

        # --- 6. Advisor -------------------------------------------------------
        response = client.post(
            "/api/focus/advisor",
            json={
                "scenario": scenario,
                "baseline": baseline,
                "diagnostic_report": diagnostic,
            },
        )
        assert response.status_code == 200, response.text
        advisor = response.json()
        plan = advisor["strategic_plan"]
        assert plan["overall_strategy"]["strategic_verdict"] == "Pivot"
        assert plan["revised_scenario"] == "Raise prices 10% with an annual prepay discount"
        assert plan["advisor_message"] == "Pilot the lighter price increase first."
        assert plan["delta_analysis"]["metrics_comparison"][0]["severity"] == "high"
        advice = plan["segment_specific_advice"]
        assert [item["segment_name"] for item in advice] == ["Bargain Hunters", "Loyalists"]
        assert advice[1]["recommended_approach"] == "Offer early access and expansion tiers."
        assert advice[0]["recommended_approach"]
        assert advice[0]["current_status_insight"].startswith("Real-world baseline:")
        assert advisor["meta"]["input_tokens"] == 10
        assert model.calls["advisor"] == 1

        # --- 7. Save the completed run and a pivot child ----------------------
        full_run = {
            "company_name": "Acme",
            "scenario": scenario,
            "persona_count": 5,
            "company_profile": profile,
            "demographic_map": demographics,
            "archetypes": archetypes,
            "personas": personas,
            "reactions": reactions,
            "metrics": metrics,
            "voices": voices,
            "diagnostic_report": diagnostic,
            "baseline": baseline,
            "strategic_plan": plan,
            "tags": ["pricing", "prepay"],
        }
        response = client.post("/api/focus/runs", json=full_run)
        assert response.status_code == 201, response.text
        parent = response.json()
        parent_id = parent["id"]
        assert parent["created"] and parent["updated"]
        assert len(parent["reactions"]) == 5
        assert parent["metrics"]["global_metrics"]["net_promoter_score"] == 20.0

        response = client.post(
            "/api/focus/runs",
            json={
                **full_run,
                "scenario": plan["revised_scenario"],
                "persona_count": 3,
                "parent_id": parent_id,
                "parent_label": f"Acme — {scenario}",
                "announcement": "ignored extra field",
            },
        )
        assert response.status_code == 201, response.text
        child = response.json()
        child_id = child["id"]
        assert child["persona_count"] == 3
        assert child["parent_id"] == parent_id

        response = client.get("/api/focus/runs")
        assert response.status_code == 200
        summaries = response.json()
        assert {item["id"] for item in summaries} == {parent_id, child_id}
        assert [item["id"] for item in summaries] == [
            item["id"]
            for item in sorted(summaries, key=lambda row: (row["updated"], row["id"]), reverse=True)
        ]
        summary_by_id = {item["id"]: item for item in summaries}
        parent_summary = summary_by_id[parent_id]
        child_summary = summary_by_id[child_id]
        assert parent_summary["company_name"] == "Acme"
        assert parent_summary["scenario"] == scenario
        assert parent_summary["persona_count"] == 5
        assert parent_summary["verdict"] == "Pivot"
        assert parent_summary["revised_scenario"] == plan["revised_scenario"]
        assert parent_summary["parent_id"] is None
        assert parent_summary["has_actuals"] is False
        assert parent_summary["global_metrics"] == metrics["global_metrics"]
        assert child_summary["parent_id"] == parent_id
        assert child_summary["parent_label"] == f"Acme — {scenario}"
        assert child_summary["persona_count"] == 3
        for forbidden in ("reactions", "personas", "data", "diagnostic_report"):
            assert forbidden not in parent_summary

        response = client.get(f"/api/focus/runs/{parent_id}")
        assert response.status_code == 200
        detail = response.json()
        assert detail["id"] == parent_id
        assert detail["reactions"] == reactions
        assert detail["diagnostic_report"] == diagnostic
        assert detail["created"] == parent_summary["created"]


def test_focus_company_intel_errors_validation_and_retries(tmp_path, monkeypatch):
    model = FakeModel()
    install_fake_model(monkeypatch, model)

    with TestClient(make_app(tmp_path), headers={"X-Foresight": "workspace"}) as client:
        # Validation failures return the focus-specific 422 message.
        response = client.post("/api/focus/company_intel", json={"company_name": "  "})
        assert response.status_code == 422
        assert "Check the company name" in response.json()["detail"]
        response = client.post(
            "/api/focus/generate_personas",
            json={
                "scenario": "Raise prices",
                "company_profile": PROFILE,
                "demographic_map": DEMOGRAPHICS,
                "persona_count": 0,
            },
        )
        assert response.status_code == 422
        assert "Check the company name" in response.json()["detail"]
        response = client.post(
            "/api/focus/simulate",
            json={"personas": [], "company_profile": PROFILE, "scenario": "Raise prices"},
        )
        assert response.status_code == 422
        response = client.post(
            "/api/focus/analyze", json={"reactions": [], "scenario": "Raise prices"}
        )
        assert response.status_code == 422
        response = client.post("/api/focus/runs", json={"company_name": "Acme"})
        assert response.status_code == 422
        assert "Check the company name" in response.json()["detail"]
        assert all(value == 0 for value in model.calls.values())

        # NOT_FOUND from the profile model retries three times and maps to 404.
        model.not_found.add("profile")
        response = client.post("/api/focus/company_intel", json={"company_name": "Unknowable"})
        assert response.status_code == 404
        assert "Could not find reliable company information" in response.json()["detail"]
        assert "Unknowable" in response.json()["detail"]
        assert model.calls["profile"] == 3
        assert model.calls["demographic"] == 1

        # Unparseable profile output exhausts three attempts and maps to 502.
        model.not_found.clear()
        model.broken.add("profile")
        before = model.calls["profile"]
        response = client.post("/api/focus/company_intel", json={"company_name": "Acme"})
        assert response.status_code == 502
        detail = response.json()["detail"]
        assert "after 3 attempts" in detail
        assert "FORESIGHT_FOCUS_MODEL" in detail
        assert model.calls["profile"] == before + 3

        # Archetype generation without custom templates still calls the model.
        model.broken.clear()
        response = client.post(
            "/api/focus/generate_personas",
            json={
                "scenario": "Raise prices",
                "company_profile": PROFILE,
                "demographic_map": DEMOGRAPHICS,
                "persona_count": 2,
            },
        )
        assert response.status_code == 200, response.text
        assert model.calls["archetype"] == 1
        assert len(response.json()["personas"]) == 2

        # Missing provider model configuration becomes an actionable 503.
        from foresight import focus_llm

        monkeypatch.setattr(focus_analysis, "chat_text", focus_llm.chat_text)
        monkeypatch.delenv("FORESIGHT_MODEL")
        response = client.post("/api/focus/baseline", json={"company_name": "Acme"})
        assert response.status_code == 503
        assert "FORESIGHT_MODEL" in response.json()["detail"]


def test_focus_simulate_partial_failure_total_failure_and_fatal_error(tmp_path, monkeypatch):
    model = FakeModel()
    install_fake_model(monkeypatch, model)
    scenario = "Raise prices 20%"
    base_personas = [
        persona_row("p1", "Loyalists", "Loyal Customer"),
        persona_row("p2", "Broken Segment"),
        persona_row("p3", "Bargain Hunters"),
    ]

    with TestClient(make_app(tmp_path), headers={"X-Foresight": "workspace"}) as client:
        model.garbage_simulation.add("Broken Segment")
        response = client.post(
            "/api/focus/simulate",
            json={"personas": base_personas, "company_profile": PROFILE, "scenario": scenario},
        )
        assert response.status_code == 200, response.text
        data = response.json()
        assert len(data["reactions"]) == 2
        assert [item["persona"]["persona_id"] for item in data["reactions"]] == ["p1", "p3"]
        assert data["failed_personas"] == 1
        assert len(data["warnings"]) == 1
        assert "1 of 3" in data["warnings"][0]
        assert "excluded" in data["warnings"][0]
        assert model.calls["simulate"] == 5  # 2 valid + 3 attempts for the broken persona
        assert data["meta"]["input_tokens"] == 50
        assert data["meta"]["output_tokens"] == 25

        # Every persona fails -> clear 502 instead of an empty dashboard.
        before = model.calls["simulate"]
        response = client.post(
            "/api/focus/simulate",
            json={
                "personas": [
                    persona_row("b1", "Broken Segment"),
                    persona_row("b2", "Broken Segment"),
                ],
                "company_profile": PROFILE,
                "scenario": scenario,
            },
        )
        assert response.status_code == 502
        detail = response.json()["detail"]
        assert "All persona simulations failed" in detail
        assert "after 3 attempts" in detail
        assert model.calls["simulate"] == before + 6

        # Fatal provider failures are not retried and surface immediately.
        model.garbage_simulation.clear()
        model.fatal_simulation.add("Fatal Segment")
        before = model.calls["simulate"]
        response = client.post(
            "/api/focus/simulate",
            json={
                "personas": [persona_row("f1", "Fatal Segment")],
                "company_profile": PROFILE,
                "scenario": scenario,
            },
        )
        assert response.status_code == 503
        assert "API key" in response.json()["detail"]
        assert model.calls["simulate"] == before + 1


def test_focus_history_crud_actuals_and_workspace_isolation(tmp_path, monkeypatch):
    monkeypatch.setattr(focus, "MAX_SAVED_RUNS", 2)
    token_a = "a" * 64
    token_b = "b" * 64
    cookies_a = {"foresight_workspace": token_a}
    cookies_b = {"foresight_workspace": token_b}
    headers = {"X-Foresight": "workspace"}

    with TestClient(make_app(tmp_path), headers=headers) as client:
        # --- Empty list, save parent, reject missing parent ------------------
        response = client.get("/api/focus/runs", cookies=cookies_a)
        assert response.status_code == 200
        assert response.json() == []

        missing_parent = client.post(
            "/api/focus/runs",
            json=run_payload(parent_id="does-not-exist", parent_label="Ghost"),
            cookies=cookies_a,
        )
        assert missing_parent.status_code == 422
        assert "parent simulation was not found" in missing_parent.json()["detail"].lower()
        assert client.get("/api/focus/runs", cookies=cookies_a).json() == []

        saved = client.post("/api/focus/runs", json=run_payload(), cookies=cookies_a)
        assert saved.status_code == 201, saved.text
        parent = saved.json()
        parent_id = parent["id"]
        assert parent["id"] and parent["created"] and parent["updated"]
        assert parent["parent_id"] is None
        assert parent["strategic_plan"]["overall_strategy"]["strategic_verdict"] == "Pivot"

        saved = client.post(
            "/api/focus/runs",
            json=run_payload(
                scenario=PLAN["revised_scenario"],
                parent_id=parent_id,
                parent_label="Acme — Raise prices 20%",
            ),
            cookies=cookies_a,
        )
        assert saved.status_code == 201, saved.text
        child = saved.json()
        child_id = child["id"]
        assert child["parent_id"] == parent_id

        # Run cap is enforced per workspace.
        capped = client.post("/api/focus/runs", json=run_payload(), cookies=cookies_a)
        assert capped.status_code == 422
        assert "2 simulations" in capped.json()["detail"]

        # Range and unknown-field validation on actuals.
        for bad in (
            {"observed_churn": 150, "observed_nps": 10, "notes": ""},
            {"observed_churn": 10, "observed_nps": -120, "notes": ""},
            {"observed_churn": 10, "unexpected": True},
            {"notes": "x" * 1001},
        ):
            response = client.put(
                f"/api/focus/runs/{child_id}/actuals", json=bad, cookies=cookies_a
            )
            assert response.status_code == 422, bad
            assert "Check the company name" in response.json()["detail"]

        # Record real-world outcomes on the child run.
        response = client.put(
            f"/api/focus/runs/{child_id}/actuals",
            json={
                "observed_churn": 22.5,
                "observed_nps": 15,
                "notes": "Pilot rollout in two regions.",
            },
            cookies=cookies_a,
        )
        assert response.status_code == 200, response.text
        recorded = response.json()
        assert recorded["actuals"]["observed_churn"] == 22.5
        assert recorded["actuals"]["observed_nps"] == 15.0
        assert recorded["actuals"]["notes"] == "Pilot rollout in two regions."
        assert recorded["actuals"]["recorded_at"]

        listed = client.get("/api/focus/runs", cookies=cookies_a).json()
        by_id = {item["id"]: item for item in listed}
        assert by_id[child_id]["has_actuals"] is True
        assert by_id[child_id]["actuals"]["observed_churn"] == 22.5
        assert by_id[parent_id]["has_actuals"] is False
        assert by_id[child_id]["verdict"] == "Pivot"
        assert by_id[child_id]["revised_scenario"] == PLAN["revised_scenario"]
        assert by_id[child_id]["parent_label"] == "Acme — Raise prices 20%"
        assert by_id[child_id]["parent_id"] == parent_id
        assert by_id[parent_id]["scenario"] == "Raise prices 20%"
        assert by_id[parent_id]["global_metrics"] == {"net_promoter_score": 12.5}

        # Updating the child preserves actuals and recalculates verdict/summary.
        proceed_plan = copy.deepcopy(PLAN)
        proceed_plan["overall_strategy"]["strategic_verdict"] = "Proceed"
        updated = client.put(
            f"/api/focus/runs/{child_id}",
            json=run_payload(
                scenario="Raise prices 15%",
                strategic_plan=proceed_plan,
                parent_id=parent_id,
                parent_label="Acme — Raise prices 20%",
                metrics={"global_metrics": {"net_promoter_score": 40.0}},
            ),
            cookies=cookies_a,
        )
        assert updated.status_code == 200, updated.text
        updated_body = updated.json()
        assert updated_body["scenario"] == "Raise prices 15%"
        assert updated_body["actuals"]["observed_churn"] == 22.5
        assert updated_body["actuals"]["recorded_at"] == recorded["actuals"]["recorded_at"]
        assert updated_body["created"] == child["created"]
        assert updated_body["updated"] >= child["updated"]
        listed = client.get("/api/focus/runs", cookies=cookies_a).json()
        updated_summary = next(item for item in listed if item["id"] == child_id)
        assert updated_summary["verdict"] == "Proceed"
        assert updated_summary["revised_scenario"] == "Phase the price increase"
        assert updated_summary["has_actuals"] is True
        assert updated_summary["scenario"] == "Raise prices 15%"
        assert updated_summary["global_metrics"] == {"net_promoter_score": 40.0}
        # Most recently updated run sorts first.
        assert listed[0]["id"] == child_id
        assert listed[1]["id"] == parent_id

        # A run cannot be its own parent.
        self_parent = client.put(
            f"/api/focus/runs/{child_id}",
            json=run_payload(parent_id=child_id),
            cookies=cookies_a,
        )
        assert self_parent.status_code == 422
        assert "own parent" in self_parent.json()["detail"].lower()

        # Clearing every actuals field removes the record.
        cleared = client.put(
            f"/api/focus/runs/{child_id}/actuals",
            json={"observed_churn": None, "observed_nps": None, "notes": "   "},
            cookies=cookies_a,
        )
        assert cleared.status_code == 200
        assert "actuals" not in cleared.json()
        listed = client.get("/api/focus/runs", cookies=cookies_a).json()
        assert next(item for item in listed if item["id"] == child_id)["has_actuals"] is False

        # Notes-only actuals still count as recorded validation.
        notes_only = client.put(
            f"/api/focus/runs/{child_id}/actuals",
            json={"notes": "Qualitative check-in with pilot users."},
            cookies=cookies_a,
        )
        assert notes_only.status_code == 200
        assert notes_only.json()["actuals"]["recorded_at"]
        listed = client.get("/api/focus/runs", cookies=cookies_a).json()
        summary = next(item for item in listed if item["id"] == child_id)
        assert summary["has_actuals"] is True
        assert summary["actuals"]["observed_churn"] is None

        # Partial update with explicit null actuals keeps existing actuals.
        response = client.put(
            f"/api/focus/runs/{parent_id}",
            json=run_payload(actuals=None),
            cookies=cookies_a,
        )
        assert response.status_code == 200

        # --- Workspace isolation ---------------------------------------------
        assert client.get("/api/focus/runs", cookies=cookies_b).json() == []
        assert client.get(f"/api/focus/runs/{parent_id}", cookies=cookies_b).status_code == 404
        assert (
            client.put(
                f"/api/focus/runs/{child_id}/actuals",
                json={"notes": "Hijack"},
                cookies=cookies_b,
            ).status_code
            == 404
        )
        assert client.delete(f"/api/focus/runs/{parent_id}", cookies=cookies_b).status_code == 404
        cross_parent = client.post(
            "/api/focus/runs",
            json=run_payload(parent_id=parent_id),
            cookies=cookies_b,
        )
        assert cross_parent.status_code == 422
        other = client.post("/api/focus/runs", json=run_payload(), cookies=cookies_b)
        assert other.status_code == 201
        other_id = other.json()["id"]
        assert [item["id"] for item in client.get("/api/focus/runs", cookies=cookies_b).json()] == [
            other_id
        ]
        # Workspace A's data remains untouched.
        detail_a = client.get(f"/api/focus/runs/{child_id}", cookies=cookies_a)
        assert detail_a.status_code == 200
        assert detail_a.json()["actuals"]["notes"] == "Qualitative check-in with pilot users."

        # --- Delete ------------------------------------------------------------
        deleted = client.delete(f"/api/focus/runs/{child_id}", cookies=cookies_a)
        assert deleted.status_code == 200
        assert deleted.json() == {"deleted": True, "id": child_id}
        assert client.get(f"/api/focus/runs/{child_id}", cookies=cookies_a).status_code == 404
        assert client.delete(f"/api/focus/runs/{child_id}", cookies=cookies_a).status_code == 404

        # Deleting frees up capacity under the run cap.
        replacement = client.post("/api/focus/runs", json=run_payload(), cookies=cookies_a)
        assert replacement.status_code == 201
        ids = {item["id"] for item in client.get("/api/focus/runs", cookies=cookies_a).json()}
        assert ids == {parent_id, replacement.json()["id"]}


def test_focus_write_routes_require_workspace_header(tmp_path, monkeypatch):
    install_fake_model(monkeypatch, FakeModel())

    with TestClient(make_app(tmp_path)) as client:
        response = client.post("/api/focus/company_intel", json={"company_name": "Acme"})
        assert response.status_code == 403
        assert "workspace" in response.json()["detail"].lower()
        response = client.post("/api/focus/runs", json=run_payload())
        assert response.status_code == 403
        response = client.put("/api/focus/runs/whatever/actuals", json={"notes": "x"})
        assert response.status_code == 403
        response = client.delete("/api/focus/runs/whatever")
        assert response.status_code == 403
        # Reads stay open and simply scope to the cookie's workspace.
        response = client.get("/api/focus/runs")
        assert response.status_code == 200
        assert response.json() == []
