// Contracts mirrored from apps/api/foresight/focus_schemas.py.

export interface MetaResponse {
  time_taken_sec: number;
  input_tokens: number;
  output_tokens: number;
}

export interface CompanyProfile {
  company_name: string;
  product_description: string;
  list_of_products: string[];
  target_audience: string;
  pricing_model: string;
  key_competitors: string[];
  market_position: string;
  unique_value_proposition: string;
  core_pain_points_solved: string[];
}

export interface DemographicMap {
  age_distribution: string;
  income_distribution: string;
  geographic_trends: string;
  behavioral_segments: string[];
  price_sensitivity: string;
}

export interface PersonaArchetype {
  archetype_name: string;
  weight_percentage: number;
  min_age: number;
  max_age: number;
  min_income: number;
  max_income: number;
  category_familiarity: string;
  price_sensitivity: string;
  customer_status: string;
  core_pain_points: string[];
}

export interface Persona {
  persona_id: string;
  name: string;
  age: number;
  income: number;
  location: string;
  archetype_name: string;
  category_familiarity: string;
  price_sensitivity: string;
  customer_status: string;
  core_pain_points: string[];
}

export type Sentiment = "positive" | "negative" | "neutral" | "mixed";
export type BehavioralPrediction =
  | "increase_engagement"
  | "decrease_engagement"
  | "abandon"
  | "maintain"
  | "adopt";

export interface ReactionData {
  persona_name: string;
  sentiment: Sentiment;
  sentiment_score: number;
  behavioral_prediction: BehavioralPrediction;
  reasoning: string;
  key_concern: string;
  willingness_to_pay: number | null;
  likelihood_to_recommend: number;
}

export interface SimulatedReaction {
  persona: Persona;
  reaction: ReactionData;
}

export type SegmentStatus =
  | "critical_risk"
  | "at_risk"
  | "neutral"
  | "positive"
  | "strong_positive";

export interface SegmentClassification {
  segment_name: string;
  status: SegmentStatus;
  headline: string;
}

export interface DiagnosticReport {
  situation_assessment: string;
  headline_findings: string[];
  segment_classifications: SegmentClassification[];
}

export interface BaselineContext {
  current_estimated_churn: string;
  current_estimated_nps: string;
  current_revenue_context: string;
  recent_market_moves: string;
  key_baseline_sources: string[];
}

export type Severity = "low" | "medium" | "high" | "critical";

export interface MetricDelta {
  metric: string;
  current_baseline: string;
  simulated_outcome: string;
  delta: string;
  severity: Severity;
}

export interface DeltaAnalysis {
  metrics_comparison: MetricDelta[];
  net_assessment: string;
}

export interface SegmentAdvice {
  segment_name: string;
  current_status_insight: string;
  simulated_impact: string;
  recommended_approach: string;
  profit_consideration: string;
}

export type StrategicVerdict = "Proceed" | "Pivot" | "Abandon";

export interface OverallStrategy {
  strategic_verdict: StrategicVerdict;
  strategic_rationale: string;
  key_tradeoffs: string[];
  profit_optimization_notes: string;
}

export interface StrategicPlan {
  delta_analysis: DeltaAnalysis;
  segment_specific_advice: SegmentAdvice[];
  overall_strategy: OverallStrategy;
  revised_scenario: string;
  advisor_message: string;
}

export interface GlobalMetrics {
  net_promoter_score: number;
  polarization_index_std_dev: number;
  is_highly_polarized_bimodal: boolean;
  churn_risk_rate: number;
  acquisition_potential: number;
  win_back_rate: number;
  revenue_weighted_sentiment: number;
  loyalty_paradox_rate: number;
  income_sentiment_correlation: number;
  sentiment_distribution: Record<string, number>;
  behavioral_distribution: Record<string, number>;
}

export interface SegmentMetrics {
  size_percentage: number;
  avg_sentiment: number;
  churn_rate: number;
  median_willingness_to_pay: number | string;
  pre_calculated_status: string;
}

export interface MarketMetrics {
  global_metrics: GlobalMetrics;
  segment_metrics: Record<string, SegmentMetrics>;
}

// ---------------------------------------------------------------------------
// Requests / responses
// ---------------------------------------------------------------------------

export interface CompanyIntelResponse {
  company_profile: CompanyProfile;
  demographic_map: DemographicMap;
  meta: MetaResponse;
}

export interface GeneratePersonasResponse {
  archetypes: { archetypes: PersonaArchetype[] };
  personas: Persona[];
  meta: MetaResponse;
}

export interface SimulateResponse {
  reactions: SimulatedReaction[];
  meta: MetaResponse;
  failed_personas?: number;
  warnings?: string[];
}

export interface AnalyzeResponse {
  metrics: MarketMetrics;
  // The backend normally returns strings; "Insufficient Data" can carry a list.
  voices: Record<string, string | string[]>;
  diagnostic_report: DiagnosticReport;
  meta: MetaResponse;
}

export interface BaselineResponse {
  baseline: BaselineContext;
  meta: MetaResponse;
}

export interface AdvisorResponse {
  strategic_plan: StrategicPlan;
  meta: MetaResponse;
}

// ---------------------------------------------------------------------------
// Saved runs
// ---------------------------------------------------------------------------

export interface Actuals {
  observed_churn?: number | null;
  observed_nps?: number | null;
  notes?: string;
  recorded_at?: string | null;
}

export interface ActualsInput {
  observed_churn: number | null;
  observed_nps: number | null;
  notes: string;
}

export interface RunSummary {
  id: string;
  created: string;
  updated: string;
  company_name: string;
  scenario: string;
  persona_count: number;
  verdict: StrategicVerdict | null;
  revised_scenario: string | null;
  parent_id: string | null;
  parent_label: string | null;
  has_actuals: boolean;
  actuals: Actuals | null;
  global_metrics: Partial<GlobalMetrics>;
}

export interface RunPayload {
  company_name: string;
  scenario: string;
  persona_count: number;
  company_profile: CompanyProfile;
  demographic_map: DemographicMap;
  archetypes: PersonaArchetype[];
  personas: Persona[];
  reactions: SimulatedReaction[];
  metrics: MarketMetrics | Record<string, never>;
  voices: Record<string, string | string[]>;
  diagnostic_report: DiagnosticReport | null;
  baseline: BaselineContext | null;
  strategic_plan: StrategicPlan | null;
  parent_id?: string | null;
  parent_label?: string | null;
  actuals?: Actuals | null;
  tags?: string[];
}

export interface RunDetail extends Omit<RunPayload, "actuals" | "parent_id" | "parent_label" | "tags"> {
  id: string;
  created: string;
  updated: string;
  actuals?: Actuals | null;
  parent_id?: string | null;
  parent_label?: string | null;
  tags?: string[];
}
