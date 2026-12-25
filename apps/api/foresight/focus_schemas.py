"""Pydantic contracts for the Oracus-compatible focus-group pipeline and run history."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

ALLOWED_SENTIMENTS = ("positive", "negative", "neutral", "mixed")
ALLOWED_BEHAVIORS = (
    "increase_engagement",
    "decrease_engagement",
    "abandon",
    "maintain",
    "adopt",
)
ALLOWED_SEGMENT_STATUSES = (
    "critical_risk",
    "at_risk",
    "neutral",
    "positive",
    "strong_positive",
)
ALLOWED_SEVERITIES = ("low", "medium", "high", "critical")
ALLOWED_VERDICTS = ("Proceed", "Pivot", "Abandon")

Name120 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Name160 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Scenario = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


def normalize_sentiment(value: object) -> str:
    s = str(value or "").strip().lower()
    if s in ALLOWED_SENTIMENTS:
        return s
    if any(t in s for t in ("mixed", "ambivalent", "conflict", "uncertain", "divided")):
        return "mixed"
    if any(
        t in s
        for t in (
            "negative",
            "oppos",
            "against",
            "angry",
            "frustrat",
            "unhappy",
            "dissatisf",
            "reject",
            "disapprov",
            "not positive",
            "no support",
            "hostile",
            "skeptic",
        )
    ):
        return "negative"
    if any(
        t in s
        for t in (
            "positive",
            "support",
            "favor",
            "enthus",
            "love",
            "happy",
            "excited",
            "satisf",
            "delight",
            "approv",
        )
    ):
        return "positive"
    if any(t in s for t in ("neutral", "indiffer", "no strong", "neither", "apathetic")):
        return "neutral"
    return "neutral"


def normalize_behavior(value: object) -> str:
    s = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    if s in ALLOWED_BEHAVIORS:
        return s
    compact = s.replace("_", "")
    if "not_adopt" in compact or "no_adopt" in compact or "wont_adopt" in compact:
        return "maintain"
    if any(t in compact for t in ("abandon", "churn", "leave", "cancel", "quit", "stop", "exit")):
        return "abandon"
    if any(
        t in compact
        for t in ("decrease", "reduce", "downgrade", "less", "shrink", "pullback", "cut")
    ):
        return "decrease_engagement"
    if any(t in compact for t in ("increase", "grow", "upgrade", "expand", "more", "boost")):
        return "increase_engagement"
    if any(
        t in compact
        for t in (
            "adopt",
            "newcustomer",
            "join",
            "switch",
            "convert",
            "buy",
            "purchase",
            "signup",
            "try",
        )
    ):
        return "adopt"
    if any(
        t in compact
        for t in ("maintain", "stay", "same", "nochange", "keep", "retain", "unchanged")
    ):
        return "maintain"
    return "maintain"


def normalize_customer_status(value: object, default: str = "Casual Buyer") -> str:
    s = str(value or "").strip().lower().replace("_", " ").replace("-", " ")
    s = " ".join(s.split())
    if not s:
        return default
    exact = {
        "loyal customer": "Loyal Customer",
        "casual buyer": "Casual Buyer",
        "first time buyer": "First-Time Buyer",
        "first-time buyer": "First-Time Buyer",
        "lapsed/churned": "Lapsed/Churned",
        "lapsed / churned": "Lapsed/Churned",
        "prospect": "Prospect",
    }
    if s in exact:
        return exact[s]
    if "lapsed" in s or "churn" in s or "former" in s or "inactive" in s or "ex " in s:
        return "Lapsed/Churned"
    if "first" in s or "new" in s or "trial" in s:
        return "First-Time Buyer"
    if "prospect" in s or "potential" in s or "non customer" in s or "noncustomer" in s:
        return "Prospect"
    if "loyal" in s or "power" in s or "advocate" in s or "core" in s:
        return "Loyal Customer"
    if "casual" in s or "occasional" in s or "regular" in s or "frequent" in s or "light" in s:
        return "Casual Buyer"
    return default


def normalize_segment_status(value: object) -> str:
    s = str(value or "").strip().lower().replace(" ", "_").replace("-", "_")
    if s in ALLOWED_SEGMENT_STATUSES:
        return s
    if "strong_positive" in s or "very_positive" in s or "highly_positive" in s:
        return "strong_positive"
    if any(t in s for t in ("critical", "severe", "high_risk", "worst", "very_negative")):
        return "critical_risk"
    if any(t in s for t in ("at_risk", "moderate_risk", "negative", "risk", "concern", "poor")):
        return "at_risk"
    if any(t in s for t in ("positive", "good", "favorable", "supportive", "excellent", "strong")):
        return "positive"
    return "neutral"


def normalize_severity(value: object) -> str:
    s = str(value or "").strip().lower()
    if s in ALLOWED_SEVERITIES:
        return s
    if any(t in s for t in ("critical", "severe", "extreme", "fatal")):
        return "critical"
    if any(t in s for t in ("high", "major", "significant")):
        return "high"
    if any(t in s for t in ("low", "minor", "small", "negligible")):
        return "low"
    return "medium"


def normalize_verdict(value: object) -> str:
    s = str(value or "").strip().lower()
    if s in ("proceed", "pivot", "abandon"):
        return s.title()
    if any(t in s for t in ("abandon", "reject", "stop", "do not", "don't", "scrap", "cancel")):
        return "Abandon"
    if any(t in s for t in ("pivot", "adjust", "modify", "iterate", "revise", "redesign")):
        return "Pivot"
    if any(t in s for t in ("proceed", "launch", "go ahead", "approve")):
        return "Proceed"
    return "Pivot"


# ---------------------------------------------------------------------------
# Core response contracts (mirror Oracus backend schemas)
# ---------------------------------------------------------------------------


class CompanyProfile(BaseModel):
    company_name: str
    product_description: str
    list_of_products: list[str]
    target_audience: str
    pricing_model: str
    key_competitors: list[str]
    market_position: str
    unique_value_proposition: str
    core_pain_points_solved: list[str]


class DemographicMap(BaseModel):
    age_distribution: str
    income_distribution: str
    geographic_trends: str
    behavioral_segments: list[str]
    price_sensitivity: str


class PersonaArchetype(BaseModel):
    archetype_name: str
    weight_percentage: int = Field(..., description="Must sum to 100 across all archetypes")
    min_age: int
    max_age: int
    min_income: int
    max_income: int
    category_familiarity: str
    price_sensitivity: str
    customer_status: str
    core_pain_points: list[str]


class PersonaArchetypeList(BaseModel):
    archetypes: list[PersonaArchetype]


class Persona(BaseModel):
    persona_id: str
    name: str
    age: int
    income: int
    location: str
    archetype_name: str
    category_familiarity: str
    price_sensitivity: str
    customer_status: str
    core_pain_points: list[str]


class PersonaReaction(BaseModel):
    persona_name: str
    sentiment: Literal["positive", "negative", "neutral", "mixed"]
    sentiment_score: float
    behavioral_prediction: Literal[
        "increase_engagement", "decrease_engagement", "abandon", "maintain", "adopt"
    ]
    reasoning: str
    key_concern: str
    willingness_to_pay: float | None = Field(None, description="Maximum price in USD.")
    likelihood_to_recommend: int

    @field_validator("sentiment", mode="before")
    @classmethod
    def _sentiment(cls, value):
        return normalize_sentiment(value)

    @field_validator("behavioral_prediction", mode="before")
    @classmethod
    def _behavior(cls, value):
        return normalize_behavior(value)


class SimulatedReaction(BaseModel):
    persona: Persona
    reaction: PersonaReaction


class SegmentClassification(BaseModel):
    segment_name: str
    status: Literal["critical_risk", "at_risk", "neutral", "positive", "strong_positive"]
    headline: str


class DiagnosticReport(BaseModel):
    situation_assessment: str
    headline_findings: list[str]
    segment_classifications: list[SegmentClassification]


class BaselineContext(BaseModel):
    current_estimated_churn: str
    current_estimated_nps: str
    current_revenue_context: str
    recent_market_moves: str
    key_baseline_sources: list[str]


class MetricDelta(BaseModel):
    metric: str
    current_baseline: str
    simulated_outcome: str
    delta: str
    severity: Literal["low", "medium", "high", "critical"]


class DeltaAnalysis(BaseModel):
    metrics_comparison: list[MetricDelta]
    net_assessment: str


class SegmentAdvice(BaseModel):
    segment_name: str
    current_status_insight: str
    simulated_impact: str
    recommended_approach: str
    profit_consideration: str


class OverallStrategy(BaseModel):
    strategic_verdict: Literal["Proceed", "Pivot", "Abandon"]
    strategic_rationale: str
    key_tradeoffs: list[str]
    profit_optimization_notes: str


class StrategicPlan(BaseModel):
    delta_analysis: DeltaAnalysis
    segment_specific_advice: list[SegmentAdvice]
    overall_strategy: OverallStrategy
    revised_scenario: str
    advisor_message: str


# ---------------------------------------------------------------------------
# API request / response contracts
# ---------------------------------------------------------------------------


class MetaResponse(BaseModel):
    time_taken_sec: float
    input_tokens: int
    output_tokens: int


class CompanyIntelRequest(BaseModel):
    company_name: Name120


class CompanyIntelResponse(BaseModel):
    company_profile: CompanyProfile
    demographic_map: DemographicMap
    meta: MetaResponse


class GeneratePersonasRequest(BaseModel):
    scenario: Scenario
    company_profile: CompanyProfile
    demographic_map: DemographicMap
    persona_count: int = Field(default=50, ge=1, le=100)
    custom_archetypes: list[PersonaArchetype] | None = None


class GeneratePersonasResponse(BaseModel):
    archetypes: PersonaArchetypeList
    personas: list[Persona]
    meta: MetaResponse


class SimulateRequest(BaseModel):
    personas: list[Persona] = Field(min_length=1, max_length=100)
    company_profile: CompanyProfile
    scenario: Scenario


class SimulateResponse(BaseModel):
    reactions: list[SimulatedReaction]
    meta: MetaResponse
    failed_personas: int = 0
    warnings: list[str] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    reactions: list[SimulatedReaction] = Field(min_length=1, max_length=100)
    scenario: Scenario


class AnalyzeResponse(BaseModel):
    metrics: dict[str, Any]
    voices: dict[str, str]
    diagnostic_report: DiagnosticReport
    meta: MetaResponse


class BaselineRequest(BaseModel):
    company_name: Name120


class BaselineResponse(BaseModel):
    baseline: BaselineContext
    meta: MetaResponse


class AdvisorRequest(BaseModel):
    scenario: Scenario
    baseline: BaselineContext
    diagnostic_report: DiagnosticReport


class AdvisorResponse(BaseModel):
    strategic_plan: StrategicPlan
    meta: MetaResponse


# ---------------------------------------------------------------------------
# Saved simulation history
# ---------------------------------------------------------------------------


class Actuals(BaseModel):
    """Observed outcomes recorded after launch to validate the simulation."""

    model_config = ConfigDict(extra="forbid")

    observed_churn: float | None = Field(default=None, ge=0, le=100)
    observed_nps: float | None = Field(default=None, ge=-100, le=100)
    notes: str = Field(default="", max_length=1000)
    recorded_at: str | None = None


class RunPayload(BaseModel):
    company_name: Name160
    scenario: Scenario
    persona_count: int = Field(ge=1, le=100)
    company_profile: CompanyProfile
    demographic_map: DemographicMap
    archetypes: list[PersonaArchetype] = Field(default_factory=list, max_length=12)
    personas: list[Persona] = Field(default_factory=list, max_length=100)
    reactions: list[SimulatedReaction] = Field(default_factory=list, max_length=100)
    metrics: dict[str, Any] = Field(default_factory=dict)
    voices: dict[str, str] = Field(default_factory=dict)
    diagnostic_report: DiagnosticReport | None = None
    baseline: BaselineContext | None = None
    strategic_plan: StrategicPlan | None = None
    parent_id: str | None = Field(default=None, max_length=40)
    parent_label: str | None = Field(default=None, max_length=400)
    actuals: Actuals | None = None
    tags: list[str] = Field(default_factory=list, max_length=12)
