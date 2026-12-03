import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { setApiBase } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { CompareResponse, StrategyVariant } from "../types/api";

function makeFixtureStrategies(): StrategyVariant[] {
  return [
    {
      id: "var-r0",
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
          representative_quote: "Sudden jump without transition hurts retention.",
          keywords: ["price", "retention"],
        },
      ],
      is_winner: false,
    },
    {
      id: "var-ret",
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
      id: "var-mar",
      round_num: 1,
      label: "Enterprise Usage Add-On",
      strategy_text: "Charge higher seat minimum plus metered add-ons.",
      rationale: "Margin focused",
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

function makeFixturePayload() {
  const strategies = makeFixtureStrategies();
  const detail: Record<string, unknown> = {
    run: {
      id: "live-run-001",
      created_at: "2026-12-03T10:00:00Z",
      status: "completed",
      mode: "dual",
      optimize_for: "balanced",
      company_name: "Acme Cloud",
      ticker: "ACME",
      scenario_text: "Test enterprise seat repricing",
      trace_id: "trace-abc",
      constraint_warning: "",
      error_message: null,
      company_profile: {
        company_name: "Acme Cloud",
        ticker: "ACME",
        is_public: true,
        sector: "Software",
        business_model: "B2B SaaS",
        pricing_summary: "Per-seat tiers",
        core_products: ["Core Platform"],
        target_segments: ["SMB", "Enterprise"],
        competitors: ["PeerCo"],
        citations: [],
      },
      financial_baseline: {
        ticker: "ACME",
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
        created_at: "2026-12-03T10:00:05Z",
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

describe("Market Mirror Live Frontend", () => {
  beforeEach(() => {
    setApiBase("");
    useMarketMirrorStore.getState().setApiBaseUrl("");
    useMarketMirrorStore.getState().setBackendStatus("connected");
    useMarketMirrorStore.getState().setDraftTarget("", "");
    useMarketMirrorStore.getState().resetToLanding();
    useMarketMirrorStore.getState().setBYOKKeys("", "", "");
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).endsWith("/api/health")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ status: "ok" }),
        } as Response;
      }
      if (String(url).endsWith("/api/runs")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => [],
        } as Response;
      }
      if (String(url).includes("/api/symbols")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => [
            { symbol: "ACME", name: "Acme Cloud Corp.", exchange: "NASDAQ", type: "EQUITY" },
          ],
        } as Response;
      }
      return { ok: false, status: 404, headers: new Headers(), json: async () => ({}) } as Response;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders Screen 1 Landing with TradingView-style symbol autocomplete and zero optional ticker input", async () => {
    render(<App />);
    expect(screen.getByText(/Step 01 of 03/i)).toBeInTheDocument();
    expect(screen.queryByText(/Zero-Token Sandbox/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quick-Load Scenarios/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Ticker \(Optional\)/i)).not.toBeInTheDocument();

    const companyInput = screen.getByLabelText(/Company \/ Product Name/i) as HTMLInputElement;
    expect(companyInput.value).toBe("");

    fireEvent.focus(companyInput);
    fireEvent.change(companyInput, { target: { value: "Acme" } });

    const option = await screen.findByRole("option", { name: /Acme Cloud Corp\./i });
    fireEvent.click(option);

    expect(screen.getByTestId("selected-symbol-badge")).toHaveTextContent("ACME");
    fireEvent.click(screen.getByRole("button", { name: /Configure Decision & Strategy/i }));

    expect(screen.getByText(/Step 02 of 03/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue("Acme Cloud Corp.")).toBeInTheDocument();
    expect(screen.getByTestId("selected-symbol-badge")).toHaveTextContent("ACME");
  });

  it("navigates all 6 tabs cleanly for a live hydrated run without any sandbox banner", () => {
    const { detail, compare } = makeFixturePayload();
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    useMarketMirrorStore.getState().setActiveTab("intel");

    render(<App />);
    expect(screen.queryByText(/SAMPLE DATA/i)).not.toBeInTheDocument();
    expect(screen.getByText(/TradingView Symbol Identity & Logo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Market Landscape$/i }));
    expect(screen.getByText(/Blind Persona Landscape/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Focus Group$/i }));
    expect(screen.getAllByText(/gross_margin=0\.72/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /^Simulation Results$/i }));
    expect(screen.getByText(/Segment-by-Segment Breakdown/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Deep Analysis$/i }));
    expect(screen.getByText(/K-Means Theme Clusters & Representative Voices/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Strategic Playbook$/i }));
    expect(screen.getByTestId("verdict-panel")).toBeInTheDocument();
    expect(screen.getByText(/Paired Alignment Delta/i)).toBeInTheDocument();
  });

  it("keeps Backend URL & 3 BYOK keys in session memory only and loads History from live API", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /BYOK/i }));
    const urlInput = screen.getByLabelText(/Backend API Base URL/i);
    const geminiInput = screen.getByPlaceholderText("AIza...");
    const groqInput = screen.getByPlaceholderText("gsk_...");
    const compatInput = screen.getByPlaceholderText("sk-...");
    fireEvent.change(urlInput, { target: { value: "https://api.example.com" } });
    fireEvent.change(geminiInput, { target: { value: "AIzaSessionOnlyKey123" } });
    fireEvent.change(groqInput, { target: { value: "gsk_SessionOnlyKey123" } });
    fireEvent.change(compatInput, { target: { value: "sk-SessionOnlyCompatKey123" } });
    fireEvent.click(screen.getByRole("button", { name: /Save to Memory/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /BYOK \(3\/3\)/i })).toBeInTheDocument();
    });
    expect(window.localStorage.length).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: /^History$/i }));
    await waitFor(() => {
      expect(screen.getByText(/No saved live simulations yet/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Quick Sandbox Samples/i)).not.toBeInTheDocument();
  });

  it("shows Inconclusive when confirmation fails and re-ranks candidates by objective", () => {
    const { detail, compare } = makeFixturePayload();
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
