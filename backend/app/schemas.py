"""Pydantic schemas for Market Mirror agents, tools, DB, and API contracts."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal
from pydantic import BaseModel, Field


SimulationMode = Literal["customer", "investor", "dual"]
PanelType = Literal["customer", "investor"]
SentimentLabel = Literal["positive", "neutral", "negative"]
ActionIntent = Literal["adopt_or_buy", "hold_or_indifferent", "churn_or_sell"]
VerdictType = Literal["Proceed", "Pivot", "Abandon", "Best Trade-Off"]
OptimizeFor = Literal["balanced", "retention", "margin"]


class Citation(BaseModel):
    """Source citation for Researcher or Investor claims."""

    title: str
    url: str = ""
    snippet: str = ""
    source_type: Literal["yfinance", "web_search", "pasted_context"] = "web_search"


class CompanyProfile(BaseModel):
    """Auto-researched profile of the target company."""

    company_name: str
    ticker: str | None = None
    is_public: bool = False
    sector: str = ""
    business_model: str = ""
    core_products: list[str] = Field(default_factory=list)
    pricing_summary: str = ""
    target_segments: list[str] = Field(default_factory=list)
    competitors: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    product_pricing_sources: list[Citation] = Field(default_factory=list)


class PeerMultiple(BaseModel):
    """Comparable public peer valuation snapshot."""

    ticker: str
    name: str = ""
    market_cap: float | None = None
    pe_ratio: float | None = None
    price_to_sales: float | None = None
    revenue_growth: float | None = None


class FinancialBaseline(BaseModel):
    """Market & financial baseline grounded via yfinance (handles short history)."""

    ticker: str | None = None
    as_of_date: str | None = None
    currency: str = "USD"
    current_price: float | None = None
    exchange: str | None = None
    quote_date: str | None = None
    prior_close_change: float | None = None
    prior_close_change_pct: float | None = None
    market_cap: float | None = None
    pe_ratio: float | None = None
    forward_pe: float | None = None
    price_to_sales: float | None = None
    gross_margin: float | None = None
    operating_margin: float | None = None
    revenue_growth: float | None = None
    return_7d_pct: float | None = None
    return_30d_pct: float | None = None
    return_90d_pct: float | None = None
    return_1y_pct: float | None = None
    history_days: int = 0
    is_short_history: bool = False
    short_history_note: str | None = None
    peers: list[PeerMultiple] = Field(default_factory=list)
    estimated_customer_churn_pct: float | None = None
    data_citations: list[Citation] = Field(default_factory=list)


class PersonaArchetype(BaseModel):
    """Unbiased population segment generated without seeing the scenario."""

    archetype_name: str
    panel_type: PanelType
    share_pct: float = Field(ge=0.0, le=100.0)
    description: str
    price_sensitivity: Literal["low", "medium", "high"] = "medium"
    risk_tolerance: Literal["conservative", "moderate", "aggressive"] = "moderate"


class PersonaArchetypeList(BaseModel):
    """Container for LLM structured output of archetypes."""

    archetypes: list[PersonaArchetype]


class Persona(BaseModel):
    """Individual synthetic customer or investor."""

    id: str
    panel_type: PanelType
    archetype_name: str
    name: str
    role_or_segment: str
    age_or_aum: str
    income_or_horizon: str
    price_sensitivity: Literal["low", "medium", "high"] = "medium"
    risk_tolerance: Literal["conservative", "moderate", "aggressive"] = "moderate"
    revenue_weight: float = Field(default=1.0, gt=0.0)


class PersonaReaction(BaseModel):
    """Single persona reaction to a proposed strategy."""

    persona_id: str
    panel_type: PanelType
    sentiment_score: float = Field(ge=-1.0, le=1.0)
    sentiment_label: SentimentLabel
    action_intent: ActionIntent
    willingness_to_pay_delta_pct: float = Field(default=0.0, ge=-100.0, le=200.0)
    cited_metrics: list[str] = Field(default_factory=list)
    reasoning: str


class PersonaReactionBatch(BaseModel):
    """Batch response from a panel simulation LLM call."""

    reactions: list[PersonaReaction]


class SkepticCritique(BaseModel):
    """Audit result from the Skeptic agent."""

    panel_type: PanelType | None = None
    audit_mode: Literal["rules_only", "rules_plus_llm"] = "rules_only"
    passed: bool
    re_audit_passed: bool | None = None
    polarization_ratio: float = 0.0
    duplicate_ratio: float = 0.0
    missing_citation_count: int = 0
    contradiction_flags: list[str] = Field(default_factory=list)
    summary: str
    rejected_persona_ids: list[str] = Field(default_factory=list)


class ThemeCluster(BaseModel):
    """K-Means theme cluster extracted deterministically from embeddings."""

    cluster_id: int
    panel_type: PanelType
    label: str
    share_pct: float
    avg_sentiment: float
    representative_quote: str
    keywords: list[str] = Field(default_factory=list)


class PanelMetrics(BaseModel):
    """Deterministic heuristic indicators for one panel (Customer or Investor)."""

    panel_type: PanelType
    sample_size: int
    nps_style_score: float
    churn_or_sell_risk_pct: float
    adopt_or_buy_pct: float
    indifferent_pct: float
    avg_sentiment: float
    weighted_sentiment: float
    polarization_index: float
    avg_wtp_delta_pct: float
    methodology_note: str = (
        "Heuristic metrics derived from synthetic persona sentiment thresholds (>=0.35 / <=-0.35) "
        "and archetype weights; not survey-calibrated NPS."
    )
    segment_breakdown: dict[str, dict[str, float]] = Field(default_factory=dict)


class AlignmentScore(BaseModel):
    """Main Street vs. Wall Street reconciliation metrics.

    Note: score_spread_std / ci_95_* reflect single-run bootstrap resampling spread
    over personas, NOT run-to-run LLM sampling variance.
    """

    customer_score: float | None = None
    investor_score: float | None = None
    combined_alignment_score: float
    score_spread_std: float = 0.0
    ci_95_low: float = 0.0
    ci_95_high: float = 0.0
    quadrant: Literal[
        "Win-Win",
        "Wall Street Friendly / Customer Risky",
        "Customer Friendly / Margin Risky",
        "Lose-Lose",
        "Customer Favorable",
        "Customer At Risk",
        "Investor Favorable",
        "Investor Skeptical",
    ]
    verdict: VerdictType
    summary: str


class ConfirmationResult(BaseModel):
    """Two-run confirmation pass comparing Round 0 and Winner with shuffled batch order."""

    run_count: int = 2
    round0_mean: float
    winner_mean: float
    confirmed_delta: float
    repeat_delta: float | None = None
    confirmed: bool


class RecordedObjection(BaseModel):
    persona_id: str
    panel_type: PanelType
    archetype_name: str
    quote: str


class RevisionEvidence(BaseModel):
    source_variant_id: str
    objection: RecordedObjection | None = None


class StrategyVariant(BaseModel):
    """A proposed or evaluated strategy variant across rounds."""

    id: str
    round_num: int
    label: str
    strategy_text: str
    rationale: str = ""
    constraint_status: Literal["satisfied", "violated", "unverified"] = "unverified"
    constraint_note: str = ""
    covered_persona_ids: list[str] = Field(default_factory=list)
    coverage_pct: float = 100.0
    audit_unresolved: bool = False
    customer_metrics: PanelMetrics | None = None
    investor_metrics: PanelMetrics | None = None
    alignment: AlignmentScore | None = None
    themes: list[ThemeCluster] = Field(default_factory=list)
    revision_evidence: RevisionEvidence | None = None
    is_winner: bool = False


class ProposedStrategyVariant(BaseModel):
    """Typed proposed variant for Gemini Developer API & Groq compatibility (no additionalProperties)."""

    label: str
    strategy_text: str
    rationale: str = ""
    objection_id: str = ""


class StrategyProposals(BaseModel):
    """Structured output from Strategist agent."""

    variants: list[ProposedStrategyVariant]


class AgentStepRecord(BaseModel):
    """Audit log entry for every agent invocation and tool call."""

    id: str
    run_id: str
    round_num: int = 0
    agent_name: str
    tool_name: str | None = None
    input_summary: str = ""
    output_summary: str = ""
    latency_ms: float = 0.0
    tokens_used: int = 0
    model_used: str = ""
    trace_id: str = ""
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class DecisionResearchRequest(BaseModel):
    company_name: str = Field(min_length=1, max_length=120)
    ticker: str | None = Field(default=None, max_length=24)
    scenario_text: str = Field(min_length=5, max_length=2000)


class ResearchNewsItem(BaseModel):
    title: str
    publisher: str
    published_at: datetime
    description: str = ""
    url: str


class DecisionResearchPreview(BaseModel):
    fetched_at: str
    company_overview: Citation | None = None
    product_sources: list[Citation]
    sales_sources: list[Citation]
    recent_news: list[ResearchNewsItem] = Field(default_factory=list)
    competitors: list[str] = Field(default_factory=list)
    competitor_source: str | None = None
    financial_baseline: FinancialBaseline | None = None
    notes: list[str]


class CreateRunRequest(DecisionResearchRequest):
    """API payload to create a new Market Mirror strategy-review run."""

    mode: SimulationMode = "dual"
    pasted_context: str = Field(default="", max_length=12000)
    population_size: int = Field(default=16, ge=12, le=100)
    max_rounds: int = Field(default=2, ge=1, le=3)
    use_skeptic: bool = True
    blind_personas: bool = True
    as_of_date: str | None = None
    user_constraint: str | None = Field(default=None, max_length=500)
    optimize_for: OptimizeFor = "balanced"


class CreateRunResponse(BaseModel):
    """Response returned when creating a run."""

    run_id: str
    status: str
    stream_url: str


class RunSummary(BaseModel):
    """Lightweight run summary for My Analyses history list."""

    id: str
    created_at: str
    company_name: str
    ticker: str | None = None
    mode: SimulationMode
    scenario_text: str
    status: str
    winning_alignment_score: float | None = None
    verdict: str | None = None
