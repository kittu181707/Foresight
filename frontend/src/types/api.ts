export type SimulationMode = "customer" | "investor" | "dual";
export type PanelType = "customer" | "investor";
export type SentimentLabel = "positive" | "neutral" | "negative";
export type ActionIntent = "adopt_or_buy" | "hold_or_indifferent" | "churn_or_sell";
export type ConstraintStatus = "satisfied" | "violated" | "unverified";
export type VerdictType = "Proceed" | "Pivot" | "Abandon" | "Best Trade-Off" | "Inconclusive" | "Trade-off: choose by objective";
export type OptimizeFor = "retention" | "margin" | "balanced";

export interface Citation {
  title: string;
  url: string;
  snippet: string;
  source_type: "yfinance" | "web_search" | "pasted_context";
}

export interface CompanyProfile {
  company_name: string;
  ticker: string | null;
  is_public: boolean;
  sector: string;
  business_model: string;
  core_products: string[];
  pricing_summary: string;
  target_segments: string[];
  competitors: string[];
  citations: Citation[];
}

export interface PeerMultiple {
  ticker: string;
  name: string;
  market_cap: number | null;
  pe_ratio: number | null;
  price_to_sales: number | null;
  revenue_growth: number | null;
}

export interface FinancialBaseline {
  ticker: string | null;
  as_of_date: string | null;
  currency: string;
  current_price: number | null;
  exchange?: string | null;
  quote_date?: string | null;
  prior_close_change?: number | null;
  prior_close_change_pct?: number | null;
  market_cap: number | null;
  pe_ratio: number | null;
  forward_pe: number | null;
  price_to_sales: number | null;
  gross_margin: number | null;
  operating_margin: number | null;
  revenue_growth: number | null;
  return_7d_pct: number | null;
  return_30d_pct: number | null;
  return_90d_pct: number | null;
  return_1y_pct: number | null;
  history_days: number;
  is_short_history: boolean;
  short_history_note: string | null;
  peers: PeerMultiple[];
  data_citations: Citation[];
}

export interface PersonaArchetype {
  archetype_name: string;
  panel_type: PanelType;
  share_pct: number;
  description: string;
  price_sensitivity: "low" | "medium" | "high";
  risk_tolerance: "conservative" | "moderate" | "aggressive";
}

export interface Persona {
  id: string;
  panel_type: PanelType;
  archetype_name: string;
  name: string;
  role_or_segment: string;
  age_or_aum: string;
  income_or_horizon: string;
  price_sensitivity: "low" | "medium" | "high";
  risk_tolerance: "conservative" | "moderate" | "aggressive";
  revenue_weight: number;
}

export interface PersonaReaction {
  persona_id: string;
  panel_type: PanelType;
  sentiment_score: number;
  sentiment_label: SentimentLabel;
  action_intent: ActionIntent;
  willingness_to_pay_delta_pct: number;
  cited_metrics: string[];
  reasoning: string;
}

export interface ThemeCluster {
  cluster_id: number;
  panel_type: PanelType;
  label: string;
  share_pct: number;
  avg_sentiment: number;
  representative_quote: string;
  keywords: string[];
}

export interface PanelMetrics {
  panel_type: PanelType;
  sample_size: number;
  nps_style_score: number;
  churn_or_sell_risk_pct: number;
  adopt_or_buy_pct: number;
  indifferent_pct: number;
  avg_sentiment: number;
  weighted_sentiment: number;
  polarization_index: number;
  avg_wtp_delta_pct: number;
  methodology_note?: string;
  segment_breakdown: Record<
    string,
    {
      count: number;
      avg_sentiment: number;
      churn_or_sell_pct: number;
      adopt_or_buy_pct: number;
    }
  >;
}

export interface AlignmentScore {
  customer_score: number | null;
  investor_score: number | null;
  combined_alignment_score: number;
  score_spread_std: number | null;
  ci_95_low: number | null;
  ci_95_high: number | null;
  quadrant: string;
  verdict: VerdictType;
  summary: string;
  objective?: OptimizeFor;
}

export interface ConfirmationResult {
  run_count: number;
  round0_mean: number;
  winner_mean: number;
  confirmed_delta: number;
  repeat_delta?: number;
  confirmed: boolean;
}

export interface StrategyVariant {
  id: string;
  round_num: number;
  label: string;
  strategy_text: string;
  rationale: string;
  constraint_status: ConstraintStatus;
  constraint_note: string;
  covered_persona_ids: string[];
  coverage_pct: number;
  audit_unresolved: boolean;
  customer_metrics: PanelMetrics | null;
  investor_metrics: PanelMetrics | null;
  alignment: AlignmentScore | null;
  themes: ThemeCluster[];
  revision_evidence?: { source_variant_id: string; objection: RecordedObjection | null } | null;
  is_winner: boolean;
}

export interface DecisionResearchPreview {
  fetched_at: string;
  company_overview?: Citation | null;
  product_sources: Citation[];
  sales_sources: Citation[];
  recent_news?: { title: string; publisher: string; published_at: string; description: string; url: string }[];
  competitors?: string[];
  competitor_source?: string | null;
  financial_baseline: FinancialBaseline | null;
  notes: string[];
}

export interface RecordedObjection {
  persona_id: string;
  panel_type: string;
  archetype_name: string;
  quote: string;
}

export interface PilotPlan {
  strategy_label: string;
  cohort: string;
  metrics: string[];
  stop_rule: string;
  basis: RecordedObjection | null;
  sample_size: number | null;
}

export type ReliabilityStatus = "confirmed" | "unconfirmed" | "inconclusive";

export interface VerdictReliability {
  status: ReliabilityStatus;
  reasons: string[];
  summary: string;
}

export interface RunVarianceReference {
  source: string;
  company: string;
  n_runs: number;
  std_alignment_score: number;
  verdict_stability_pct: number;
  note: string;
}

export interface CompareResponse {
  round_0: StrategyVariant;
  winner: StrategyVariant;
  winner_audit_unresolved: boolean;
  confirmation: ConfirmationResult | null;
  constraint_warning: string;
  verdict_reliability?: VerdictReliability;
  run_variance_reference?: RunVarianceReference;
  pilot_plan?: PilotPlan | null;
  deltas: {
    paired_n: number;
    paired_delta: number | null;
    paired_ci_low: number | null;
    paired_ci_high: number | null;
    paired_customer_sentiment_delta: number | null;
    paired_investor_sentiment_delta: number | null;
    min_effect_points: number;
    alignment_delta: number;
    improved_beyond_noise: boolean;
    customer_nps_style_delta: number;
    customer_churn_delta_pct: number;
    investor_sentiment_delta: number;
    improved: boolean;
  };
}

export interface CreateRunRequest {
  company_name: string;
  ticker?: string | null;
  mode: SimulationMode;
  scenario_text: string;
  pasted_context?: string;
  population_size: number;
  max_rounds: number;
  use_skeptic: boolean;
  blind_personas: boolean;
  user_constraint?: string | null;
  optimize_for?: OptimizeFor;
}

export interface RunSummary {
  id: string;
  created_at: string;
  company_name: string;
  ticker: string | null;
  mode: SimulationMode;
  scenario_text: string;
  status: string;
  winning_alignment_score: number | null;
  verdict: string | null;
}

export interface BudgetSummary {
  calls_used: number;
  max_calls: number;
  tokens_used: number;
  max_tokens: number;
  elapsed_sec: number;
  remaining_sec: number;
  pressure_ratio: number;
  partial: boolean;
  downgrades: string[];
  models_used?: string[];
  calls_per_provider?: Record<string, number>;
  request_attempts_by_stage?: Record<string, Record<string, number>>;
  failover_count?: number;
  rate_limit_hits?: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type:
    | "agent_started"
    | "agent_finished"
    | "tool_call"
    | "tool_result"
    | "reaction_batch"
    | "warning"
    | "critique"
    | "revision"
    | "round_complete"
    | "complete"
    | "error";
  agent?: string;
  tool?: string;
  round?: number;
  title: string;
  detail: string;
  payload?: Record<string, unknown>;
}

export interface SymbolMatch {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  logo_url?: string | null;
}
