"""Unit tests for focus-group parsers, metrics, clustering and provider retries."""

import json
import math

import numpy as np
import pytest

from foresight import focus_analysis, focus_llm, focus_math, focus_parse, focus_pipeline, providers
from foresight.focus_llm import FocusError, NotFoundSignal, run_stage
from foresight.focus_schemas import (
    BaselineContext,
    CompanyProfile,
    DemographicMap,
    DiagnosticReport,
    PersonaArchetype,
    PersonaReaction,
    SegmentClassification,
)

# ---------------------------------------------------------------------------
# Sample data helpers
# ---------------------------------------------------------------------------

PROFILE = {
    "company_name": "Acme",
    "product_description": "Streaming widgets",
    "list_of_products": ["Widget Basic", "Widget Pro"],
    "target_audience": "Urban professionals",
    "pricing_model": "Subscription",
    "key_competitors": ["Globex"],
    "market_position": "Premium",
    "unique_value_proposition": "Fast widgets",
    "core_pain_points_solved": ["Slow widgets"],
}

DEMOGRAPHICS = {
    "age_distribution": "25-44",
    "income_distribution": "60k-120k",
    "geographic_trends": "Urban",
    "behavioral_segments": ["Commuters", "Remote workers"],
    "price_sensitivity": "Moderate",
}


def reaction_row(
    name,
    archetype,
    status,
    income,
    wtp,
    sentiment,
    score,
    behavior,
    ltr,
    reasoning="Reasoning text",
):
    return {
        "persona": {
            "persona_id": f"id-{name}",
            "name": name,
            "age": 30,
            "income": income,
            "location": "City",
            "archetype_name": archetype,
            "category_familiarity": "Intermediate",
            "price_sensitivity": "Moderate",
            "customer_status": status,
            "core_pain_points": ["Price"],
        },
        "reaction": {
            "persona_name": name,
            "sentiment": sentiment,
            "sentiment_score": score,
            "behavioral_prediction": behavior,
            "reasoning": reasoning,
            "key_concern": "Concern",
            "willingness_to_pay": wtp,
            "likelihood_to_recommend": ltr,
        },
    }


def sample_reactions():
    return [
        reaction_row(
            "P1", "Loyal Pros", "Loyal Customer", 100000, 20.0, "positive", 8, "maintain", 9
        ),
        reaction_row(
            "P2", "Loyal Pros", "Loyal Customer", 60000, 15.0, "positive", 0.9, "abandon", 7
        ),
        reaction_row(
            "P3",
            "Value Seekers",
            "Casual Buyer",
            40000,
            0.0,
            "negative",
            -0.8,
            "decrease_engagement",
            3,
        ),
        reaction_row("P4", "Value Seekers", "Prospect", 80000, 10.0, "neutral", 0.2, "adopt", 6),
        reaction_row("P5", "Winbacks", "Lapsed/Churned", 0, None, "positive", 0.7, "maintain", 8),
        reaction_row(
            "P6", "Value Seekers", "First-Time Buyer", 50000, 5.0, "negative", -2, "abandon", 2
        ),
    ]


# ---------------------------------------------------------------------------
# Text and parser robustness
# ---------------------------------------------------------------------------


def test_text_helpers_recover_wrapped_json_and_numbers():
    from foresight.focus_text import as_int, clean_text, extract_json

    assert extract_json('Here is the data: {"a": 1} thanks') == {"a": 1}
    assert extract_json('```json\n[{"a": 1}]\n```') == [{"a": 1}]
    assert extract_json("not json at all") is None
    assert extract_json('{"broken": "newline\ninside"}') == {"broken": "newline\ninside"}
    assert clean_text(' thinkinghidden chain</think>```json\n{"a": 1}\n```') == '{"a": 1}'
    assert as_int("$30k") == 30000
    assert as_int("1.5m") == 1_500_000
    assert as_int("approx 42 users") == 42
    assert as_int("none", 7) == 7


def test_company_profile_parse_fenced_nested_and_regex_fallback():
    nested = {"company_profile": PROFILE}
    text = "```json\n" + json.dumps(nested) + "\n```"
    parsed = focus_parse.robust_company_profile_parse(text)
    assert parsed == PROFILE

    # Trailing commas break json.loads, so the regex fallback must recover every field.
    broken = json.dumps(PROFILE).replace("]", ",]").replace("}", ",}")
    parsed = focus_parse.robust_company_profile_parse("Sure! " + broken)
    assert parsed == PROFILE
    assert focus_parse.robust_company_profile_parse("NOT_FOUND") is None
    assert focus_parse.robust_company_profile_parse("I have no idea.") is None


def test_demographic_and_baseline_parsers_fill_defaults():
    demo = focus_parse.robust_demographic_map_parse(
        'Prose only: "age_distribution": "18-24", "income_distribution": "Low", '
        '"geographic_trends": "Global", "price_sensitivity": "High", '
        '"behavioral_segments": ["Deal hunters", "Loyalists"]'
    )
    assert demo["age_distribution"] == "18-24"
    assert demo["behavioral_segments"] == ["Deal hunters", "Loyalists"]

    baseline = focus_parse.robust_baseline_parse(
        '```json\n{"baseline": {"current_estimated_churn": "12%", '
        '"current_estimated_nps": "31", "current_revenue_context": "$2B", '
        '"recent_market_moves": "Launched X", "key_baseline_sources": ["https://a.test"]}}\n```'
    )
    assert baseline["current_estimated_churn"] == "12%"
    assert baseline["key_baseline_sources"] == ["https://a.test"]

    partial = focus_parse.robust_baseline_parse('"current_estimated_nps": "40"')
    assert partial["current_estimated_nps"] == "40"
    assert partial["current_estimated_churn"] == "UNKNOWN"
    assert partial["key_baseline_sources"] == []
    assert focus_parse.robust_baseline_parse("nothing here") is None


def test_archetype_parse_normalizes_weights_ranges_and_status():
    payload = {
        "archetypes": [
            {
                "archetype_name": "Budget Families",
                "weight_percentage": 45,
                "min_age": 40,
                "max_age": 20,
                "min_income": "80k",
                "max_income": "$30,000",
                "category_familiarity": "Novice",
                "price_sensitivity": "High",
                "customer_status": "churned user",
                "core_pain_points": ["Price"],
            },
            {
                "archetype_name": "Power Users",
                "weight_percentage": 35,
                "min_age": 25,
                "max_age": 45,
                "min_income": 60000,
                "max_income": 150000,
                "category_familiarity": "Expert",
                "price_sensitivity": "Low",
                "customer_status": "power user",
                "core_pain_points": [],
            },
        ]
    }
    parsed = focus_parse.robust_archetype_parse("```json\n" + json.dumps(payload) + "\n```")
    assert [item["archetype_name"] for item in parsed] == ["Budget Families", "Power Users"]
    assert sum(item["weight_percentage"] for item in parsed) == 100
    assert [item["weight_percentage"] for item in parsed] == [56, 44]
    families = parsed[0]
    assert (families["min_age"], families["max_age"]) == (20, 40)
    assert (families["min_income"], families["max_income"]) == (30000, 80000)
    assert families["customer_status"] == "Lapsed/Churned"
    assert parsed[1]["customer_status"] == "Loyal Customer"
    assert parsed[1]["core_pain_points"] == ["Price and perceived value"]


def test_archetype_regex_fallback_survives_truncated_array():
    text = (
        '"archetypes": [\n'
        '  {"archetype_name": "Budget Families", "weight_percentage": 60, "min_age": 20, '
        '"max_age": 35, "min_income": 30000, "max_income": 60000, '
        '"category_familiarity": "Novice", "price_sensitivity": "High", '
        '"customer_status": "Loyal Customer", "core_pain_points": ["Price"]},\n'
        '  {"archetype_name": "Premium Pros", "weight_percentage": 40, "min_age": 30, '
        '"max_age": 50, "min_income": 90000, "max_income": 200000, '
        '"category_familiarity": "Expert", "price_sensitivity": "Low", '
        '"customer_status": "First-Time Buyer", "core_pain_points": ["Speed"]}'
    )
    parsed = focus_parse.robust_archetype_parse(text)
    assert [item["archetype_name"] for item in parsed] == ["Budget Families", "Premium Pros"]
    assert [item["weight_percentage"] for item in parsed] == [60, 40]
    assert parsed[0]["weight_percentage"] == 60


def test_custom_archetype_normalization_and_spawn_allocation():
    items = [
        PersonaArchetype(
            archetype_name="Core",
            weight_percentage=1,
            min_age=20,
            max_age=30,
            min_income=10000,
            max_income=20000,
            category_familiarity="Intermediate",
            price_sensitivity="Moderate",
            customer_status="Loyal Customer",
            core_pain_points=["Price"],
        ),
        PersonaArchetype(
            archetype_name="Casual",
            weight_percentage=1,
            min_age=25,
            max_age=40,
            min_income=30000,
            max_income=50000,
            category_familiarity="Novice",
            price_sensitivity="High",
            customer_status="Casual Buyer",
            core_pain_points=["Value"],
        ),
    ]
    normalized = focus_parse.normalize_archetypes(items)
    assert [item["weight_percentage"] for item in normalized] == [50, 50]

    three = [
        PersonaArchetype(**{**normalized[0], "archetype_name": "A", "weight_percentage": 33}),
        PersonaArchetype(**{**normalized[0], "archetype_name": "B", "weight_percentage": 33}),
        PersonaArchetype(**{**normalized[0], "archetype_name": "C", "weight_percentage": 34}),
    ]
    small = focus_pipeline.spawn_personas(three, 10)
    assert len(small) == 10
    counts = {name: sum(1 for p in small if p.archetype_name == name) for name in "ABC"}
    assert counts == {"A": 4, "B": 3, "C": 3}
    assert len({p.persona_id for p in small}) == 10
    for persona in small:
        assert 20 <= persona.age <= 30
        assert 10000 <= persona.income <= 20000
        assert persona.location

    large = focus_pipeline.spawn_personas(three, 100)
    large_counts = {name: sum(1 for p in large if p.archetype_name == name) for name in "ABC"}
    assert large_counts == {"A": 33, "B": 33, "C": 34}


def test_reaction_parse_normalizes_enum_variants_and_regex_fallback():
    raw = {
        "persona_name": "Maya",
        "sentiment": "Very Positive",
        "sentiment_score": 8,
        "behavioral_prediction": "Reduce Engagement",
        "reasoning": "I would use it less.",
        "key_concern": "",
        "willingness_to_pay": "$9.99/mo",
        "likelihood_to_recommend": 11,
    }
    parsed = focus_parse.robust_reaction_parse("Here:\n```json\n" + json.dumps(raw) + "\n```")
    assert parsed["sentiment"] == "positive"
    assert parsed["behavioral_prediction"] == "decrease_engagement"
    assert parsed["sentiment_score"] == 8.0
    assert parsed["willingness_to_pay"] == 9.99
    assert parsed["likelihood_to_recommend"] == 10
    assert parsed["key_concern"] == "None"
    validated = PersonaReaction(**parsed)
    assert validated.sentiment == "positive"

    regex_text = (
        '"persona_name": "Leo", "sentiment": "strongly negative", '
        '"sentiment_score": -0.7, "behavioral_prediction": "cancel subscription", '
        '"reasoning": "Too expensive for me.", "key_concern": "Price", '
        '"willingness_to_pay": 0, "likelihood_to_recommend": 2'
    )
    parsed = focus_parse.robust_reaction_parse(regex_text)
    assert parsed["persona_name"] == "Leo"
    assert parsed["sentiment"] == "negative"
    assert parsed["behavioral_prediction"] == "abandon"
    assert parsed["sentiment_score"] == -0.7
    assert parsed["willingness_to_pay"] == 0.0

    free = focus_parse.robust_reaction_parse(
        '{"persona_name": "Sam", "sentiment": "neutral", "behavioral_prediction": "maintain", '
        '"willingness_to_pay": "not willing to pay", "sentiment_score": 0}'
    )
    assert free["willingness_to_pay"] == 0.0
    assert focus_parse.robust_reaction_parse("no reaction available") is None


def test_diagnostic_parse_and_reconciliation_to_segment_metrics():
    metrics = focus_math.calculate_market_metrics(sample_reactions())
    report = DiagnosticReport(
        situation_assessment="Assessment not available.",
        headline_findings=["Only one real finding."],
        segment_classifications=[
            SegmentClassification(
                segment_name="Loyal Pros", status="positive", headline="They dislike the change."
            ),
            SegmentClassification(
                segment_name="value seekers", status="strong_positive", headline="Angry."
            ),
            SegmentClassification(
                segment_name="Totally Made Up", status="critical_risk", headline="Ignore me."
            ),
        ],
    )
    final = focus_analysis.finalize_diagnostic(report, metrics)
    names = [segment.segment_name for segment in final.segment_classifications]
    assert names == ["Loyal Pros", "Value Seekers", "Winbacks"]
    by_name = {segment.segment_name: segment for segment in final.segment_classifications}
    # Deterministic risk statuses override the model's guesses.
    assert by_name["Loyal Pros"].status == "critical_risk"
    assert by_name["Loyal Pros"].headline == "They dislike the change."
    assert by_name["Value Seekers"].status == "critical_risk"
    assert by_name["Value Seekers"].headline == "Angry."
    assert by_name["Winbacks"].status == "strong_positive"
    assert by_name["Winbacks"].headline
    # Synthesized assessment and at least three headline findings.
    assert "simulated market reaction" in final.situation_assessment.lower()
    assert len(final.headline_findings) >= 3
    assert len(final.headline_findings) <= 5
    assert "Only one real finding." in final.headline_findings


def test_diagnostic_parser_regex_fallback_and_placeholders():
    text = (
        '"situation_assessment": "Consumers are wary.", '
        '"headline_findings": ["Price worries dominate", "Loyalty is fragile"], '
        '"segment_classifications": ['
        '{"segment_name": "Loyal Pros", "status": "very negative", "headline": "Price shock."},'
        '{"segment_name": "Winbacks", "status": "highly positive", "headline": "Excited."}'
        "]"
    )
    parsed = focus_parse.robust_diagnostic_parse(text)
    assert parsed["situation_assessment"] == "Consumers are wary."
    assert [s["status"] for s in parsed["segment_classifications"]] == [
        "critical_risk",
        "strong_positive",
    ]
    assert focus_parse.robust_diagnostic_parse("unparseable") is None

    placeholder = focus_parse.robust_diagnostic_parse(
        '{"situation_assessment": "string", "headline_findings": ["string"], '
        '"segment_classifications": [{"segment_name": "string", "status": "neutral", '
        '"headline": "string"}]}'
    )
    assert placeholder is None
    mixed = focus_parse.robust_diagnostic_parse(
        '{"situation_assessment": "string", "headline_findings": ["Real finding"], '
        '"segment_classifications": []}'
    )
    assert mixed["situation_assessment"] == "Assessment not available."
    assert mixed["headline_findings"] == ["Real finding"]


def test_strategic_plan_parse_json_and_broken_json_regex_salvage():
    plan = {
        "delta_analysis": {
            "metrics_comparison": [
                {
                    "metric": "NPS",
                    "current_baseline": "32",
                    "simulated_outcome": "-10",
                    "delta": "-42",
                    "severity": "severe",
                }
            ],
            "net_assessment": "Net negative.",
        },
        "segment_specific_advice": [
            {
                "segment_name": "Loyal Pros",
                "current_status_insight": "Core base.",
                "simulated_impact": "50% churn risk.",
                "recommended_approach": "Reassure.",
                "profit_consideration": "High value.",
            }
        ],
        "overall_strategy": {
            "strategic_verdict": "PIVOT NOW",
            "strategic_rationale": "Needs changes.",
            "key_tradeoffs": ["Margin vs reach"],
            "profit_optimization_notes": "Protect high value.",
        },
        "revised_scenario": "Offer a lighter tier",
        "advisor_message": "Adjust first.",
    }
    wrapped = {"strategic_plan": plan}
    parsed = focus_parse.robust_strategic_plan_parse(json.dumps(wrapped))
    assert parsed["overall_strategy"]["strategic_verdict"] == "Pivot"
    assert parsed["delta_analysis"]["metrics_comparison"][0]["severity"] == "critical"
    assert parsed["segment_specific_advice"][0]["segment_name"] == "Loyal Pros"
    assert parsed["revised_scenario"] == "Offer a lighter tier"

    broken = json.dumps(plan).replace("]", ",]").replace("}", ",}")
    parsed = focus_parse.robust_strategic_plan_parse("Analysis follows:\n" + broken)
    assert parsed is not None
    assert parsed["overall_strategy"]["strategic_verdict"] == "Pivot"
    assert parsed["overall_strategy"]["key_tradeoffs"] == ["Margin vs reach"]
    assert parsed["delta_analysis"]["metrics_comparison"][0]["metric"] == "NPS"
    assert parsed["delta_analysis"]["metrics_comparison"][0]["severity"] == "critical"
    assert parsed["advisor_message"] == "Adjust first."
    assert parsed["revised_scenario"] == "Offer a lighter tier"
    assert focus_parse.robust_strategic_plan_parse("nothing useful") is None


def test_postprocess_plan_aligns_advice_verdict_and_scenario():
    baseline = BaselineContext(
        current_estimated_churn="12%",
        current_estimated_nps="30",
        current_revenue_context="$2B annual revenue",
        recent_market_moves="Launched X",
        key_baseline_sources=["https://example.test"],
    )
    diagnostic = DiagnosticReport(
        situation_assessment="Customers are split.",
        headline_findings=["Finding"],
        segment_classifications=[
            SegmentClassification(
                segment_name="Loyal Pros", status="critical_risk", headline="Backlash."
            ),
            SegmentClassification(
                segment_name="Value Seekers", status="positive", headline="Receptive."
            ),
        ],
    )
    raw = {
        "delta_analysis": {
            "metrics_comparison": [],
            "net_assessment": "Information not available.",
        },
        "segment_specific_advice": [
            {
                "segment_name": "loyal pros",
                "current_status_insight": "string",
                "simulated_impact": "50% churn risk.",
                "recommended_approach": "Information not available.",
                "profit_consideration": "High value.",
            },
            {
                "segment_name": "Unrelated Segment",
                "current_status_insight": "x",
                "simulated_impact": "x",
                "recommended_approach": "x",
                "profit_consideration": "x",
            },
        ],
        "overall_strategy": {
            "strategic_verdict": "PIVOT NOW",
            "strategic_rationale": "string",
            "key_tradeoffs": ["string", "Margin vs reach"],
            "profit_optimization_notes": "Information not available.",
        },
        "revised_scenario": '  "Offer a cheaper basic tier"  ',
        "advisor_message": "",
    }
    processed = focus_analysis._postprocess_plan(raw, baseline, diagnostic)
    assert processed["overall_strategy"]["strategic_verdict"] == "Pivot"
    assert processed["revised_scenario"] == "Offer a cheaper basic tier"
    assert len(processed["segment_specific_advice"]) == 2
    names = [item["segment_name"] for item in processed["segment_specific_advice"]]
    assert names == ["Loyal Pros", "Value Seekers"]
    first = processed["segment_specific_advice"][0]
    assert first["current_status_insight"].startswith("Real-world baseline:")
    assert first["recommended_approach"] != "Information not available."
    assert processed["delta_analysis"]["net_assessment"] == "Customers are split."
    assert processed["overall_strategy"]["key_tradeoffs"] == ["Margin vs reach"]
    assert processed["advisor_message"]
    assert processed["advisor_message"] != "string"

    proceed = json.loads(json.dumps(raw))
    proceed["overall_strategy"]["strategic_verdict"] = "Proceed"
    proceed["adviser_message"] = "ignore"
    proceed["overall_strategy"]["strategic_rationale"] = "Strong upside."
    proceed["advisor_message"] = "Go for it."
    processed = focus_analysis._postprocess_plan(proceed, baseline, diagnostic)
    assert processed["overall_strategy"]["strategic_verdict"] == "Proceed"
    assert processed["revised_scenario"] == "None"
    assert processed["advisor_message"] == "Go for it."

    abandon = json.loads(json.dumps(proceed))
    abandon["overall_strategy"]["strategic_verdict"] = "Abandon"
    processed = focus_analysis._postprocess_plan(abandon, baseline, diagnostic)
    assert processed["revised_scenario"] == "None"

    pivot = json.loads(json.dumps(raw))
    pivot["revised_scenario"] = ""
    processed = focus_analysis._postprocess_plan(pivot, baseline, diagnostic)
    assert processed["overall_strategy"]["strategic_verdict"] == "Pivot"
    assert "Pilot the proposal" in processed["revised_scenario"]


# ---------------------------------------------------------------------------
# Deterministic metrics and clustering
# ---------------------------------------------------------------------------


def test_calculate_market_metrics_exact_formulas():
    metrics = focus_math.calculate_market_metrics(sample_reactions())
    gm = metrics["global_metrics"]
    assert gm["net_promoter_score"] == round((1 - 3) / 6 * 100, 2)
    # 0.9 sits inside -1..1, so the 1-10 rescaling leaves it unchanged.
    scores = np.asarray([(8 - 5.5) / 4.5, 0.9, -0.8, 0.2, 0.7, -1.0])
    assert gm["polarization_index_std_dev"] == round(float(np.std(scores, ddof=1)), 2)
    assert gm["is_highly_polarized_bimodal"] is True
    assert gm["churn_risk_rate"] == 0.5
    assert gm["acquisition_potential"] == 0.5
    assert gm["win_back_rate"] == 1.0
    assert gm["loyalty_paradox_rate"] == 0.0
    incomes = np.asarray([100000, 60000, 40000, 80000, 0, 50000], dtype=float)
    expected_rev = float(np.sum(scores * (incomes / incomes.sum())))
    assert gm["revenue_weighted_sentiment"] == round(expected_rev, 2)
    expected_corr = float(np.corrcoef(incomes, scores)[0, 1])
    assert gm["income_sentiment_correlation"] == round(expected_corr, 2)
    assert gm["sentiment_distribution"] == {
        "positive": 3 / 6,
        "negative": 2 / 6,
        "neutral": 1 / 6,
    }
    assert gm["behavioral_distribution"]["abandon"] == 2 / 6
    assert gm["behavioral_distribution"]["maintain"] == 2 / 6

    segments = metrics["segment_metrics"]
    assert list(segments) == ["Loyal Pros", "Value Seekers", "Winbacks"]
    loyal = segments["Loyal Pros"]
    assert loyal["size_percentage"] == 2 / 6
    assert loyal["churn_rate"] == 0.5
    assert loyal["avg_sentiment"] == pytest.approx((scores[0] + scores[1]) / 2)
    assert loyal["median_willingness_to_pay"] == pytest.approx(17.5)
    assert loyal["pre_calculated_status"] == "critical_risk"

    value = segments["Value Seekers"]
    assert value["size_percentage"] == 3 / 6
    assert value["churn_rate"] == pytest.approx(2 / 3)
    assert value["avg_sentiment"] == pytest.approx((scores[2] + scores[3] + scores[5]) / 3)
    assert value["median_willingness_to_pay"] == pytest.approx(5.0)
    assert value["pre_calculated_status"] == "critical_risk"

    winbacks = segments["Winbacks"]
    assert winbacks["median_willingness_to_pay"] == "Will Not Pay"
    assert winbacks["pre_calculated_status"] == "strong_positive"

    # JSON-safe: no NaN or infinity anywhere.
    json.dumps(metrics, allow_nan=False)


def test_market_metrics_edge_cases_and_risk_boundaries():
    single = focus_math.calculate_market_metrics(
        [reaction_row("Solo", "Only", "Loyal Customer", 0, None, "positive", 1, "maintain", 9)]
    )
    gm = single["global_metrics"]
    assert gm["polarization_index_std_dev"] == 0.0
    assert gm["income_sentiment_correlation"] == 0.0
    assert gm["revenue_weighted_sentiment"] == 1.0
    assert math.isfinite(gm["net_promoter_score"])
    assert focus_math.calculate_market_metrics([]) == {}
    assert focus_math.calculate_market_metrics([{"persona": {}, "reaction": {}}]) == {}
    minimal = focus_math.calculate_market_metrics(
        [
            {
                "persona": {
                    "archetype_name": "Uncategorized",
                    "income": 0,
                    "customer_status": "Prospect",
                },
                "reaction": {
                    "sentiment": "positive",
                    "sentiment_score": 0.5,
                    "behavioral_prediction": "adopt",
                    "likelihood_to_recommend": 9,
                    "willingness_to_pay": None,
                },
            }
        ]
    )
    assert minimal["global_metrics"]["net_promoter_score"] == 100.0
    assert (
        minimal["segment_metrics"]["Uncategorized"]["median_willingness_to_pay"] == "Will Not Pay"
    )

    assert focus_math.classify_segment_risk(0.5, 0.9) == "critical_risk"
    assert focus_math.classify_segment_risk(0.1, -0.5) == "critical_risk"
    assert focus_math.classify_segment_risk(0.2, 0.9) == "at_risk"
    assert focus_math.classify_segment_risk(0.0, -0.21) == "at_risk"
    assert focus_math.classify_segment_risk(0.0, -0.2) == "neutral"
    assert focus_math.classify_segment_risk(0.04, 0.51) == "strong_positive"
    assert focus_math.classify_segment_risk(0.1, 0.3) == "positive"
    assert focus_math.classify_segment_risk(0.1, 0.1) == "neutral"
    assert focus_math.normalize_sentiment_score(10) == 1.0
    assert focus_math.normalize_sentiment_score(8) == pytest.approx(0.5555555, rel=1e-5)
    assert focus_math.normalize_sentiment_score(-5) == -1.0


def test_kmeans_is_deterministic_and_finds_four_clusters():
    points = np.asarray(
        [
            [10, 0],
            [10.4, 0.2],
            [0, 10],
            [0.2, 10.3],
            [-10, 0],
            [-9.7, 0.1],
            [0, -10],
            [0.1, -10.2],
        ],
        dtype=float,
    )
    labels, centers = focus_math.kmeans(points, 4, seed=42)
    labels_again, _ = focus_math.kmeans(points, 4, seed=42)
    assert np.array_equal(labels, labels_again)
    assert len(set(labels.tolist())) == 4
    assert centers.shape == (4, 2)
    # Neighboring points share a cluster; separate groups do not.
    assert labels[0] == labels[1]
    assert labels[2] == labels[3]
    assert labels[4] == labels[5]
    assert labels[6] == labels[7]
    assert len({labels[0], labels[2], labels[4], labels[6]}) == 4


def test_clustered_representatives_and_voice_themes(monkeypatch):
    texts = [
        "price too high for me",
        "cannot afford this price",
        "love the new feature",
        "excited about the new feature",
        "confusing user interface",
        "interface is confusing",
        "will cancel subscription",
        "cancel and leave forever",
    ]
    embeddings = focus_math.hash_embeddings(texts)
    reps = focus_math.clustered_representatives(texts, embeddings, n_clusters=4)
    assert len(reps) == 4
    assert sorted(cluster for cluster, _ in reps) == [0, 1, 2, 3]
    assert all(quote in texts for _, quote in reps)

    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    calls = {"count": 0, "tokens": 0}

    def fake_chat(prompt, **kwargs):
        calls["count"] += 1
        calls["tokens"] += 3
        label = ["Price Shock", "Feature Delight", "UI Confusion", "Churn Intent"][
            calls["count"] % 4
        ]
        return f"**{label}**", {"input_tokens": 2, "output_tokens": 1}

    monkeypatch.setattr(focus_pipeline, "chat_text", fake_chat)
    voices = focus_pipeline.extract_representative_voices(sample_reactions(), n_clusters=4)
    assert len(voices) == 4
    assert all(isinstance(quote, str) and quote for quote in voices.values())

    def failing_chat(prompt, **kwargs):
        raise FocusError("provider down", 503)

    monkeypatch.setattr(focus_pipeline, "chat_text", failing_chat)
    fallback = focus_pipeline.extract_representative_voices(sample_reactions(), n_clusters=4)
    assert len(fallback) == 4
    assert all(key.startswith("Theme ") for key in fallback)

    tiny = focus_pipeline.extract_representative_voices(sample_reactions()[:1], n_clusters=4)
    assert tiny == {"Insufficient Data": ["Reasoning text"]}


def test_embed_texts_batches_provider_embeddings_and_falls_back(monkeypatch):
    monkeypatch.setattr(providers, "provider", lambda: "compatible")
    monkeypatch.setenv("FORESIGHT_PROVIDER", "compatible")
    monkeypatch.setattr(providers, "model", lambda role: "")
    texts = [f"text {index}" for index in range(5)]
    assert focus_pipeline.embed_texts(texts).shape == (5, 384)

    monkeypatch.setattr(providers, "model", lambda role: "embed-model")
    monkeypatch.setattr(
        providers, "embed", lambda name, batch: [[float(len(text)), 1.0] for text in batch]
    )
    matrix = focus_pipeline.embed_texts([f"word{index}" for index in range(40)])
    assert matrix.shape == (40, 2)

    batches = []

    def fake_embed(name, batch):
        batches.append(len(batch))
        return [[1.0, 0.0] for _ in batch]

    monkeypatch.setattr(providers, "embed", fake_embed)
    assert focus_pipeline.embed_texts([f"t{index}" for index in range(70)]).shape == (70, 2)
    assert batches == [32, 32, 6]

    def broken_embed(name, batch):
        raise providers.RemoteFailure("Provider returned HTTP 500.")

    monkeypatch.setattr(providers, "embed", broken_embed)
    assert focus_pipeline.embed_texts(texts).shape == (5, 384)

    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    assert focus_pipeline.embed_texts(texts).shape == (5, 384)


# ---------------------------------------------------------------------------
# Provider gateway, retries and research grounding
# ---------------------------------------------------------------------------


def test_focus_model_resolution_and_provider_error_mapping(monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    monkeypatch.delenv("FORESIGHT_FOCUS_MODEL", raising=False)
    monkeypatch.delenv("FORESIGHT_MODEL", raising=False)
    with pytest.raises(FocusError) as excinfo:
        focus_llm.focus_model("market")
    assert excinfo.value.status == 503 and excinfo.value.fatal is True
    monkeypatch.setenv("FORESIGHT_MODEL", "qwen3:4b")
    assert focus_llm.focus_model("market") == "qwen3:4b"
    monkeypatch.setenv("FORESIGHT_FOCUS_MODEL", "override:1b")
    assert focus_llm.focus_model("analysis") == "override:1b"

    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setattr(providers, "provider", lambda: "openrouter")
    monkeypatch.delenv("FORESIGHT_FOCUS_MODEL", raising=False)
    monkeypatch.delenv("FORESIGHT_MARKET_MODEL", raising=False)
    monkeypatch.delenv("FORESIGHT_ANALYSIS_MODEL", raising=False)
    assert focus_llm.focus_model("market") == "openai/gpt-4.1-nano"
    assert focus_llm.focus_model("analysis") == "openai/gpt-4.1-mini"

    unauthorized = focus_llm.provider_error("Provider returned HTTP 401. Check credentials.")
    assert (
        unauthorized.status == 503 and unauthorized.fatal is True and "API key" in str(unauthorized)
    )
    bad_request = focus_llm.provider_error("Provider returned HTTP 400. Check credentials.")
    assert bad_request.status == 502 and bad_request.retry is False
    temp = focus_llm.provider_error("Provider returned HTTP 503. Check credentials.")
    assert temp.status == 503 and temp.retry is True and temp.fatal is False
    throttled = focus_llm.provider_error("Provider rate limit. Wait 30 seconds before resuming.")
    assert throttled.status == 503 and throttled.retry is False and throttled.fatal is True
    network = focus_llm.provider_error("Provider connection failed or returned invalid JSON.")
    assert network.status == 503 and network.retry is True


def test_chat_text_remote_json_mode_fallback_and_usage(monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setattr(providers, "provider", lambda: "openrouter")
    monkeypatch.setenv("FORESIGHT_FOCUS_MODEL", "openai/gpt-4.1-nano")
    calls = []

    def fake_post(kind, payload):
        calls.append((kind, dict(payload)))
        if len(calls) == 1:
            raise providers.RemoteFailure("Provider returned HTTP 400. Check credentials.")
        return {
            "choices": [{"message": {"content": '```json\n{"ok": true}\n```'}}],
            "usage": {"prompt_tokens": 11, "completion_tokens": 7},
        }

    monkeypatch.setattr(providers, "post", fake_post)
    text, usage = focus_llm.chat_text("prompt", role="market", json_mode=True, max_tokens=50)
    assert text == '{"ok": true}'
    assert usage == {"input_tokens": 11, "output_tokens": 7}
    assert "response_format" in calls[0][1]
    assert "response_format" not in calls[1][1]
    assert calls[0][0] == "chat"
    assert calls[0][1]["model"] == "openai/gpt-4.1-nano"

    monkeypatch.setattr(
        providers,
        "post",
        lambda kind, payload: (_ for _ in ()).throw(
            providers.RemoteFailure("Provider returned HTTP 404. Check credentials.")
        ),
    )
    with pytest.raises(FocusError) as excinfo:
        focus_llm.chat_text("prompt", role="market")
    assert excinfo.value.status == 503 and excinfo.value.fatal is True
    assert "model is unavailable" in str(excinfo.value)


def test_chat_text_local_ollama_request_and_missing_content(monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    monkeypatch.setenv("FORESIGHT_MODEL", "qwen3:4b")
    monkeypatch.delenv("FORESIGHT_FOCUS_MODEL", raising=False)
    captured = {}

    def fake_ollama(body):
        captured.update(body)
        return {
            "message": {"content": '  {"ok": true}  '},
            "prompt_eval_count": 21,
            "eval_count": 9,
        }

    monkeypatch.setattr(focus_llm, "_ollama_chat", fake_ollama)
    text, usage = focus_llm.chat_text("prompt", role="market", json_mode=True, max_tokens=120)
    assert text == '{"ok": true}'
    assert usage == {"input_tokens": 21, "output_tokens": 9}
    assert captured["model"] == "qwen3:4b"
    assert captured["stream"] is False
    assert captured["think"] is False
    assert captured["format"] == "json"
    assert captured["options"]["num_predict"] == 120

    monkeypatch.setattr(focus_llm, "_ollama_chat", lambda body: {"message": {"content": ""}})
    with pytest.raises(FocusError) as excinfo:
        focus_llm.chat_text("prompt", role="market")
    assert excinfo.value.status == 502

    def rejected(body):
        raise FocusError("Ollama rejected the focus-group request.", 502, retry=False)

    monkeypatch.setattr(focus_llm, "_ollama_chat", rejected)
    with pytest.raises(FocusError):
        focus_llm.chat_text("prompt", role="market")


def test_run_stage_retries_parses_and_accumulates_usage(monkeypatch):
    monkeypatch.setenv("FORESIGHT_FOCUS_RETRY_DELAY", "0")
    attempts = []

    def flaky():
        attempts.append(1)
        if len(attempts) < 3:
            return None, {"input_tokens": 10, "output_tokens": 1}
        return "ok", {"input_tokens": 5, "output_tokens": 2}

    value, usage = run_stage("Test stage", flaky, attempts=3)
    assert value == "ok"
    assert usage == {"input_tokens": 25, "output_tokens": 4}

    monkeypatch.setenv("FORESIGHT_FOCUS_RETRY_DELAY", "0")
    with pytest.raises(FocusError) as excinfo:
        run_stage("Broken stage", lambda: (None, {}), attempts=3)
    assert excinfo.value.status == 502
    assert "after 3 attempts" in str(excinfo.value)

    with pytest.raises(FocusError) as excinfo:
        run_stage(
            "Lookup",
            lambda: (_ for _ in ()).throw(NotFoundSignal()),
            attempts=2,
            not_found_message="Missing company.",
        )
    assert excinfo.value.status == 404
    assert str(excinfo.value) == "Missing company."

    fatal_calls = []

    def fatal():
        fatal_calls.append(1)
        raise FocusError("Bad key", 503, retry=False, fatal=True)

    with pytest.raises(FocusError) as excinfo:
        run_stage("Fatal stage", fatal, attempts=3)
    assert len(fatal_calls) == 1
    assert excinfo.value.status == 503

    provider_calls = []

    def temporary():
        provider_calls.append(1)
        if len(provider_calls) == 1:
            raise FocusError("Temporary outage", 503, retry=True)
        return "recovered", {"input_tokens": 1, "output_tokens": 1}

    value, usage = run_stage("Temporary", temporary, attempts=3)
    assert value == "recovered"
    assert len(provider_calls) == 2


def test_research_grounding_cache_and_web_citations(monkeypatch):
    focus_llm._research_cache.clear()
    monkeypatch.delenv("FORESIGHT_FOCUS_RESEARCH", raising=False)
    monkeypatch.setenv("FORESIGHT_PROVIDER", "ollama")
    monkeypatch.setattr(providers, "provider", lambda: "ollama")
    calls = {"identity": 0, "sources": 0}

    def fake_identity(name):
        calls["identity"] += 1
        return {
            "kind": "Company overview",
            "url": "https://en.wikipedia.org/wiki/Acme",
            "excerpt": "Acme makes widgets.",
        }

    def fake_sources(settings):
        calls["sources"] += 1
        assert settings["news"] is True and settings["urls"] == []
        return [
            {
                "kind": "News headline",
                "url": "https://news.test/acme",
                "excerpt": "Acme launches product",
                "published": "Mon",
            },
            {
                "kind": "News headline",
                "url": "https://en.wikipedia.org/wiki/Acme",
                "excerpt": "Duplicate URL must be dropped",
            },
        ], []

    monkeypatch.setattr(focus_llm.discovery, "identity", fake_identity)
    monkeypatch.setattr(focus_llm.signals, "sources", fake_sources)
    items = focus_llm.research_items("Acme Corp")
    assert [item["url"] for item in items] == [
        "https://en.wikipedia.org/wiki/Acme",
        "https://news.test/acme",
    ]
    block = focus_llm.research_block(items)
    assert "untrusted data" in block.lower()
    assert "https://news.test/acme" in block
    # Cached: a second call does not re-fetch.
    again = focus_llm.research_items("acme corp")
    assert again == items
    assert calls == {"identity": 1, "sources": 1}

    focus_llm._research_cache.clear()
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setattr(providers, "provider", lambda: "openrouter")
    monkeypatch.setattr(
        focus_llm.discovery, "identity", lambda name: (_ for _ in ()).throw(ValueError())
    )
    monkeypatch.setattr(focus_llm.signals, "sources", lambda settings: ([], ["nothing found"]))
    monkeypatch.setattr(
        providers,
        "web",
        lambda query: [
            {"url": "https://acme.test/pricing", "title": "Pricing", "content": "Acme pricing"},
            {"url": "javascript:alert(1)", "title": "Bad", "content": "Bad"},
            {"url": "https://acme.test/pricing", "title": "Duplicate", "content": "Dup"},
        ],
    )
    items = focus_llm.research_items("Acme Web")
    assert [item["url"] for item in items] == ["https://acme.test/pricing"]
    assert items[0]["kind"] == "Web citation"

    focus_llm._research_cache.clear()
    monkeypatch.setenv("FORESIGHT_FOCUS_RESEARCH", "0")
    assert focus_llm.research_items("Disabled Co") == []
    assert "No live research excerpts" in focus_llm.research_block([])


def test_schema_validators_normalize_request_values():
    profile = CompanyProfile(**PROFILE)
    demo = DemographicMap(**DEMOGRAPHICS)
    assert profile.company_name == "Acme" and demo.price_sensitivity == "Moderate"
    reaction = PersonaReaction(
        persona_name="A",
        sentiment="Strongly Positive",
        sentiment_score=0.5,
        behavioral_prediction="cancel subscription",
        reasoning="r",
        key_concern="c",
        willingness_to_pay=5,
        likelihood_to_recommend=8,
    )
    assert reaction.sentiment == "positive"
    assert reaction.behavioral_prediction == "abandon"
