import type {
  ActivityEvent,
  CompanyProfile,
  CompareResponse,
  CreateRunRequest,
  FinancialBaseline,
  Persona,
  PersonaArchetype,
  PersonaReaction,
  RunSummary,
  StrategyVariant,
} from "../types/api";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

export interface SandboxPreset {
  id: string;
  badge: string;
  title: string;
  req: CreateRunRequest;
}

export const SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: "saas-pricing",
    badge: "Startup Pricing (Primary)",
    title: "DevFlow SaaS — Seat + Usage Pricing Restructure",
    req: {
      company_name: "DevFlow Cloud",
      ticker: "DDOG",
      mode: "dual",
      scenario_text:
        "Replace flat $25/mo Pro plan with $19/mo base + $0.02/run metered usage overage and add an Enterprise SSO tier at $79/seat.",
      user_constraint: "no ad tier",
      population_size: 24,
      max_rounds: 2,
      use_skeptic: true,
      blind_personas: true,
      optimize_for: "balanced",
    },
  },
  {
    id: "ant-short-history",
    badge: "Short-History Ticker (ANT)",
    title: "Anthropic (ANT) — Claude Pro & Opus Packaging",
    req: {
      company_name: "Anthropic",
      ticker: "ANT",
      mode: "dual",
      scenario_text:
        "Raise Claude Pro from $20/mo to $35/mo immediately and restrict flagship Opus model access exclusively to Enterprise seat contracts.",
      user_constraint: "keep free tier available",
      population_size: 20,
      max_rounds: 2,
      use_skeptic: true,
      blind_personas: true,
      optimize_for: "balanced",
    },
  },
  {
    id: "nflx-crackdown",
    badge: "Classic Case (NFLX)",
    title: "Netflix (NFLX) — Paid Extra-Member Sharing",
    req: {
      company_name: "Netflix",
      ticker: "NFLX",
      mode: "dual",
      scenario_text:
        "Restrict account sharing outside primary household unless paying $7.99/mo per extra member.",
      user_constraint: "",
      population_size: 24,
      max_rounds: 2,
      use_skeptic: true,
      blind_personas: true,
      optimize_for: "balanced",
    },
  },
];

function nowIso(): string {
  return new Date().toISOString();
}

function mkEvent(
  type: ActivityEvent["type"],
  agent: string,
  title: string,
  detail: string,
  round = 0,
  tool?: string
): ActivityEvent {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso(),
    type,
    agent,
    tool,
    round,
    title,
    detail,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function runSandboxSimulation(req: CreateRunRequest): Promise<void> {
  const store = useMarketMirrorStore.getState();
  const runId = `sandbox-${Date.now()}`;
  const ticker = req.ticker?.trim().toUpperCase() || null;

  store.startNewRunState({
    runId,
    mode: req.mode,
    optimizeFor: req.optimize_for,
    companyName: req.company_name,
    ticker,
    scenarioText: req.scenario_text,
    userConstraint: req.user_constraint || "",
  });

  const traceId = "0af7651916cd43dd8448eb211c80319c";
  store.setTraceId(traceId);

  store.pushEvent(
    mkEvent(
      "agent_started",
      "Orchestrator",
      "Orchestrator started [UI SANDBOX — ZERO TOKENS]",
      `Mode=${req.mode}, population=${req.population_size}, max_rounds=${req.max_rounds}`,
      0
    )
  );
  await sleep(220);

  // 1. Researcher
  store.pushEvent(
    mkEvent("agent_started", "Researcher", "Researcher gathering company & market intel", `Target: ${req.company_name}`, 0)
  );
  await sleep(180);
  if (ticker) {
    store.pushEvent(
      mkEvent("tool_call", "Researcher", "Tool: fetch_fundamentals", `ticker=${ticker}`, 0, "fetch_fundamentals")
    );
    await sleep(200);
  }

  const isAnt = ticker === "ANT";
  const profile: CompanyProfile = {
    company_name: req.company_name,
    ticker,
    is_public: Boolean(ticker),
    sector: "Technology",
    business_model: isAnt
      ? "Frontier AI foundation models, API platform, and Claude subscriptions (Sandbox fixture)"
      : "B2B/Consumer recurring SaaS & platform monetization (Sandbox fixture)",
    core_products: isAnt ? ["Claude Free", "Claude Pro", "Claude Enterprise & API"] : ["Starter Plan", "Pro Tier", "Enterprise Add-on"],
    pricing_summary: isAnt
      ? "Consumer tiers + usage-based API tokens + enterprise seat contracts (Sandbox fixture)"
      : "Tiered monthly & annual subscriptions (Sandbox fixture)",
    target_segments: ["Indie / SMB Founders", "Mid-Market Teams", "Enterprise Accounts"],
    competitors: isAnt ? ["OpenAI", "Google DeepMind"] : ["Peer A", "Peer B"],
    citations: [
      {
        title: `${req.company_name} Public Profile (Sandbox Fixture)`,
        url: ticker ? `https://finance.yahoo.com/quote/${ticker}` : "",
        snippet: "Zero-token UI sandbox fixture — switch to Live Backend for real-time yfinance & search grounding.",
        source_type: ticker ? "yfinance" : "web_search",
      },
    ],
  };

  const baseline: FinancialBaseline = {
    ticker,
    as_of_date: null,
    currency: "USD",
    current_price: isAnt ? 108.78 : ticker ? 142.5 : null,
    market_cap: isAnt ? 210_000_000_000 : ticker ? 48_000_000_000 : null,
    pe_ratio: isAnt ? null : ticker ? 34.2 : null,
    forward_pe: isAnt ? null : ticker ? 28.4 : null,
    price_to_sales: ticker ? 9.1 : null,
    gross_margin: 0.72,
    operating_margin: 0.19,
    revenue_growth: 0.24,
    return_7d_pct: isAnt ? 4.4 : 2.1,
    return_30d_pct: isAnt ? null : 6.8,
    return_90d_pct: isAnt ? null : 12.4,
    return_1y_pct: isAnt ? null : 28.9,
    history_days: isAnt ? 9 : ticker ? 252 : 0,
    is_short_history: isAnt || !ticker,
    short_history_note: isAnt
      ? "Short trading history (9 trading days available since Nov 19, 2026 Nasdaq IPO). Long-window returns omitted safely."
      : null,
    peers: ticker
      ? [
          { ticker: "MSFT", name: "Microsoft", market_cap: 3.1e12, pe_ratio: 33.8, price_to_sales: 12.1, revenue_growth: 0.16 },
          { ticker: "CRM", name: "Salesforce", market_cap: 2.9e11, pe_ratio: 41.2, price_to_sales: 7.9, revenue_growth: 0.11 },
        ]
      : [],
    data_citations: [],
  };

  if (baseline.short_history_note) {
    store.pushWarning(baseline.short_history_note);
    store.pushEvent(
      mkEvent("warning", "Researcher", "Short-history ticker guard", baseline.short_history_note, 0, "fetch_fundamentals")
    );
  }
  store.setCompanyIntel(profile, baseline);
  store.pushEvent(
    mkEvent("tool_result", "Researcher", "Company & financial intel ready", `history_days=${baseline.history_days}`, 0, "company_intel_ready")
  );
  await sleep(220);

  // 2. Persona Architect
  store.pushEvent(
    mkEvent(
      "agent_started",
      "PersonaArchitect",
      "PersonaArchitect generating blind population",
      `blind_personas=${req.blind_personas}, size=${req.population_size}`,
      0
    )
  );
  await sleep(220);

  const archetypes: PersonaArchetype[] = [
    {
      archetype_name: "Price-Sensitive SMB",
      panel_type: "customer",
      share_pct: 40,
      description: "Early-stage teams watching predictable monthly SaaS burn.",
      price_sensitivity: "high",
      risk_tolerance: "conservative",
    },
    {
      archetype_name: "Core Daily Builders",
      panel_type: "customer",
      share_pct: 60,
      description: "Power users integrated deeply into daily workflows.",
      price_sensitivity: "low",
      risk_tolerance: "moderate",
    },
    {
      archetype_name: "Institutional Growth Fund",
      panel_type: "investor",
      share_pct: 55,
      description: "Focuses on NRR expansion, gross margin, and enterprise ARPU.",
      price_sensitivity: "low",
      risk_tolerance: "aggressive",
    },
    {
      archetype_name: "Margin & Churn Skeptic",
      panel_type: "investor",
      share_pct: 45,
      description: "Monitors SMB logo churn and competitive pricing risk.",
      price_sensitivity: "high",
      risk_tolerance: "conservative",
    },
  ];

  const panels = req.mode === "dual" ? (["customer", "investor"] as const) : ([req.mode] as const);
  const perPanel = Math.max(4, Math.floor(req.population_size / panels.length));
  const personas: Persona[] = [];
  const names = ["Aarav Patel", "Maya Chen", "Liam Brooks", "Priya Nair", "Noah Kim", "Elena Silva", "Marcus Reed", "Sofia Shah"];

  for (const pType of panels) {
    for (let i = 0; i < perPanel; i++) {
      personas.push({
        id: `${pType[0]}-sbx-${i + 1}`,
        panel_type: pType,
        archetype_name:
          pType === "customer"
            ? i % 2 === 0
              ? "Price-Sensitive SMB"
              : "Core Daily Builders"
            : i % 2 === 0
            ? "Institutional Growth Fund"
            : "Margin & Churn Skeptic",
        name: names[(i + (pType === "investor" ? 3 : 0)) % names.length],
        role_or_segment: pType === "customer" ? "Product & Eng Lead" : "Portfolio Analyst",
        age_or_aum: pType === "customer" ? `Age ${26 + (i % 20)}` : i % 2 === 0 ? "$180M Fund" : "$45k Retail",
        income_or_horizon: pType === "customer" ? "$110k/yr" : "Long-only (3-5y)",
        price_sensitivity: i % 2 === 0 ? "high" : "low",
        risk_tolerance: i % 2 === 0 ? "conservative" : "moderate",
        revenue_weight: i % 2 === 0 ? 1.0 : 2.2,
      });
    }
  }
  store.setPersonasReady(archetypes, personas);
  store.pushEvent(
    mkEvent("tool_result", "PersonaArchitect", `Generated ${personas.length} personas`, "Unbiased archetypes ready", 0, "personas_ready")
  );
  await sleep(220);

  // 3. Round 0 Simulation
  store.pushEvent(mkEvent("agent_started", "Panels", "Round 0: Simulating baseline strategy", req.scenario_text, 0));
  const r0Reactions: PersonaReaction[] = personas.map((p, idx) => {
    const isInv = p.panel_type === "investor";
    const score = isInv
      ? idx % 3 === 0
        ? 0.2
        : 0.48
      : idx % 2 === 0
      ? -0.58
      : -0.08;
    return {
      persona_id: p.id,
      panel_type: p.panel_type,
      sentiment_score: score,
      sentiment_label: score >= 0.25 ? "positive" : score <= -0.25 ? "negative" : "neutral",
      action_intent: score >= 0.25 ? "adopt_or_buy" : score <= -0.25 ? "churn_or_sell" : "hold_or_indifferent",
      willingness_to_pay_delta_pct: isInv ? 0 : idx % 2 === 0 ? -12 : 4,
      cited_metrics: isInv ? ["gross_margin=0.72", isAnt ? "return_7d_pct=4.4%" : "pe_ratio=34.2"] : ["Usage overage fee"],
      reasoning: isInv
        ? "Expansion of gross_margin=0.72 improves ARPU, though metered overage could lift SMB churn."
        : idx % 2 === 0
        ? "Unpredictable usage overage fees make budgeting stressful for small teams."
        : "Core workflows stay solid, indifferent unless overages spike unexpectedly.",
    };
  });
  store.appendReactions(r0Reactions);
  store.pushEvent(
    mkEvent("reaction_batch", "CustomerPanel", `Round 0 reactions streamed (${r0Reactions.length})`, "Parallel batch execution complete", 0)
  );
  await sleep(240);

  // Skeptic Audit Event (showing self-correction!)
  store.pushEvent(mkEvent("agent_started", "Skeptic", "Skeptic auditing Round 0 panels", "Checking polarization, duplicates & citations", 0));
  await sleep(200);
  store.pushEvent(
    mkEvent(
      "critique",
      "Skeptic",
      "Skeptic caught missing citation on 1 investor persona -> Re-audited PASSED",
      "[investor] Re-run 1 persona with grounded gross_margin=0.72 | Re-audit: PASSED",
      0
    )
  );
  await sleep(200);

  const r0Variant: StrategyVariant = {
    id: "var-r0",
    round_num: 0,
    label: "Original Strategy (Round 0)",
    strategy_text: req.scenario_text,
    rationale: "Baseline decision submitted by user.",
    constraint_status: req.user_constraint ? "satisfied" : "satisfied",
    constraint_note: req.user_constraint ? `Satisfies '${req.user_constraint}'.` : "",
    covered_persona_ids: personas.map((p) => p.id),
    coverage_pct: 100,
    audit_unresolved: false,
    customer_metrics:
      req.mode !== "investor"
        ? {
            panel_type: "customer",
            sample_size: personas.filter((p) => p.panel_type === "customer").length,
            nps_style_score: -33.3,
            churn_or_sell_risk_pct: 50.0,
            adopt_or_buy_pct: 0.0,
            indifferent_pct: 50.0,
            avg_sentiment: -0.33,
            weighted_sentiment: -0.24,
            polarization_index: 0.41,
            avg_wtp_delta_pct: -4.0,
            segment_breakdown: {
              "Price-Sensitive SMB": { count: 6, avg_sentiment: -0.58, churn_or_sell_pct: 100, adopt_or_buy_pct: 0 },
              "Core Daily Builders": { count: 6, avg_sentiment: -0.08, churn_or_sell_pct: 0, adopt_or_buy_pct: 0 },
            },
          }
        : null,
    investor_metrics:
      req.mode !== "customer"
        ? {
            panel_type: "investor",
            sample_size: personas.filter((p) => p.panel_type === "investor").length,
            nps_style_score: 66.7,
            churn_or_sell_risk_pct: 0.0,
            adopt_or_buy_pct: 66.7,
            indifferent_pct: 33.3,
            avg_sentiment: 0.39,
            weighted_sentiment: 0.42,
            polarization_index: 0.14,
            avg_wtp_delta_pct: 0.0,
            segment_breakdown: {
              "Institutional Growth Fund": { count: 6, avg_sentiment: 0.48, churn_or_sell_pct: 0, adopt_or_buy_pct: 100 },
              "Margin & Churn Skeptic": { count: 6, avg_sentiment: 0.29, churn_or_sell_pct: 0, adopt_or_buy_pct: 33.3 },
            },
          }
        : null,
    alignment: {
      customer_score: req.mode !== "investor" ? -31.8 : null,
      investor_score: req.mode !== "customer" ? 49.4 : null,
      combined_alignment_score: req.mode === "dual" ? -7.44 : req.mode === "customer" ? -31.8 : 49.4,
      score_spread_std: 5.8,
      ci_95_low: -18.8,
      ci_95_high: 3.9,
      quadrant: req.mode === "dual" ? "Wall Street Friendly / Customer Risky" : req.mode === "customer" ? "Customer At Risk" : "Investor Favorable",
      verdict: req.mode === "investor" ? "Proceed" : "Pivot",
      summary: "High Main Street vs. Wall Street divergence due to unpredictable SMB usage overages.",
    },
    themes: [
      {
        cluster_id: 0,
        panel_type: "customer",
        label: "Predictable / Budget / Overage",
        share_pct: 58.3,
        avg_sentiment: -0.52,
        representative_quote: "Unpredictable usage overage fees make budgeting stressful for small teams.",
        keywords: ["overage", "budget", "predictable"],
      },
      {
        cluster_id: 1,
        panel_type: "investor",
        label: "Margin / Expansion / Churn",
        share_pct: 100.0,
        avg_sentiment: 0.39,
        representative_quote: "Expansion of gross_margin=0.72 improves ARPU, though metered overage could lift SMB churn.",
        keywords: ["margin", "arpu", "churn"],
      },
    ],
    is_winner: false,
  };
  store.setRoundComplete([r0Variant]);
  store.pushEvent(mkEvent("round_complete", "Orchestrator", "Round 0 scored", r0Variant.alignment!.summary, 0));
  await sleep(240);

  // 4. Round 1 Strategist Revision + Winning Variant
  const winVariant: StrategyVariant = {
    id: "var-r1-win",
    round_num: 1,
    label: "Predictable Tier Caps + Annual Lock-In",
    strategy_text:
      "Keep $19/mo Starter with generous soft caps (zero surprise overages), introduce $39/mo Predictable Pro Bundle, and offer $79/seat Enterprise SSO with 15% annual lock-in.",
    rationale: "Eliminates SMB bill shock while preserving enterprise ARPU and margin expansion.",
    constraint_status: "satisfied",
    constraint_note: req.user_constraint ? `Satisfies '${req.user_constraint}'.` : "No constraint set.",
    covered_persona_ids: personas.map((p) => p.id),
    coverage_pct: 100,
    audit_unresolved: false,
    customer_metrics:
      req.mode !== "investor"
        ? {
            panel_type: "customer",
            sample_size: personas.filter((p) => p.panel_type === "customer").length,
            nps_style_score: 41.7,
            churn_or_sell_risk_pct: 8.3,
            adopt_or_buy_pct: 50.0,
            indifferent_pct: 41.7,
            avg_sentiment: 0.34,
            weighted_sentiment: 0.38,
            polarization_index: 0.22,
            avg_wtp_delta_pct: 9.5,
            segment_breakdown: {
              "Price-Sensitive SMB": { count: 6, avg_sentiment: 0.24, churn_or_sell_pct: 16.7, adopt_or_buy_pct: 33.3 },
              "Core Daily Builders": { count: 6, avg_sentiment: 0.45, churn_or_sell_pct: 0, adopt_or_buy_pct: 66.7 },
            },
          }
        : null,
    investor_metrics:
      req.mode !== "customer"
        ? {
            panel_type: "investor",
            sample_size: personas.filter((p) => p.panel_type === "investor").length,
            nps_style_score: 75.0,
            churn_or_sell_risk_pct: 0.0,
            adopt_or_buy_pct: 75.0,
            indifferent_pct: 25.0,
            avg_sentiment: 0.46,
            weighted_sentiment: 0.49,
            polarization_index: 0.16,
            avg_wtp_delta_pct: 0.0,
            segment_breakdown: {
              "Institutional Growth Fund": { count: 6, avg_sentiment: 0.54, churn_or_sell_pct: 0, adopt_or_buy_pct: 100 },
              "Margin & Churn Skeptic": { count: 6, avg_sentiment: 0.38, churn_or_sell_pct: 0, adopt_or_buy_pct: 50 },
            },
          }
        : null,
    alignment: {
      customer_score: req.mode !== "investor" ? 39.1 : null,
      investor_score: req.mode !== "customer" ? 56.8 : null,
      combined_alignment_score: req.mode === "dual" ? 44.41 : req.mode === "customer" ? 39.1 : 56.8,
      score_spread_std: 4.2,
      ci_95_low: 36.1,
      ci_95_high: 52.7,
      quadrant: req.mode === "dual" ? "Win-Win" : req.mode === "customer" ? "Customer Favorable" : "Investor Favorable",
      verdict: "Proceed",
      summary: "Both panels align strongly after removing bill-shock overages.",
    },
    themes: [
      {
        cluster_id: 0,
        panel_type: "customer",
        label: "Predictable / Caps / Upgrade",
        share_pct: 66.7,
        avg_sentiment: 0.41,
        representative_quote: "Soft caps let small teams stay predictable while Pro bundle is worth upgrading.",
        keywords: ["predictable", "caps", "bundle"],
      },
      {
        cluster_id: 1,
        panel_type: "investor",
        label: "Retention / Enterprise / Margin",
        share_pct: 100.0,
        avg_sentiment: 0.46,
        representative_quote: "Lower SMB churn protects NRR while $79 Enterprise SSO expands gross_margin=0.72.",
        keywords: ["retention", "enterprise", "margin"],
      },
    ],
    is_winner: true,
  };

  if (req.max_rounds >= 2) {
    store.pushEvent(mkEvent("agent_started", "Strategist", "Strategist proposing Round 1 variants", "Fixing customer bill-shock friction", 1));
    await sleep(220);
    store.pushEvent(mkEvent("revision", "Strategist", "Proposed: Predictable Tier Caps + Annual Lock-In", winVariant.strategy_text, 1));
    await sleep(220);

    const r1Reactions: PersonaReaction[] = personas.map((p, idx) => {
      const isInv = p.panel_type === "investor";
      const score = isInv ? 0.46 : idx % 3 === 0 ? 0.12 : 0.44;
      return {
        persona_id: p.id,
        panel_type: p.panel_type,
        sentiment_score: score,
        sentiment_label: score >= 0.25 ? "positive" : "neutral",
        action_intent: score >= 0.25 ? "adopt_or_buy" : "hold_or_indifferent",
        willingness_to_pay_delta_pct: isInv ? 0 : 9.5,
        cited_metrics: isInv ? ["gross_margin=0.72", "revenue_growth=0.24"] : ["$39 Pro Bundle", "Zero overage shock"],
        reasoning: isInv
          ? "Lower SMB churn protects NRR while $79 Enterprise SSO expands gross_margin=0.72."
          : "Soft caps let small teams stay predictable while Pro bundle is worth upgrading.",
      };
    });
    store.appendReactions(r1Reactions);
    store.setRoundComplete([r0Variant, winVariant]);
    store.pushEvent(mkEvent("round_complete", "Orchestrator", "Round 1 Winner: Predictable Tier Caps", winVariant.alignment!.summary, 1));
    await sleep(220);
  } else {
    r0Variant.is_winner = true;
  }

  const finalWinner = req.max_rounds >= 2 ? winVariant : r0Variant;
  const confirmation =
    req.max_rounds >= 2
      ? {
          run_count: 2,
          round0_mean: r0Variant.alignment!.combined_alignment_score,
          winner_mean: finalWinner.alignment!.combined_alignment_score,
          confirmed_delta: Number(
            (finalWinner.alignment!.combined_alignment_score - r0Variant.alignment!.combined_alignment_score).toFixed(2)
          ),
          confirmed: true,
        }
      : null;

  const compare: CompareResponse = {
    round_0: r0Variant,
    winner: finalWinner,
    winner_audit_unresolved: false,
    confirmation,
    constraint_warning: "",
    deltas: {
      paired_n: personas.length,
      paired_delta: Number(
        (finalWinner.alignment!.combined_alignment_score - r0Variant.alignment!.combined_alignment_score).toFixed(2)
      ),
      paired_ci_low: req.max_rounds >= 2 ? 34.2 : 0,
      paired_ci_high: req.max_rounds >= 2 ? 62.5 : 0,
      paired_customer_sentiment_delta: req.max_rounds >= 2 ? 0.67 : 0,
      paired_investor_sentiment_delta: req.max_rounds >= 2 ? 0.07 : 0,
      min_effect_points: 3.0,
      alignment_delta: Number(
        (finalWinner.alignment!.combined_alignment_score - r0Variant.alignment!.combined_alignment_score).toFixed(2)
      ),
      improved_beyond_noise: req.max_rounds >= 2,
      customer_nps_style_delta: req.max_rounds >= 2 ? 75.0 : 0,
      customer_churn_delta_pct: req.max_rounds >= 2 ? -41.7 : 0,
      investor_sentiment_delta: req.max_rounds >= 2 ? 0.07 : 0,
      improved: req.max_rounds >= 2,
    },
  };

  store.pushEvent(
    mkEvent(
      "complete",
      "Orchestrator",
      "Sandbox Run Complete (Zero Tokens Burned)",
      `Verdict: ${finalWinner.alignment!.verdict} (${finalWinner.alignment!.quadrant})`,
      finalWinner.round_num
    )
  );

  store.setCompleted({
    winner: finalWinner,
    allVariants: req.max_rounds >= 2 ? [r0Variant, winVariant] : [r0Variant],
    confirmation,
    constraintWarning: "",
    budget: {
      calls_used: 0,
      max_calls: 48,
      tokens_used: 0,
      max_tokens: 220000,
      elapsed_sec: 1.8,
      remaining_sec: 208.2,
      pressure_ratio: 0,
      partial: false,
      downgrades: ["Sandbox Mode (0 API tokens used)"],
    },
    traceId,
    compareData: compare,
  });

  // Add to local history list
  const newSummary: RunSummary = {
    id: runId,
    created_at: nowIso(),
    company_name: req.company_name,
    ticker,
    mode: req.mode,
    scenario_text: req.scenario_text,
    status: "completed",
    is_prebaked: false,
    winning_alignment_score: finalWinner.alignment!.combined_alignment_score,
    verdict: finalWinner.alignment!.verdict,
  };
  useMarketMirrorStore.getState().setHistory([newSummary, ...useMarketMirrorStore.getState().history]);
}
