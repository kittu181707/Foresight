import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { setApiBase } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { CompareResponse, StrategyVariant } from "../types/api";

function makeTestStrategies(): StrategyVariant[] {
  return [
    {
      id: "t-r0",
      round_num: 0,
      label: "Original Strategy (Round 0)",
      strategy_text: "Raise subscription tier by 30% immediately.",
      rationale: "Initial proposal",
      constraint_status: "satisfied",
      constraint_note: "",
      covered_persona_ids: ["c1", "i1"],
      coverage_pct: 100,
      audit_unresolved: false,
      customer_metrics: {
        panel_type: "customer",
        sample_size: 1,
        nps_style_score: -60,
        churn_or_sell_risk_pct: 60,
        adopt_or_buy_pct: 0,
        indifferent_pct: 10,
        avg_sentiment: -0.45,
        weighted_sentiment: -0.45,
        polarization_index: 0.25,
        avg_wtp_delta_pct: -8,
        segment_breakdown: { Starter: { count: 1, avg_sentiment: -0.45, churn_or_sell_pct: 60, adopt_or_buy_pct: 0 } },
      },
      investor_metrics: {
        panel_type: "investor",
        sample_size: 1,
        nps_style_score: 20,
        churn_or_sell_risk_pct: 0,
        adopt_or_buy_pct: 80,
        indifferent_pct: 20,
        avg_sentiment: 0.2,
        weighted_sentiment: 0.2,
        polarization_index: 0.2,
        avg_wtp_delta_pct: 0,
        segment_breakdown: { "Growth Fund": { count: 1, avg_sentiment: 0.2, churn_or_sell_pct: 0, adopt_or_buy_pct: 100 } },
      },
      alignment: {
        customer_score: -60,
        investor_score: 20,
        combined_alignment_score: -36,
        score_spread_std: 4.5,
        ci_95_low: -44,
        ci_95_high: -28,
        quadrant: "Wall St Profit / Main St Risky",
        verdict: "Pivot",
        summary: "Baseline loses customers",
      },
      themes: [
        {
          cluster_id: 0,
          panel_type: "customer",
          label: "Price Shock",
          share_pct: 100,
          avg_sentiment: -0.45,
          representative_quote: "Sudden jump hurts retention.",
          keywords: ["price", "retention"],
        },
      ],
      is_winner: false,
    },
    {
      id: "t-ret",
      round_num: 1,
      label: "Grandfathered Loyalty Tier",
      strategy_text: "Keep existing users on legacy rate for 12 months.",
      rationale: "Retention focused",
      constraint_status: "satisfied",
      constraint_note: "",
      covered_persona_ids: ["c1", "i1"],
      coverage_pct: 100,
      audit_unresolved: false,
      customer_metrics: {
        panel_type: "customer",
        sample_size: 1,
        nps_style_score: 52,
        churn_or_sell_risk_pct: 5,
        adopt_or_buy_pct: 80,
        indifferent_pct: 15,
        avg_sentiment: 0.55,
        weighted_sentiment: 0.55,
        polarization_index: 0.15,
        avg_wtp_delta_pct: 5,
        segment_breakdown: { Starter: { count: 1, avg_sentiment: 0.55, churn_or_sell_pct: 5, adopt_or_buy_pct: 80 } },
      },
      investor_metrics: {
        panel_type: "investor",
        sample_size: 1,
        nps_style_score: 24,
        churn_or_sell_risk_pct: 0,
        adopt_or_buy_pct: 70,
        indifferent_pct: 30,
        avg_sentiment: 0.4,
        weighted_sentiment: 0.4,
        polarization_index: 0.18,
        avg_wtp_delta_pct: 0,
        segment_breakdown: { "Growth Fund": { count: 1, avg_sentiment: 0.4, churn_or_sell_pct: 0, adopt_or_buy_pct: 70 } },
      },
      alignment: {
        customer_score: 52,
        investor_score: 24,
        combined_alignment_score: 32.4,
        score_spread_std: 3.1,
        ci_95_low: 25,
        ci_95_high: 40,
        quadrant: "Win-Win",
        verdict: "Proceed",
        summary: "Strong retention lift",
      },
      themes: [],
      is_winner: true,
    },
    {
      id: "t-mar",
      round_num: 1,
      label: "Enterprise Usage Add-On",
      strategy_text: "Charge higher seat minimum plus metered add-ons.",
      rationale: "Margin focused",
      constraint_status: "satisfied",
      constraint_note: "",
      covered_persona_ids: ["c1", "i1"],
      coverage_pct: 100,
      audit_unresolved: false,
      customer_metrics: null,
      investor_metrics: null,
      alignment: {
        customer_score: 18,
        investor_score: 68,
        combined_alignment_score: 33.0,
        score_spread_std: 3.4,
        ci_95_low: 26,
        ci_95_high: 41,
        quadrant: "Win-Win",
        verdict: "Proceed",
        summary: "Strong margin lift",
      },
      themes: [],
      is_winner: false,
    },
  ];
}

function makeTestReportPayload() {
  const strategies = makeTestStrategies();
  const detail: Record<string, unknown> = {
    run: {
      id: "test-run-001",
      created_at: "2026-12-04T09:00:00Z",
      status: "completed",
      mode: "dual",
      optimize_for: "balanced",
      company_name: "TestCo",
      ticker: "TEST",
      scenario_text: "Test subscription pricing update",
      trace_id: "trace-test",
      constraint_warning: "",
      error_message: null,
      company_profile: {
        company_name: "TestCo",
        ticker: "TEST",
        is_public: true,
        sector: "Software",
        business_model: "SaaS",
        pricing_summary: "Per-seat",
        core_products: ["Core"],
        target_segments: ["SMB", "Enterprise"],
        competitors: ["OtherCo"],
        citations: [],
      },
      financial_baseline: {
        ticker: "TEST",
        current_price: 42.5,
        history_days: 252,
        is_short_history: false,
        short_history_note: null,
        gross_margin: 0.72,
        operating_margin: 0.14,
        pe_ratio: 28,
        market_cap: 5_000_000_000,
        revenue_growth: 0.22,
        return_7d_pct: 1.5,
        return_30d_pct: 4.2,
        return_1y_pct: 18.0,
        peers: [],
      },
      confirmation: {
        run_count: 2,
        round0_mean: -34,
        winner_mean: 31,
        confirmed_delta: 65,
        confirmed: true,
      },
      budget_summary: {
        calls_used: 14,
        max_calls: 48,
        tokens_used: 12000,
        max_tokens: 220000,
        elapsed_sec: 42,
        remaining_sec: 168,
        pressure_ratio: 0.29,
        partial: false,
        downgrades: [],
        models_used: ["gemini-3.5-flash-lite"],
      },
    },
    personas: [
      {
        id: "c1",
        panel_type: "customer",
        archetype_name: "Starter",
        name: "Cust 1",
        role_or_segment: "SMB Lead",
        age_or_aum: "32",
        income_or_horizon: "$90k",
        price_sensitivity: "high",
        risk_tolerance: "moderate",
        revenue_weight: 1,
      },
      {
        id: "i1",
        panel_type: "investor",
        archetype_name: "Growth Fund",
        name: "Inv 1",
        role_or_segment: "PM",
        age_or_aum: "$2B",
        income_or_horizon: "3-5y",
        price_sensitivity: "low",
        risk_tolerance: "moderate",
        revenue_weight: 2,
      },
    ],
    reactions: [
      {
        persona_id: "c1",
        panel_type: "customer",
        sentiment_score: 0.55,
        sentiment_label: "positive",
        action_intent: "adopt_or_buy",
        willingness_to_pay_delta_pct: 5,
        cited_metrics: ["price"],
        reasoning: "Grandfathering preserves loyalty.",
      },
      {
        persona_id: "i1",
        panel_type: "investor",
        sentiment_score: 0.4,
        sentiment_label: "positive",
        action_intent: "adopt_or_buy",
        willingness_to_pay_delta_pct: 0,
        cited_metrics: ["gross_margin=0.72"],
        reasoning: "Healthy net dollar retention.",
      },
    ],
    strategies,
    agent_steps: [
      {
        id: "s1",
        agent_name: "Researcher",
        tool_name: "company_intel_ready",
        round_num: 0,
        output_summary: "Fetched market baseline",
        created_at: "2026-12-04T09:00:05Z",
      },
    ],
  };

  const compare: CompareResponse = {
    round_0: strategies[0],
    winner: strategies[1],
    winner_audit_unresolved: false,
    confirmation: {
      run_count: 2,
      round0_mean: -34,
      winner_mean: 31,
      confirmed_delta: 65,
      confirmed: true,
    },
    constraint_warning: "",
    verdict_reliability: {
      status: "confirmed",
      reasons: ["Improvement is beyond persona-level noise and reproduced in a confirmation re-run."],
      summary: "Confirmed in re-run",
    },
    deltas: {
      paired_n: 2,
      paired_delta: 68.4,
      paired_ci_low: 42.1,
      paired_ci_high: 91.2,
      paired_customer_sentiment_delta: 1.0,
      paired_investor_sentiment_delta: 0.2,
      min_effect_points: 3,
      alignment_delta: 68.4,
      improved_beyond_noise: true,
      customer_nps_style_delta: 112,
      customer_churn_delta_pct: -60,
      investor_sentiment_delta: 0.2,
      improved: true,
    },
  };

  return { detail, compare };
}

describe("Market Mirror Live-Only Frontend", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setApiBase("");
    useMarketMirrorStore.getState().setApiBaseUrl("");
    useMarketMirrorStore.getState().setBackendStatus("connected");
    useMarketMirrorStore.getState().setDraftForm({
      draftCompanyName: "",
      draftTicker: "",
      draftScenarioText: "",
      draftUserConstraint: "",
      draftOptimizeFor: "balanced",
    });
    useMarketMirrorStore.getState().resetToLanding();
    useMarketMirrorStore.getState().setBYOKKeys("", "", "");
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.endsWith("/api/health")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ status: "ok" }),
        } as Response;
      }
      if (u.includes("/api/symbols")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => [
            {
              symbol: "TEST",
              name: "TestCo Corp.",
              exchange: "NASDAQ",
              type: "EQUITY",
              logo_url: "https://s3-symbol-logo.tradingview.com/test--big.svg",
            },
          ],
        } as Response;
      }
      if (u.endsWith("/api/runs")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => [
            {
              id: "run-sess-1",
              created_at: "2026-12-04T09:00:00Z",
              company_name: "TestCo Corp.",
              ticker: "TEST",
              mode: "dual",
              scenario_text: "Increase core subscription price by 15%.",
              status: "completed",
              winning_alignment_score: 32.4,
              verdict: "Proceed",
            },
          ],
        } as Response;
      }
      return { ok: false, status: 404, headers: new Headers(), json: async () => ({}) } as Response;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders clean unified Home form with blank-company templates, TradingView logo search, and exact trust line", async () => {
    render(<App />);
    expect(screen.getByText(/Synthetic simulation — hypothesis, not a forecast/i)).toBeInTheDocument();
    expect(screen.queryByText(/How It Works/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("backend-status-banner")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Ticker \(Optional\)/i)).not.toBeInTheDocument();

    const companyInput = screen.getByLabelText(/Company or Ticker/i) as HTMLInputElement;
    const decisionBox = screen.getByLabelText(/Proposed Decision/i) as HTMLTextAreaElement;
    expect(companyInput.value).toBe("");
    expect(decisionBox.value).toBe("");

    // Clicking a blank-company decision template populates decision text while keeping company blank
    fireEvent.click(screen.getByRole("button", { name: /^Price Increase$/i }));
    expect(companyInput.value).toBe("");
    expect(decisionBox.value).toMatch(/Increase core subscription price/i);

    fireEvent.focus(companyInput);
    fireEvent.change(companyInput, { target: { value: "TestCo" } });
    const option = await screen.findByRole("option", { name: /TestCo Corp\./i });
    const logoImg = option.querySelector("img");
    expect(logoImg).not.toBeNull();
    expect(logoImg?.getAttribute("src")).toBe("https://s3-symbol-logo.tradingview.com/test--big.svg");
    fireEvent.click(option);
    const badge = screen.getByTestId("selected-symbol-badge");
    expect(badge).toHaveTextContent("TEST");
    expect(badge.querySelector("img")?.getAttribute("src")).toBe("https://s3-symbol-logo.tradingview.com/test--big.svg");
  });

  it("shows Live Analysis stream while running and VerdictPanel first + Winning Strategy + Edit and re-run when completed", () => {
    const store = useMarketMirrorStore.getState();
    store.startNewRunState({
      runId: "live-stream-1",
      mode: "dual",
      optimizeFor: "retention",
      companyName: "TestCo",
      ticker: "TEST",
      scenarioText: "Test pricing live run",
      userConstraint: "keep free tier",
    });
    store.pushEvent({
      id: "ev-1",
      timestamp: "2026-12-04T09:00:05Z",
      type: "agent_started",
      agent: "Researcher",
      title: "Researcher started",
      detail: "Gathering filings and market data",
    });

    const { rerender } = render(<App />);
    expect(screen.getByTestId("live-activity-stream")).toBeInTheDocument();
    expect(screen.getByText(/Researcher started/i)).toBeInTheDocument();

    // Transition to completed Report View -> VerdictPanel + Winning Strategy appear FIRST above tabs
    const { detail, compare } = makeTestReportPayload();
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    rerender(<App />);

    expect(screen.getByTestId("verdict-panel")).toBeInTheDocument();
    expect(screen.getByTestId("winning-strategy-card")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Export Markdown/i }).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Edit and re-run/i }));
    expect(screen.getByLabelText(/Company or Ticker/i)).toHaveValue("TestCo");
    expect(screen.getByLabelText(/Proposed Decision/i)).toHaveValue("Test subscription pricing update");
  });

  it("shows Waking server state and clear failure UI (Retry + BYOK, zero stored fallback)", () => {
    useMarketMirrorStore.getState().setWaking(12, {
      company_name: "TestCo",
      ticker: "TEST",
      mode: "dual",
      scenario_text: "Test price change",
      population_size: 16,
      max_rounds: 2,
      use_skeptic: true,
      blind_personas: true,
    });
    const { rerender } = render(<App />);
    expect(screen.getByTestId("waking-server-panel")).toBeInTheDocument();
    expect(screen.getByText(/Waking up the server… \(12s \/ 60s\)/i)).toBeInTheDocument();

    useMarketMirrorStore.getState().setFailed("429 quota exceeded on provider");
    rerender(<App />);
    expect(screen.getByTestId("run-failure-panel")).toBeInTheDocument();
    expect(screen.getByText(/429 quota exceeded on provider/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry Analysis/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bring your own key/i })).toBeInTheDocument();
    expect(screen.queryByTestId("verdict-panel")).not.toBeInTheDocument();
  });

  it("renders My Analyses with anonymous session ID, Methodology & Evidence real numbers, and memory-only BYOK keys", async () => {
    render(<App />);

    // 1. BYOK keys stay in memory only (localStorage only stores anonymous session ID)
    fireEvent.click(screen.getByRole("button", { name: /BYOK/i }));
    fireEvent.change(screen.getByPlaceholderText("AIza..."), { target: { value: "AIzaSessionOnlyKey123" } });
    fireEvent.change(screen.getByPlaceholderText("gsk_..."), { target: { value: "gsk_SessionOnlyKey123" } });
    fireEvent.change(screen.getByPlaceholderText("sk-..."), { target: { value: "sk-SessionOnlyCompatKey123" } });
    fireEvent.click(screen.getByRole("button", { name: /Save to Memory/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /BYOK \(3\/3\)/i })).toBeInTheDocument();
    });
    const storedValues = Object.values(window.localStorage);
    expect(storedValues.some((v) => String(v).includes("AIza") || String(v).includes("gsk_") || String(v).includes("sk-"))).toBe(false);

    // 2. My Analyses screen
    fireEvent.click(screen.getByRole("button", { name: /My Analyses/i }));
    await waitFor(() => {
      expect(screen.getByText(/TestCo Corp\./i)).toBeInTheDocument();
    });

    // 3. Methodology & Evidence page displays committed report figures
    fireEvent.click(screen.getByRole("button", { name: /Methodology & Evidence/i }));
    expect(screen.getByText(/Committed Benchmark Reports/i)).toBeInTheDocument();
    expect(screen.getByText(/ablation_spotify\.json/i)).toBeInTheDocument();
    expect(screen.getByText(/33\.3%/i)).toBeInTheDocument();
    expect(screen.getAllByText(/60\.0%/i).length).toBeGreaterThanOrEqual(1);
  });

  it("shows Inconclusive on confirmation failure and re-ranks candidates by objective", () => {
    const { detail, compare } = makeTestReportPayload();
    const failed = JSON.parse(JSON.stringify(compare)) as CompareResponse;
    failed.confirmation = { ...failed.confirmation!, confirmed: false };
    failed.verdict_reliability = undefined;
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, failed);

    render(<App />);
    expect(screen.getByTestId("headline-verdict")).toHaveTextContent(/Inconclusive/i);
    expect(screen.getByTestId("reliability-chip")).toHaveTextContent(/Inconclusive/i);

    fireEvent.click(screen.getByRole("button", { name: /Retention \(Main Street\)/i }));
    expect(screen.getByTestId("objective-pick")).toHaveTextContent("Grandfathered Loyalty Tier");

    fireEvent.click(screen.getByRole("button", { name: /Margin \(Wall Street\)/i }));
    expect(screen.getByTestId("objective-pick")).toHaveTextContent("Enterprise Usage Add-On");
  });
});
