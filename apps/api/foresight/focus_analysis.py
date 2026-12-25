"""Diagnostic reconciliation and profit-optimized strategic plan generation."""

import json
import re
from difflib import SequenceMatcher

from pydantic import ValidationError

from . import focus_prompts as prompts
from .focus_llm import NotFoundSignal, chat_text, research_block, research_items, run_stage
from .focus_parse import (
    NOT_AVAILABLE,
    robust_baseline_parse,
    robust_diagnostic_parse,
    robust_strategic_plan_parse,
)
from .focus_schemas import (
    BaselineContext,
    DiagnosticReport,
    SegmentAdvice,
    SegmentClassification,
    StrategicPlan,
    normalize_verdict,
)

STATUS_LABELS = {
    "critical_risk": "Critical Risk",
    "at_risk": "At Risk",
    "neutral": "Neutral",
    "positive": "Positive",
    "strong_positive": "Strong Positive",
}

_STATUS_HEADLINES = {
    "critical_risk": (
        "Severe backlash risk: this segment reacts strongly against the proposal and is likely "
        "to reduce or abandon spend."
    ),
    "at_risk": (
        "Meaningful resistance: a notable share of this segment may pull back if the change "
        "proceeds as proposed."
    ),
    "neutral": (
        "Mixed to muted reaction: this segment shows no clear consensus and is unlikely to "
        "change behavior on its own."
    ),
    "positive": (
        "Net positive: this segment leans toward supporting or adopting the proposed change."
    ),
    "strong_positive": (
        "Strong support: this segment broadly welcomes the change and is likely to deepen "
        "engagement."
    ),
}

_PLACEHOLDER_TEXT = {
    "",
    "string",
    "text",
    "n/a",
    "na",
    "none",
    "null",
    "unknown",
    "information not available",
    "information not available.",
    "not available",
    "assessment not available.",
    "no assessment available.",
    "headline",
    "segment_name",
    "metric",
}

_DEFAULT_PIVOT = (
    "Pilot the proposal with a narrower scope, a lower entry price, and clearer value proof "
    "for the most receptive customer segments."
)


def _is_placeholder(value) -> bool:
    text = str(value or "").strip().casefold()
    return text in _PLACEHOLDER_TEXT


def _clean_or_empty(value) -> str:
    if _is_placeholder(value):
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def _match_name(name: str, candidates: list[str], used: set[str]) -> str | None:
    target = " ".join(str(name or "").split()).casefold()
    if not target:
        return None
    for candidate in candidates:
        if candidate not in used and candidate.casefold() == target:
            return candidate
    best = None
    best_score = 0.0
    for candidate in candidates:
        if candidate in used:
            continue
        score = SequenceMatcher(None, target, candidate.casefold()).ratio()
        if score > best_score:
            best = candidate
            best_score = score
    if best is not None and best_score >= 0.62:
        return best
    return None


def _fallback_segment_headline(data: dict) -> str:
    status = data.get("pre_calculated_status") or "neutral"
    try:
        churn = float(data.get("churn_rate") or 0.0) * 100
    except (TypeError, ValueError):
        churn = 0.0
    try:
        sentiment = float(data.get("avg_sentiment") or 0.0)
    except (TypeError, ValueError):
        sentiment = 0.0
    if status == "critical_risk":
        return (
            f"Severe backlash risk: {churn:.0f}% of this segment is likely to pull back, with "
            f"average sentiment at {sentiment:+.2f}."
        )
    if status == "at_risk":
        return (
            f"Meaningful resistance: {churn:.0f}% of this segment is at churn risk and average "
            f"sentiment sits at {sentiment:+.2f}."
        )
    if status == "strong_positive":
        return (
            f"Strong support: churn risk is contained at {churn:.0f}% while average sentiment "
            f"reaches {sentiment:+.2f}."
        )
    if status == "positive":
        return (
            f"Net positive: only {churn:.0f}% of this segment is at churn risk and average "
            f"sentiment is {sentiment:+.2f}."
        )
    return (
        f"Mixed signals: churn risk is {churn:.0f}% with average sentiment at {sentiment:+.2f}, "
        "leaving no clear consensus."
    )


def _synthetic_findings(metrics: dict, segments: list[SegmentClassification]) -> list[str]:
    gm = metrics.get("global_metrics") or {}
    if not gm:
        return ["No reliable simulation metrics were available for this scenario."]
    distribution = gm.get("sentiment_distribution") or {}
    positive = float(distribution.get("positive", 0) or 0) * 100
    negative = float(distribution.get("negative", 0) or 0) * 100
    nps = float(gm.get("net_promoter_score", 0) or 0)
    churn = float(gm.get("churn_risk_rate", 0) or 0) * 100
    acquisition = float(gm.get("acquisition_potential", 0) or 0) * 100
    win_back = float(gm.get("win_back_rate", 0) or 0) * 100
    polarization = float(gm.get("polarization_index_std_dev", 0) or 0)
    loyalty = float(gm.get("loyalty_paradox_rate", 0) or 0) * 100
    revenue_sentiment = float(gm.get("revenue_weighted_sentiment", 0) or 0)
    correlation = float(gm.get("income_sentiment_correlation", 0) or 0)
    findings = [
        (
            f"Simulated Net Promoter Score is {nps:+.1f}, with {positive:.0f}% positive and "
            f"{negative:.0f}% negative sentiment across {len(segments)} customer segments."
        ),
        (
            f"Churn risk covers {churn:.0f}% of existing customers, while acquisition potential is "
            f"{acquisition:.0f}% and win-back potential is {win_back:.0f}%."
        ),
        (
            f"Sentiment is highly polarized (standard deviation {polarization:.2f}), splitting "
            "the market into opposing camps rather than a consensus."
            if gm.get("is_highly_polarized_bimodal")
            else f"Sentiment is relatively unified (standard deviation {polarization:.2f}) "
            "rather than polarized."
        ),
        (
            f"{loyalty:.0f}% of loyal customers reacted negatively, signaling a loyalty paradox "
            "that puts core revenue at risk."
            if loyalty >= 0.05
            else "Loyal customers did not show meaningful negative backlash in this simulation."
        ),
        (
            f"Revenue-weighted sentiment is {revenue_sentiment:+.2f} and the income-sentiment "
            f"correlation is {correlation:+.2f}."
        ),
    ]
    risky = [s.segment_name for s in segments if s.status in ("critical_risk", "at_risk")]
    friendly = [s.segment_name for s in segments if s.status in ("positive", "strong_positive")]
    if risky or friendly:
        parts = []
        if risky:
            parts.append("most at risk: " + ", ".join(risky[:3]))
        if friendly:
            parts.append("most receptive: " + ", ".join(friendly[:3]))
        findings.append("Segment risk map — " + "; ".join(parts) + ".")
    return findings


def _synthesis_assessment(metrics: dict) -> str:
    gm = metrics.get("global_metrics") or {}
    if not gm:
        return "No reliable simulation metrics were available to assess the market reaction."
    distribution = gm.get("sentiment_distribution") or {}
    positive = float(distribution.get("positive", 0) or 0) * 100
    negative = float(distribution.get("negative", 0) or 0) * 100
    nps = float(gm.get("net_promoter_score", 0) or 0)
    churn = float(gm.get("churn_risk_rate", 0) or 0) * 100
    polarization = float(gm.get("polarization_index_std_dev", 0) or 0)
    if nps < -20 or churn > 50:
        tone = "strongly negative"
    elif nps < 10 or churn > 30:
        tone = "cautious"
    else:
        tone = "constructive"
    return (
        f"The simulated market reaction is {tone}: {positive:.0f}% of participants reacted "
        f"positively versus {negative:.0f}% negatively, producing a Net Promoter Score of "
        f"{nps:+.1f}. Churn risk among existing customers is {churn:.0f}%, with a polarization "
        f"index of {polarization:.2f}."
    )


def finalize_diagnostic(report: DiagnosticReport, metrics: dict) -> DiagnosticReport:
    """Reconcile LLM diagnostic output with deterministic segment risk statuses."""
    segment_metrics = metrics.get("segment_metrics") or {}
    canonical = list(segment_metrics.keys())
    matched: dict[str, SegmentClassification] = {}
    if canonical:
        used: set[str] = set()
        for segment in report.segment_classifications:
            matched_name = _match_name(segment.segment_name, canonical, used)
            if matched_name and matched_name not in matched:
                used.add(matched_name)
                matched[matched_name] = segment

    final_segments: list[SegmentClassification] = []
    if canonical:
        for name in canonical:
            data = segment_metrics.get(name) or {}
            status = data.get("pre_calculated_status") or "neutral"
            source = matched.get(name)
            headline = _clean_or_empty(source.headline) if source else ""
            if not headline:
                headline = _fallback_segment_headline(data)
            final_segments.append(
                SegmentClassification(segment_name=name, status=status, headline=headline)
            )
    else:
        for segment in report.segment_classifications:
            headline = _clean_or_empty(segment.headline) or _STATUS_HEADLINES.get(
                segment.status, _STATUS_HEADLINES["neutral"]
            )
            final_segments.append(
                SegmentClassification(
                    segment_name=segment.segment_name or "Unnamed segment",
                    status=segment.status,
                    headline=headline,
                )
            )

    assessment = _clean_or_empty(report.situation_assessment)
    if not assessment:
        assessment = _synthesis_assessment(metrics)

    findings = []
    for finding in report.headline_findings:
        cleaned = _clean_or_empty(finding)
        if cleaned and cleaned not in findings:
            findings.append(cleaned)
    synthetic = _synthetic_findings(metrics, final_segments)
    for item in synthetic:
        if len(findings) >= 3:
            break
        if item not in findings:
            findings.append(item)
    findings = findings[:5]
    if not findings:
        findings = synthetic[:3]

    return DiagnosticReport(
        situation_assessment=assessment,
        headline_findings=findings,
        segment_classifications=final_segments,
    )


def generate_diagnostic_report(scenario: str, metrics: dict, voices: dict):
    prompt = prompts.DIAGNOSTIC_REPORT_PROMPT.format(
        scenario=scenario,
        metrics_json=json.dumps(metrics, indent=2, ensure_ascii=False, default=str),
        voices_json=json.dumps(voices, indent=2, ensure_ascii=False, default=str),
    )

    def produce():
        text, usage = chat_text(
            prompt, role="analysis", temperature=0.2, max_tokens=2200, json_mode=True
        )
        parsed = robust_diagnostic_parse(text)
        if not parsed:
            return None, usage
        try:
            report = DiagnosticReport(**parsed)
        except ValidationError:
            return None, usage
        return finalize_diagnostic(report, metrics), usage

    return run_stage("Diagnostic analysis", produce, attempts=3)


# ---------------------------------------------------------------------------
# Baseline intelligence
# ---------------------------------------------------------------------------


def fetch_baseline_context(company_name: str):
    prompt = prompts.BASELINE_INTELLIGENCE_PROMPT.format(
        company_name=company_name,
        guard=prompts.GUARD,
        research_block=research_block(research_items(company_name)),
    )

    def produce():
        text, usage = chat_text(
            prompt, role="analysis", temperature=0.2, max_tokens=900, json_mode=True
        )
        upper = text.strip().upper()
        if upper == "NOT_FOUND" or upper.startswith("NOT_FOUND\n"):
            raise NotFoundSignal()
        parsed = robust_baseline_parse(text)
        if not parsed:
            return None, usage
        try:
            baseline = BaselineContext(**parsed)
        except ValidationError:
            return None, usage
        return baseline, usage

    return run_stage(
        "Baseline research",
        produce,
        attempts=3,
        not_found_message=(
            f"Could not establish a public market baseline for '{company_name}'. Check the "
            "company name and retry."
        ),
    )


# ---------------------------------------------------------------------------
# Strategic advisor
# ---------------------------------------------------------------------------

_APPROACH_BY_STATUS = {
    "critical_risk": (
        "Pause broad rollout for this segment, address its core objection directly, and test a "
        "lower-impact alternative before asking it to accept the change."
    ),
    "at_risk": (
        "Engage this segment with targeted reassurance, clearer value framing, and a gradual "
        "rollout that limits its downside exposure."
    ),
    "neutral": (
        "Keep this segment informed and monitor its response; avoid over-investing until "
        "signals clarify which way it will move."
    ),
    "positive": (
        "Lean into this segment's support with targeted messaging, early access, and proof "
        "points that reinforce its positive reaction."
    ),
    "strong_positive": (
        "Prioritize this segment for launch advocacy, referrals, and expansion offers to "
        "convert enthusiasm into profitable growth."
    ),
}


def _fallback_advice(segment: SegmentClassification, baseline: BaselineContext) -> dict:
    return {
        "segment_name": segment.segment_name,
        "current_status_insight": (
            f"Real-world baseline: {baseline.current_estimated_nps} NPS, "
            f"{baseline.current_estimated_churn} churn, {baseline.current_revenue_context}."
        ),
        "simulated_impact": _clean_or_empty(segment.headline)
        or _STATUS_HEADLINES.get(segment.status, _STATUS_HEADLINES["neutral"]),
        "recommended_approach": _APPROACH_BY_STATUS.get(
            segment.status, _APPROACH_BY_STATUS["neutral"]
        ),
        "profit_consideration": (
            "Protect revenue from this segment by matching price to perceived value and "
            "avoiding margin-diluting discounts before demand is proven."
        ),
    }


def _match_advice(segment_name: str, raw_advice: list[dict], used: set[int]) -> int | None:
    target = " ".join(str(segment_name or "").split()).casefold()
    if not target:
        return None
    for index, item in enumerate(raw_advice):
        if index in used or not isinstance(item, dict):
            continue
        name = " ".join(str(item.get("segment_name") or "").split()).casefold()
        if name == target:
            return index
    best_index = None
    best_score = 0.0
    for index, item in enumerate(raw_advice):
        if index in used or not isinstance(item, dict):
            continue
        name = " ".join(str(item.get("segment_name") or "").split()).casefold()
        if not name:
            continue
        score = SequenceMatcher(None, target, name).ratio()
        if score > best_score:
            best_index = index
            best_score = score
    if best_index is not None and best_score >= 0.62:
        return best_index
    return None


def _postprocess_plan(
    payload: dict, baseline: BaselineContext, diagnostic: DiagnosticReport
) -> dict:
    result = json.loads(json.dumps(payload, ensure_ascii=False, default=str))
    overall = result.get("overall_strategy")
    overall = overall if isinstance(overall, dict) else {}
    verdict = normalize_verdict(overall.get("strategic_verdict"))
    overall["strategic_verdict"] = verdict

    rationale = _clean_or_empty(overall.get("strategic_rationale"))
    message = _clean_or_empty(result.get("advisor_message"))
    if not rationale:
        rationale = message or "The advisor did not return a strategic rationale."
    if not message:
        message = rationale
    overall["strategic_rationale"] = rationale
    result["advisor_message"] = message

    tradeoffs = []
    raw_tradeoffs = overall.get("key_tradeoffs")
    if isinstance(raw_tradeoffs, list):
        for item in raw_tradeoffs:
            cleaned = _clean_or_empty(item)
            if cleaned and cleaned not in tradeoffs:
                tradeoffs.append(cleaned)
    overall["key_tradeoffs"] = tradeoffs

    notes = _clean_or_empty(overall.get("profit_optimization_notes"))
    overall["profit_optimization_notes"] = notes or (
        "Protect margin by focusing spend on receptive, high-value segments and phasing rollout "
        "for segments that show churn risk."
    )
    result["overall_strategy"] = overall

    revised = _clean_or_empty(result.get("revised_scenario"))
    revised = " ".join(revised.split()).strip("\"'").strip()
    if verdict != "Pivot":
        revised = "None"
    elif not revised or revised.casefold() in {"none", "null", "n/a", "na"}:
        revised = _DEFAULT_PIVOT
    result["revised_scenario"] = revised

    delta = result.get("delta_analysis")
    delta = delta if isinstance(delta, dict) else {}
    comparison = delta.get("metrics_comparison")
    delta["metrics_comparison"] = comparison if isinstance(comparison, list) else []
    net = _clean_or_empty(delta.get("net_assessment"))
    if not net:
        net = _clean_or_empty(diagnostic.situation_assessment) or (
            "No aggregate delta assessment was returned; review the diagnostic findings."
        )
    delta["net_assessment"] = net
    result["delta_analysis"] = delta

    segments = diagnostic.segment_classifications
    raw_advice = result.get("segment_specific_advice")
    raw_advice = raw_advice if isinstance(raw_advice, list) else []
    raw_advice = [item for item in raw_advice if isinstance(item, dict)]
    aligned: list[dict] = []
    if segments:
        used: set[int] = set()
        for segment in segments:
            fallback = _fallback_advice(segment, baseline)
            index = _match_advice(segment.segment_name, raw_advice, used)
            if index is None:
                aligned.append(fallback)
                continue
            used.add(index)
            item = dict(raw_advice[index])
            item["segment_name"] = segment.segment_name
            for field in (
                "current_status_insight",
                "simulated_impact",
                "recommended_approach",
                "profit_consideration",
            ):
                cleaned = _clean_or_empty(item.get(field))
                item[field] = cleaned or fallback[field]
            aligned.append(item)
    else:
        for item in raw_advice:
            entry = {}
            for field in (
                "segment_name",
                "current_status_insight",
                "simulated_impact",
                "recommended_approach",
                "profit_consideration",
            ):
                value = _clean_or_empty(item.get(field))
                if field == "segment_name":
                    entry[field] = value or "Unnamed segment"
                else:
                    entry[field] = value or NOT_AVAILABLE
            aligned.append(entry)
    result["segment_specific_advice"] = aligned

    # Validate shaped pieces before final Pydantic validation.
    result["segment_specific_advice"] = [SegmentAdvice(**item).model_dump() for item in aligned]
    return result


def generate_strategic_plan(scenario: str, baseline: BaselineContext, diagnostic: DiagnosticReport):
    prompt = prompts.STRATEGIC_ADVISOR_PROMPT.format(
        scenario=scenario,
        baseline_json=json.dumps(baseline.model_dump(), indent=2, ensure_ascii=False),
        diagnostic_json=json.dumps(
            diagnostic.model_dump(), indent=2, ensure_ascii=False, default=str
        ),
    )

    def produce():
        text, usage = chat_text(
            prompt, role="analysis", temperature=0.4, max_tokens=3800, json_mode=True
        )
        parsed = robust_strategic_plan_parse(text)
        if not parsed:
            return None, usage
        try:
            processed = _postprocess_plan(parsed, baseline, diagnostic)
            plan = StrategicPlan(**processed)
        except (ValidationError, KeyError, TypeError, ValueError):
            return None, usage
        return plan, usage

    return run_stage("Strategic advisor", produce, attempts=3)
