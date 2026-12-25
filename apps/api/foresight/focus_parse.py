"""Tolerant JSON + regex parsers for every model response in the focus pipeline."""

import json
import math
import re

from .focus_schemas import (
    ALLOWED_BEHAVIORS,
    ALLOWED_SENTIMENTS,
    normalize_behavior,
    normalize_customer_status,
    normalize_segment_status,
    normalize_sentiment,
    normalize_severity,
    normalize_verdict,
)
from .focus_text import (
    as_float,
    as_int,
    as_str,
    as_str_list,
    as_willingness_to_pay,
    clean_text,
    extract_json,
    extract_nested_payload,
    first_value,
    regex_list,
    regex_number,
    regex_str,
    select_mapping,
    slice_container,
)

NOT_AVAILABLE = "Information not available."
MAX_ARCHETYPES = 12

PROFILE_TEXT = (
    "company_name",
    "product_description",
    "target_audience",
    "pricing_model",
    "market_position",
    "unique_value_proposition",
)
PROFILE_LISTS = ("list_of_products", "key_competitors", "core_pain_points_solved")
PROFILE_FIELDS = PROFILE_TEXT + PROFILE_LISTS

DEMO_TEXT = ("age_distribution", "income_distribution", "geographic_trends", "price_sensitivity")
DEMO_FIELDS = DEMO_TEXT + ("behavioral_segments",)

BASE_TEXT = (
    "current_estimated_churn",
    "current_estimated_nps",
    "current_revenue_context",
    "recent_market_moves",
)
BASE_FIELDS = BASE_TEXT + ("key_baseline_sources",)

REACTION_FIELDS = (
    "persona_name",
    "sentiment",
    "sentiment_score",
    "behavioral_prediction",
    "reasoning",
    "key_concern",
    "willingness_to_pay",
    "likelihood_to_recommend",
)

DIAG_FIELDS = ("situation_assessment", "headline_findings", "segment_classifications")
PLAN_SECTION_KEYS = {"delta_analysis", "segment_specific_advice", "overall_strategy"}

PLACEHOLDER_NAMES = {
    "",
    "string",
    "name",
    "segment",
    "segment name",
    "segment_name",
    "archetype_name",
    "company_name",
    "unknown",
    "information not available",
    "not available",
    "n/a",
    "none",
}


def _valid_name(value, fallback: str = "") -> str:
    text = as_str(value, "").strip(" .,:;\"'")
    if text.casefold() in PLACEHOLDER_NAMES:
        return fallback
    return text


# ---------------------------------------------------------------------------
# Company profile
# ---------------------------------------------------------------------------


def _profile_from_mapping(mapping: dict) -> dict:
    result = {}
    for key in PROFILE_TEXT:
        result[key] = as_str(mapping.get(key), NOT_AVAILABLE)
    for key in PROFILE_LISTS:
        result[key] = as_str_list(mapping.get(key))
    return result


def robust_company_profile_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, set(PROFILE_FIELDS))
    if isinstance(mapping, dict) and sum(1 for key in PROFILE_FIELDS if key in mapping) >= 2:
        result = _profile_from_mapping(mapping)
        text_found = sum(1 for key in PROFILE_TEXT if result[key] != NOT_AVAILABLE)
        if (
            text_found >= 2
            or result["product_description"] != NOT_AVAILABLE
            or any(result[key] for key in PROFILE_LISTS)
        ):
            return result
    result = {key: regex_str(clean, key, NOT_AVAILABLE) for key in PROFILE_TEXT}
    for key in PROFILE_LISTS:
        result[key] = regex_list(clean, key)
    found_text = sum(1 for key in PROFILE_TEXT if result[key] != NOT_AVAILABLE)
    if not found_text and not any(result[key] for key in PROFILE_LISTS):
        return None
    return result


# ---------------------------------------------------------------------------
# Demographic map
# ---------------------------------------------------------------------------


def _demographic_from_mapping(mapping: dict) -> dict:
    result = {key: as_str(mapping.get(key), NOT_AVAILABLE) for key in DEMO_TEXT}
    result["behavioral_segments"] = as_str_list(mapping.get("behavioral_segments"))
    return result


def robust_demographic_map_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, set(DEMO_FIELDS))
    if isinstance(mapping, dict) and sum(1 for key in DEMO_FIELDS if key in mapping) >= 2:
        result = _demographic_from_mapping(mapping)
        text_found = sum(1 for key in DEMO_TEXT if result[key] != NOT_AVAILABLE)
        if text_found or result["behavioral_segments"]:
            return result
    result = {key: regex_str(clean, key, NOT_AVAILABLE) for key in DEMO_TEXT}
    result["behavioral_segments"] = regex_list(clean, "behavioral_segments")
    found_text = sum(1 for key in DEMO_TEXT if result[key] != NOT_AVAILABLE)
    if not found_text and not result["behavioral_segments"]:
        return None
    return result


# ---------------------------------------------------------------------------
# Baseline context
# ---------------------------------------------------------------------------


def _baseline_from_mapping(mapping: dict) -> dict:
    result = {key: as_str(mapping.get(key), "UNKNOWN") for key in BASE_TEXT}
    result["key_baseline_sources"] = as_str_list(mapping.get("key_baseline_sources"))
    return result


def robust_baseline_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, set(BASE_FIELDS))
    if isinstance(mapping, dict) and any(key in mapping for key in BASE_FIELDS):
        result = _baseline_from_mapping(mapping)
        if any(result[key] != "UNKNOWN" for key in BASE_TEXT) or result["key_baseline_sources"]:
            return result
    result = {key: regex_str(clean, key, "UNKNOWN") for key in BASE_TEXT}
    result["key_baseline_sources"] = regex_list(clean, "key_baseline_sources")
    found = sum(1 for key in BASE_TEXT if result[key] != "UNKNOWN")
    if not found and not result["key_baseline_sources"]:
        return None
    return result


# ---------------------------------------------------------------------------
# Persona archetypes
# ---------------------------------------------------------------------------


def _range_pair(item: dict, lo_keys, hi_keys, range_keys, default_lo: int, default_hi: int):
    lo = first_value(item, *lo_keys)
    hi = first_value(item, *hi_keys)
    if lo is None or hi is None:
        raw_range = first_value(item, *range_keys)
        if raw_range is not None:
            numbers = re.findall(r"\d+(?:\.\d+)?\s*[km]?", str(raw_range).lower())
            if len(numbers) >= 2:
                if lo is None:
                    lo = numbers[0]
                if hi is None:
                    hi = numbers[1]
    return as_int(lo, default_lo), as_int(hi, default_hi)


def _to_archetype(item: dict) -> dict | None:
    if not isinstance(item, dict):
        return None
    raw_name = as_str(
        first_value(item, "archetype_name", "name", "archetype", "title", "segment"),
        "",
    )
    name = _valid_name(raw_name)
    if not name:
        return None
    min_age, max_age = _range_pair(
        item,
        ("min_age", "min_age_years"),
        ("max_age", "max_age_years"),
        ("age_range", "age"),
        18,
        35,
    )
    min_income, max_income = _range_pair(
        item,
        ("min_income", "min_income_usd"),
        ("max_income", "max_income_usd"),
        ("income_range", "income"),
        30000,
        80000,
    )
    weight = as_int(
        first_value(item, "weight_percentage", "weight", "weight_percent", "percentage", "share"),
        10,
    )
    familiarity = as_str(
        first_value(item, "category_familiarity", "familiarity", "category_knowledge"),
        "Intermediate",
    )
    price_sensitivity = as_str(
        first_value(item, "price_sensitivity", "price_sensitivity_level", "sensitivity"),
        "Moderate",
    )
    status = normalize_customer_status(
        first_value(item, "customer_status", "usage_tier", "status"),
        "Casual Buyer",
    )
    pains = as_str_list(
        first_value(item, "core_pain_points", "pain_points", "core_pain_points_solved")
    )
    return {
        "archetype_name": name,
        "weight_percentage": weight,
        "min_age": min_age,
        "max_age": max_age,
        "min_income": min_income,
        "max_income": max_income,
        "category_familiarity": familiarity,
        "price_sensitivity": price_sensitivity,
        "customer_status": status,
        "core_pain_points": pains or ["Price and perceived value"],
    }


def _normalize_weights(weights: list[int]) -> list[int]:
    count = len(weights)
    if count == 0:
        return []
    if count == 1:
        return [100]
    raw = [max(1, int(weight)) for weight in weights]
    remaining = 100 - count
    total = sum(raw)
    exact = [weight * remaining / total for weight in raw]
    floors = [math.floor(value) for value in exact]
    leftover = remaining - sum(floors)
    order = sorted(
        range(count),
        key=lambda index: (exact[index] - floors[index], raw[index], -index),
        reverse=True,
    )
    for index in order[:leftover]:
        floors[index] += 1
    return [1 + floor for floor in floors]


def normalize_archetypes(items: list) -> list[dict]:
    """Sanitize archetypes and rescale weights to exactly 100%."""
    prepared = []
    for item in items:
        if hasattr(item, "model_dump"):
            item = item.model_dump()
        if not isinstance(item, dict):
            continue
        entry = dict(item)
        name = _valid_name(entry.get("archetype_name"), "")
        if not name:
            continue
        entry["archetype_name"] = name[:120]
        min_age = max(0, min(120, as_int(entry.get("min_age"), 18)))
        max_age = max(0, min(120, as_int(entry.get("max_age"), 35)))
        if min_age > max_age:
            min_age, max_age = max_age, min_age
        min_income = max(0, min(1_000_000_000, as_int(entry.get("min_income"), 30000)))
        max_income = max(0, min(1_000_000_000, as_int(entry.get("max_income"), 80000)))
        if min_income > max_income:
            min_income, max_income = max_income, min_income
        entry["min_age"] = min_age
        entry["max_age"] = max_age
        entry["min_income"] = min_income
        entry["max_income"] = max_income
        entry["weight_percentage"] = max(1, min(1000, as_int(entry.get("weight_percentage"), 10)))
        entry["category_familiarity"] = as_str(entry.get("category_familiarity"), "Intermediate")
        entry["price_sensitivity"] = as_str(entry.get("price_sensitivity"), "Moderate")
        entry["customer_status"] = normalize_customer_status(
            entry.get("customer_status"), "Casual Buyer"
        )
        pains = as_str_list(entry.get("core_pain_points"))
        entry["core_pain_points"] = pains or ["Price and perceived value"]
        prepared.append(entry)
    prepared = prepared[:MAX_ARCHETYPES]
    if not prepared:
        return []
    weights = _normalize_weights([entry["weight_percentage"] for entry in prepared])
    for entry, weight in zip(prepared, weights):
        entry["weight_percentage"] = weight
    return prepared


def _regex_value(text: str, key: str) -> str:
    pattern = r'"' + re.escape(key) + r'"\s*:\s*("(?:[^"\\]|\\.)*"|[^,}\n]+)'
    match = re.search(pattern, text)
    if not match:
        return ""
    value = match.group(1).strip()
    if value.startswith('"') and value.endswith('"'):
        return value[1:-1]
    return value


def robust_archetype_parse(text: str) -> list[dict] | None:
    clean = clean_text(text)
    data = extract_json(clean)
    json_items = None
    direct_list = False
    if isinstance(data, list):
        json_items = data
        direct_list = True
    elif isinstance(data, dict):
        payload = data if "archetypes" in data else extract_nested_payload(data, {"archetypes"})
        if isinstance(payload, dict) and isinstance(payload.get("archetypes"), list):
            json_items = payload["archetypes"]
            direct_list = True
        elif "archetype_name" in data:
            json_items = [data]
        else:
            nested = extract_nested_payload(data, {"archetype_name"})
            if isinstance(nested, dict):
                json_items = [nested]
    converted = []
    if isinstance(json_items, list):
        for item in json_items:
            if isinstance(item, dict):
                archetype = _to_archetype(item)
                if archetype:
                    converted.append(archetype)
        if converted and direct_list:
            return normalize_archetypes(converted)

    block_content = slice_container(clean, "archetypes", "[")
    search_text = block_content if block_content is not None else clean
    regex_converted = []
    for block in re.findall(r"\{([^{}]*?)\}", search_text):
        raw = {
            "archetype_name": regex_str(block, "archetype_name", ""),
            "category_familiarity": regex_str(block, "category_familiarity", ""),
            "price_sensitivity": regex_str(block, "price_sensitivity", ""),
            "customer_status": regex_str(block, "customer_status", ""),
            "core_pain_points": regex_list(block, "core_pain_points"),
        }
        for key in ("weight_percentage", "min_age", "max_age", "min_income", "max_income"):
            raw[key] = regex_number(block, key)
        archetype = _to_archetype(raw)
        if archetype:
            regex_converted.append(archetype)
    if len(regex_converted) > len(converted):
        converted = regex_converted
    if not converted:
        return None
    return normalize_archetypes(converted)


# ---------------------------------------------------------------------------
# Persona reaction
# ---------------------------------------------------------------------------


def _reaction_payload(mapping: dict) -> dict:
    score = as_float(mapping.get("sentiment_score"), 0.0)
    if not math.isfinite(score):
        score = 0.0
    score = max(-100.0, min(100.0, score))
    likelihood = max(1, min(10, as_int(mapping.get("likelihood_to_recommend"), 5)))
    sentiment = normalize_sentiment(mapping.get("sentiment"))
    behavior = normalize_behavior(mapping.get("behavioral_prediction"))
    if sentiment not in ALLOWED_SENTIMENTS:
        sentiment = "neutral"
    if behavior not in ALLOWED_BEHAVIORS:
        behavior = "maintain"
    return {
        "persona_name": as_str(mapping.get("persona_name"), "Unknown"),
        "sentiment": sentiment,
        "sentiment_score": score,
        "behavioral_prediction": behavior,
        "reasoning": as_str(mapping.get("reasoning"), "No reasoning provided."),
        "key_concern": as_str(mapping.get("key_concern"), "None"),
        "willingness_to_pay": as_willingness_to_pay(mapping.get("willingness_to_pay")),
        "likelihood_to_recommend": likelihood,
    }


def robust_reaction_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, set(REACTION_FIELDS))
    if isinstance(mapping, dict):
        present = [key for key in REACTION_FIELDS if key in mapping]
        if len(present) >= 2 or "sentiment" in mapping or "behavioral_prediction" in mapping:
            return _reaction_payload(mapping)
    raw = {
        key: regex_str(clean, key, "")
        for key in (
            "persona_name",
            "sentiment",
            "behavioral_prediction",
            "reasoning",
            "key_concern",
        )
    }
    for key in ("sentiment_score", "willingness_to_pay", "likelihood_to_recommend"):
        raw[key] = _regex_value(clean, key)
    if not any(
        raw[key] for key in ("persona_name", "sentiment", "behavioral_prediction", "reasoning")
    ):
        return None
    return _reaction_payload(raw)


# ---------------------------------------------------------------------------
# Diagnostic report
# ---------------------------------------------------------------------------


_FREE_PLACEHOLDERS = PLACEHOLDER_NAMES | {
    "assessment not available.",
    "no assessment available.",
    "segment name",
    "headline",
    "finding",
}


def _meaningful(value) -> str:
    text = as_str(value, "")
    if text.strip().casefold() in _FREE_PLACEHOLDERS:
        return ""
    return text


def _segment_from_mapping(item: dict) -> dict | None:
    if not isinstance(item, dict):
        return None
    name = _valid_name(first_value(item, "segment_name", "segment", "name"), "")
    if not name:
        return None
    return {
        "segment_name": name,
        "status": normalize_segment_status(
            first_value(item, "status", "classification", "risk_level")
        ),
        "headline": _meaningful(first_value(item, "headline", "summary", "finding", "description")),
    }


def _diagnostic_payload(mapping: dict) -> dict | None:
    assessment = _meaningful(mapping.get("situation_assessment"))
    findings = [
        cleaned
        for cleaned in (_meaningful(item) for item in as_str_list(mapping.get("headline_findings")))
        if cleaned
    ]
    segments_raw = mapping.get("segment_classifications")
    if isinstance(segments_raw, dict):
        segments_raw = [segments_raw]
    segments = []
    if isinstance(segments_raw, list):
        for item in segments_raw:
            if isinstance(item, dict):
                segment = _segment_from_mapping(item)
                if segment:
                    segments.append(segment)
    if not assessment and not findings and not segments:
        return None
    return {
        "situation_assessment": assessment or "Assessment not available.",
        "headline_findings": findings,
        "segment_classifications": segments,
    }


def robust_diagnostic_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, set(DIAG_FIELDS))
    if isinstance(mapping, dict) and sum(1 for key in DIAG_FIELDS if key in mapping) >= 2:
        payload = _diagnostic_payload(mapping)
        if payload:
            return payload
    assessment = regex_str(clean, "situation_assessment", "")
    findings = regex_list(clean, "headline_findings")
    segments = []
    segments_block = slice_container(clean, "segment_classifications", "[")
    if segments_block is not None:
        for block in re.findall(r"\{([^{}]*?)\}", segments_block):
            segments.append(
                {
                    "segment_name": regex_str(block, "segment_name", ""),
                    "status": regex_str(block, "status", "neutral"),
                    "headline": regex_str(block, "headline", ""),
                }
            )
    payload = _diagnostic_payload(
        {
            "situation_assessment": assessment,
            "headline_findings": findings,
            "segment_classifications": segments,
        }
    )
    return payload


# ---------------------------------------------------------------------------
# Strategic plan
# ---------------------------------------------------------------------------


def _advice_from_mapping(item: dict) -> dict | None:
    if not isinstance(item, dict):
        return None
    name = as_str(first_value(item, "segment_name", "segment", "name"), "")
    if not name:
        return None
    return {
        "segment_name": name,
        "current_status_insight": as_str(
            first_value(item, "current_status_insight", "current_status", "insight"),
            NOT_AVAILABLE,
        ),
        "simulated_impact": as_str(
            first_value(item, "simulated_impact", "impact", "simulated_effect"),
            NOT_AVAILABLE,
        ),
        "recommended_approach": as_str(
            first_value(item, "recommended_approach", "approach", "recommendation", "advice"),
            NOT_AVAILABLE,
        ),
        "profit_consideration": as_str(
            first_value(item, "profit_consideration", "profit", "margin_consideration"),
            NOT_AVAILABLE,
        ),
    }


def _plan_from_mapping(mapping: dict) -> dict | None:
    if not isinstance(mapping, dict):
        return None
    delta_raw = mapping.get("delta_analysis")
    delta_raw = delta_raw if isinstance(delta_raw, dict) else {}
    comparison_raw = delta_raw.get("metrics_comparison")
    comparison_raw = comparison_raw if isinstance(comparison_raw, list) else []
    comparison = []
    for item in comparison_raw:
        if not isinstance(item, dict):
            continue
        metric = as_str(first_value(item, "metric", "metric_name", "name"), "")
        if not metric:
            continue
        comparison.append(
            {
                "metric": metric,
                "current_baseline": as_str(
                    first_value(item, "current_baseline", "baseline", "current"),
                    NOT_AVAILABLE,
                ),
                "simulated_outcome": as_str(
                    first_value(
                        item,
                        "simulated_outcome",
                        "simulated",
                        "outcome",
                        "projected",
                        "simulated_value",
                    ),
                    NOT_AVAILABLE,
                ),
                "delta": as_str(first_value(item, "delta", "change", "gap"), NOT_AVAILABLE),
                "severity": normalize_severity(item.get("severity")),
            }
        )
    net_assessment = as_str(
        first_value(delta_raw, "net_assessment", "assessment", "summary"), NOT_AVAILABLE
    )

    advice_raw = mapping.get("segment_specific_advice")
    advice = []
    if isinstance(advice_raw, list):
        for item in advice_raw:
            if isinstance(item, dict):
                entry = _advice_from_mapping(item)
                if entry:
                    advice.append(entry)

    overall_raw = mapping.get("overall_strategy")
    overall_raw = overall_raw if isinstance(overall_raw, dict) else {}
    overall = {
        "strategic_verdict": normalize_verdict(overall_raw.get("strategic_verdict")),
        "strategic_rationale": as_str(overall_raw.get("strategic_rationale"), NOT_AVAILABLE),
        "key_tradeoffs": as_str_list(overall_raw.get("key_tradeoffs")),
        "profit_optimization_notes": as_str(
            overall_raw.get("profit_optimization_notes"), NOT_AVAILABLE
        ),
    }
    revised = as_str(mapping.get("revised_scenario"), "None") or "None"
    advisor_message = as_str(mapping.get("advisor_message"), "")

    has_content = (
        bool(comparison or advice)
        or (net_assessment != NOT_AVAILABLE)
        or (overall["strategic_rationale"] != NOT_AVAILABLE)
    )
    if not has_content:
        return None
    return {
        "delta_analysis": {
            "metrics_comparison": comparison,
            "net_assessment": net_assessment,
        },
        "segment_specific_advice": advice,
        "overall_strategy": overall,
        "revised_scenario": revised,
        "advisor_message": advisor_message,
    }


def _first_regex(block: str, keys, default: str = "") -> str:
    for key in keys:
        value = regex_str(block, key, "")
        if value:
            return value
    return default


def robust_strategic_plan_parse(text: str) -> dict | None:
    clean = clean_text(text)
    data = extract_json(clean)
    mapping = select_mapping(data, PLAN_SECTION_KEYS)
    if isinstance(mapping, dict):
        plan = _plan_from_mapping(mapping)
        if plan is not None:
            return plan

    delta_block = slice_container(clean, "delta_analysis", "{")
    comparison = []
    if delta_block:
        comparison_block = slice_container(delta_block, "metrics_comparison", "[")
        if comparison_block is not None:
            for block in re.findall(r"\{([^{}]*?)\}", comparison_block):
                comparison.append(
                    {
                        "metric": _first_regex(block, ("metric", "name"), ""),
                        "current_baseline": _first_regex(
                            block, ("current_baseline", "baseline", "current"), ""
                        ),
                        "simulated_outcome": _first_regex(
                            block,
                            ("simulated_outcome", "simulated", "projected", "outcome"),
                            "",
                        ),
                        "delta": _first_regex(block, ("delta", "change"), ""),
                        "severity": _first_regex(block, ("severity",), "medium"),
                    }
                )
    net_assessment = (
        _first_regex(delta_block, ("net_assessment", "assessment"), "") if delta_block else ""
    )

    advice = []
    advice_block = slice_container(clean, "segment_specific_advice", "[")
    if advice_block is not None:
        for block in re.findall(r"\{([^{}]*?)\}", advice_block):
            advice.append(
                {
                    "segment_name": _first_regex(block, ("segment_name", "segment"), ""),
                    "current_status_insight": _first_regex(
                        block, ("current_status_insight", "current_status"), ""
                    ),
                    "simulated_impact": _first_regex(block, ("simulated_impact", "impact"), ""),
                    "recommended_approach": _first_regex(
                        block, ("recommended_approach", "approach", "recommendation"), ""
                    ),
                    "profit_consideration": _first_regex(
                        block, ("profit_consideration", "profit"), ""
                    ),
                }
            )

    overall = {}
    overall_block = slice_container(clean, "overall_strategy", "{")
    if overall_block:
        overall = {
            "strategic_verdict": _first_regex(overall_block, ("strategic_verdict", "verdict"), ""),
            "strategic_rationale": _first_regex(
                overall_block, ("strategic_rationale", "rationale"), ""
            ),
            "key_tradeoffs": regex_list(overall_block, "key_tradeoffs"),
            "profit_optimization_notes": _first_regex(
                overall_block, ("profit_optimization_notes", "profit_notes"), ""
            ),
        }

    raw_mapping = {
        "delta_analysis": {
            "metrics_comparison": comparison,
            "net_assessment": net_assessment,
        },
        "segment_specific_advice": advice,
        "overall_strategy": overall,
        "revised_scenario": regex_str(clean, "revised_scenario", "None"),
        "advisor_message": regex_str(clean, "advisor_message", ""),
    }
    plan = _plan_from_mapping(raw_mapping)
    if plan is None:
        return None
    if (
        plan["delta_analysis"]["net_assessment"] == NOT_AVAILABLE
        and plan["overall_strategy"]["strategic_rationale"] == NOT_AVAILABLE
    ):
        return None
    return plan


def pretty_json(payload) -> str:
    return json.dumps(payload, indent=2, ensure_ascii=False, default=str)
