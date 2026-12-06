import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { setApiBase, waitForServerWakeup } from "../api/client";
import { cancelActiveRunConnection, runLiveSimulation } from "../api/liveRunner";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { CompareResponse, Persona, PersonaReaction, StrategyVariant } from "../types/api";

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
    window.sessionStorage.clear();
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
    useMarketMirrorStore.getState().setBYOKKeys("", "");
    useMarketMirrorStore.getState().setSettingsModalOpen(false);
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.endsWith("/api/health")) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ status: "ok", service: "market-mirror" }),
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
      if (u.endsWith("/api/research-preview")) {
        return Response.json({ fetched_at: "2026-12-04T09:00:00Z", product_sources: [], sales_sources: [], financial_baseline: null, notes: [] });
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
    cancelActiveRunConnection();
    vi.unstubAllGlobals();
  });

  it("shows Apple immediately for lowercase or uppercase searches and accepts a keyboard selection", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<App />);
    const company = screen.getByRole("combobox", { name: "Company" });
    fireEvent.focus(company);

    for (const query of ["a", "A", "apple", "aapl"]) {
      fireEvent.change(company, { target: { value: query } });
      const firstOption = screen.getAllByRole("option")[0];
      expect(firstOption).toHaveTextContent("Apple Inc.");
      expect(firstOption).toHaveAttribute("aria-selected", "true");
    }

    fireEvent.keyDown(company, { key: "Enter" });
    expect(company).toHaveValue("Apple Inc.");
    expect(screen.getByTestId("selected-symbol-badge")).toHaveTextContent("AAPL");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("keeps the home branding inline and preserves the selected Indian exchange", () => {
    render(<App />);
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.getByTestId("landing-brand")).toHaveTextContent("Market Mirror");

    const company = screen.getByRole("combobox", { name: "Company" });
    fireEvent.focus(company);
    fireEvent.change(company, { target: { value: "reliance" } });
    expect(screen.getByRole("option", { name: /Reliance Industries Limited NSE RELIANCE/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: /Reliance Industries Limited BSE RELIANCE/i }));
    expect(screen.getByTestId("selected-symbol-badge")).toHaveTextContent("BSE:RELIANCE");

    fireEvent.change(screen.getByLabelText("Decision"), { target: { value: "Offer an annual plan" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(useMarketMirrorStore.getState().ticker).toBe("BSE:RELIANCE");
  });

  it("uses 25 different company logos on each side of the home page", () => {
    const { container } = render(<App />);
    const readRail = (side: string) =>
      Array.from(container.querySelectorAll(`.landing-rail--${side} .landing-rail-group:first-child img`),
        (image) => image.getAttribute("src"));
    const left = readRail("left");
    const right = readRail("right");
    expect(left).toHaveLength(25);
    expect(right).toHaveLength(25);
    expect(new Set([...left, ...right]).size).toBe(50);
    expect(container.querySelectorAll('.landing-rail-group:first-child [data-market="US"]')).toHaveLength(40);
    expect(container.querySelectorAll('.landing-rail-group:first-child [data-market="IN"]')).toHaveLength(10);
  });

  it("opens Backend & Keys for the daily free quota message", () => {
    const store = useMarketMirrorStore.getState();
    store.setScreen("analysis");
    const message = "Daily free quota reached. Add your own key under Backend & Keys or try again tomorrow.";
    store.setFailed(message);
    render(<App />);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Backend & Keys" })).toBeInTheDocument();
    expect(screen.getByLabelText("Gemini API key · primary")).toBeInTheDocument();
  });

  it("renders minimal 2-field Home without Settings/Saved Reports, blinks placeholder only on click in empty field, and flows to perspective selection", async () => {
    const { container } = render(<App />);
    expect(screen.queryByText(/How It Works/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Saved Reports/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Settings/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("backend-status-banner")).not.toBeInTheDocument();

    const companyInput = screen.getByLabelText(/^Company$/i) as HTMLInputElement;
    const decisionBox = screen.getByLabelText(/^Decision$/i) as HTMLTextAreaElement;
    expect(companyInput.value).toBe("");
    expect(decisionBox.value).toBe("");

    // Before clicking inside empty inputs, caret should NOT blink
    expect(container.querySelectorAll(".animate-caret-blink").length).toBe(0);

    // Clicking inside empty Company box shows blinking caret right at start
    fireEvent.focus(companyInput);
    expect(container.querySelectorAll(".animate-caret-blink").length).toBe(1);

    // Instant live lookup starts on first character ('T')
    fireEvent.change(companyInput, { target: { value: "T" } });
    const option = await screen.findByRole("option", { name: /TestCo Corp\./i });
    const logoImg = option.querySelector("img");
    expect(logoImg).not.toBeNull();
    expect(logoImg?.getAttribute("src")).toBe("https://s3-symbol-logo.tradingview.com/test--big.svg");
    fireEvent.click(option);
    const badge = screen.getByTestId("selected-symbol-badge");
    expect(badge).toHaveTextContent("TEST");

    // Clicking inside empty Decision box shows blinking caret right at start
    fireEvent.focus(decisionBox);
    expect(container.querySelectorAll(".animate-caret-blink").length).toBe(1);

    fireEvent.change(decisionBox, { target: { value: "Introduce a $29 Pro plan" } });
    expect(container.querySelectorAll(".animate-caret-blink").length).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Stage 1: Animated company data pull -> Stage 2: Perspective selector
    expect(screen.getByTestId("pulling-data-panel")).toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByTestId("lens-selector-panel")).toBeInTheDocument();
      },
      { timeout: 2500 }
    );
    expect(screen.getByRole("button", { name: "Analyze now: Investors vs Customers" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analyze now: Only Customer Demand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analyze now: Only Investor Sentiment" })).toBeInTheDocument();
    expect(screen.queryByText(/priority:|recommended|optional guardrail/i)).not.toBeInTheDocument();
  });

  it("shows working progress and then the dark decision comparison with graphs", () => {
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

    const { rerender } = render(<App />);
    expect(screen.getByTestId("working-analysis-panel")).toBeInTheDocument();

    // Start on metrics, then view the decision cards on the second tab.
    const { detail, compare } = makeTestReportPayload();
    const quote = "The return_30d_pct and return_7d_pct make me reluctant to buy.";
    compare.round_0.themes = [{
      ...compare.round_0.themes[0], panel_type: "investor", label: "Given / Recent / Return", avg_sentiment: 0.6, representative_quote: quote,
    }];
    const savedReactions = detail.reactions as PersonaReaction[];
    detail.reactions = [
      ...savedReactions.map((reaction) => ({ ...reaction, strategy_id: compare.winner.id })),
      { ...savedReactions[1], strategy_id: compare.round_0.id, sentiment_score: -0.5, sentiment_label: "negative", reasoning: quote },
    ];
    const objection = { persona_id: "c1", panel_type: "customer", archetype_name: "Starter", quote: "The increase makes my plan unaffordable." };
    compare.winner.revision_evidence = { source_variant_id: compare.round_0.id, objection };
    compare.confirmation!.repeat_delta = 42;
    compare.pilot_plan = {
      strategy_label: compare.winner.label, cohort: "Existing Starter customers", metrics: ["14-day retention", "Contribution margin"],
      stop_rule: "Pause if retention drops by 2 percentage points.", basis: objection, sample_size: 8,
    };
    (detail.agent_steps as unknown[]).push({ id: "s2", agent_name: "Strategist", output_summary: "Proposed a phased rollout.", round_num: 1 });
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    rerender(<App />);

    expect(screen.getByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Decision Brief" }), { button: 0 });
    expect(screen.getByTestId("verdict-panel")).toBeInTheDocument();
    const original = within(screen.getByRole("article", { name: "Current decision" }));
    const preferred = within(screen.getByRole("article", { name: "Preferred decision" }));
    expect(original.getByText("Raise subscription tier by 30% immediately.")).toBeInTheDocument();
    const originalGraph = original.getByRole("img", { name: /Current decision score graph: Combined -36\.0/ });
    expect(originalGraph).toBeInTheDocument();
    const drawbacks = original.getByRole("heading", { name: "Drawbacks" }).closest("section")!;
    expect(within(drawbacks).getByText(/The 30-day return and 7-day return make me reluctant to buy/)).toBeInTheDocument();
    expect(within(drawbacks).getByText(/Recent stock performance/)).toBeInTheDocument();
    const benefits = original.getByRole("heading", { name: "Benefits" }).closest("section")!;
    expect(within(benefits).queryByText(/reluctant to buy/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Given \/ Recent \/ Return|return_\d+d_pct/)).not.toBeInTheDocument();
    expect(preferred.getByText("Grandfathered Loyalty Tier")).toBeInTheDocument();
    const preferredGraph = preferred.getByRole("img", { name: /Preferred decision score graph: Combined \+32\.4/ });
    expect(preferredGraph).toBeInTheDocument();
    const originalBar = within(originalGraph).getByText("Combined: -36.0").closest("rect");
    const preferredBar = within(preferredGraph).getByText("Combined: +32.4").closest("rect");
    expect(originalBar).toHaveAttribute("y", "60");
    expect(Number(preferredBar?.getAttribute("y"))).toBeLessThan(60);
    expect(preferred.getByText(/80% of simulated customers signaled adoption/)).toBeInTheDocument();
    expect(preferred.getByText(/5% of simulated customers signaled churn risk/)).toBeInTheDocument();
    const trail = within(screen.getByRole("region", { name: "Evidence Trail" }));
    expect(trail.getByText(/increase makes my plan unaffordable/)).toBeInTheDocument();
    expect(trail.getByText(compare.winner.strategy_text)).toBeInTheDocument();
    expect(trail.getByText(/Held against the original.*\+42\.00 points/)).toBeInTheDocument();
    expect(trail.getByText("This revision was not repeated.")).toBeInTheDocument();
    const pilot = within(screen.getByRole("region", { name: "Pilot Plan" }));
    expect(pilot.getByText("Suggested pilot, hypothesis")).toBeInTheDocument();
    expect(pilot.getByText("Existing Starter customers")).toBeInTheDocument();
    expect(pilot.getByText("14-day retention")).toBeInTheDocument();
    expect(pilot.getByText(/Pause if retention drops/)).toBeInTheDocument();
    const trace = within(screen.getByRole("region", { name: "Agent Trace" }));
    expect(trace.getByText(/Proposed a phased rollout/)).toBeInTheDocument();
    expect(screen.getByTestId("verdict-reason")).toHaveTextContent(/reproduced in a confirmation re-run/);
    expect(screen.queryByRole("button", { name: /Edit and re-run|Export Markdown/i })).not.toBeInTheDocument();
  });

  it("shows clean failure UI (Try Again + Edit Decision, zero Settings/API Keys clutter)", () => {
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

    useMarketMirrorStore.getState().setFailed("Temporary service interruption");
    rerender(<App />);
    expect(screen.getByTestId("run-failure-panel")).toBeInTheDocument();
    expect(screen.getByText(/Temporary service interruption/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try Again/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit Decision/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /API Keys/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("verdict-panel")).not.toBeInTheDocument();
  });

  it("shows Inconclusive on confirmation failure without the bottom controls", () => {
    const { detail, compare } = makeTestReportPayload();
    const failed = JSON.parse(JSON.stringify(compare)) as CompareResponse;
    failed.confirmation = { ...failed.confirmation!, confirmed: false };
    failed.verdict_reliability = undefined;
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, failed);

    render(<App />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Decision Brief" }), { button: 0 });
    expect(screen.getByTestId("headline-verdict")).toHaveTextContent(/Inconclusive/i);
    expect(screen.getByTestId("verdict-reason")).toHaveTextContent("The confirmation re-run did not reproduce the improvement.");
    expect(screen.queryByTestId("reliability-chip")).not.toBeInTheDocument();
    expect(screen.queryByText(/Inconclusive: evidence from this run is mixed/i)).not.toBeInTheDocument();
    expect(screen.getByText("Model-selected candidate · not confirmed")).toBeInTheDocument();

    expect(screen.queryByText("Compare by strategic priority")).not.toBeInTheDocument();
    expect(screen.queryByText("Hypothesis, not a forecast")).not.toBeInTheDocument();
  });

  it("does not headline a recommendation if the displayed interval crosses zero", () => {
    const { detail, compare } = makeTestReportPayload();
    compare.deltas.paired_ci_low = -1.5;
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    render(<App />);
    expect(screen.getByText("Strategy trade-offs")).toBeInTheDocument();
    expect(screen.getByText(/95% synthetic interval \[-1.50, \+91.20\]/)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Decision Brief" }), { button: 0 });
    expect(screen.getByTestId("headline-verdict")).toHaveTextContent("Inconclusive");
  });

  it("blocks meaningless decisions before setup and accepts corrected wording", () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: /Anthropic example/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Company" }), { target: { value: "Apple" } });
    fireEvent.click(screen.getByRole("option", { name: /Apple Inc\./i }));
    const decision = screen.getByRole("textbox", { name: "Decision" });
    const continueButton = screen.getByRole("button", { name: "Continue" });

    for (const invalid of ["askcndnbsdpkkvb", "asdf qwerty", "just some random text", "price price", "1234567 !!!"]) {
      fireEvent.change(decision, { target: { value: invalid } });
      fireEvent.click(continueButton);
      expect(screen.getByRole("alert")).toHaveTextContent("Please enter a meaningful decision");
      expect(decision).toHaveAttribute("aria-invalid", "true");
      expect(decision).toHaveFocus();
      expect(screen.queryByTestId("pulling-data-panel")).not.toBeInTheDocument();
    }

    fireEvent.change(decision, { target: { value: "Raise prices" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(continueButton);
    expect(screen.getByTestId("pulling-data-panel")).toBeInTheDocument();
  });

  it("opens saved reports without the removed tabs or market widgets", () => {
    const { detail, compare } = makeTestReportPayload();
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    const { container } = render(<App />);
    expect(screen.getByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.queryByRole("tab", { name: /Evidence Trail|Agent Trace|Market Intel/ })).not.toBeInTheDocument();
    expect(container.querySelector('iframe, script[src*="external-embedding"], img[src*="tradingview"]')).toBeNull();
  });

  it("waits for decision research and shows the selected logo and cited findings before analysis starts", async () => {
    let finishResearch!: (value: Response) => void;
    const reply = new Promise<Response>((resolve) => { finishResearch = resolve; });
    const send = vi.fn(() => reply);
    vi.stubGlobal("fetch", send);
    useMarketMirrorStore.getState().beginDataPull({
      companyName: "Apple Inc.", ticker: "AAPL", logoUrl: "https://s3-symbol-logo.tradingview.com/apple--big.svg",
      scenarioText: "Increase iPhone 18 Pro base price to $1500",
    });
    render(<App />);

    expect(screen.getByRole("img", { name: "Apple Inc. logo" })).toHaveAttribute("src", "https://s3-symbol-logo.tradingview.com/apple--big.svg");
    expect(screen.getByRole("progressbar", { name: "Fetching public sources" })).toBeInTheDocument();
    expect(screen.queryByTestId("lens-selector-panel")).not.toBeInTheDocument();
    await waitFor(() => expect(send).toHaveBeenCalledWith("/api/research-preview", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ company_name: "Apple Inc.", ticker: "AAPL", scenario_text: "Increase iPhone 18 Pro base price to $1500" }),
    })));
    finishResearch(Response.json({
      fetched_at: "2026-12-04T09:00:00Z", notes: [],
      financial_baseline: { current_price: 242.1, currency: "USD", exchange: "NASDAQ", prior_close_change: 1.2,
        data_citations: [{ url: "https://finance.yahoo.com/quote/AAPL" }] },
      company_overview: { title: "Apple Inc. — company overview", url: "https://en.wikipedia.org/wiki/Apple_Inc.", snippet: "Apple develops smartphones, computers, and related services." },
      product_sources: [{ title: "iPhone 18 Pro — Apple Store", url: "https://www.apple.com/shop/buy-iphone/iphone-18-pro", snippet: "Starts at $1,199.00 USD." }],
      sales_sources: [{ title: "iPhone category net sales", url: "https://www.apple.com/newsroom/", snippet: "Apple reports category sales, with no breakout by model." }],
      recent_news: [{ title: "Apple announces a new iPhone lineup", publisher: "Apple Newsroom", published_at: "2026-12-03T09:00:00Z", description: "Availability starts in the U.S. next week.", url: "https://www.apple.com/newsroom/" }],
    }));
    expect(await screen.findByRole("heading", { name: "What we found" })).toBeInTheDocument();
    expect(screen.getByText(/Starts at \$1,199\.00 USD/)).toBeInTheDocument();
    expect(screen.getByText(/Apple reports category sales/)).toBeInTheDocument();
    expect(screen.getByText("Apple develops smartphones, computers, and related services.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent news about this decision" })).toBeInTheDocument();
    expect(screen.getByText(/Availability starts in the U\.S\. next week/i)).toBeInTheDocument();
    expect(screen.queryByText("Increase iPhone 18 Pro base price to $1500")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source: iPhone category net sales/i })).toHaveAttribute("href", "https://www.apple.com/newsroom/");
    expect(screen.getByRole("link", { name: /Source: iPhone 18 Pro/i })).toHaveAttribute("href", "https://www.apple.com/shop/buy-iphone/iphone-18-pro");
    expect(screen.getByRole("link", { name: /Source: Apple Inc. .*company overview/i })).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Apple_Inc.");
    expect(screen.getByRole("link", { name: /Source: Apple announces/i })).toHaveAttribute("href", "https://www.apple.com/newsroom/");
    expect(screen.getByRole("link", { name: "Source: Share price and daily change" })).toHaveAttribute("href", "https://finance.yahoo.com/quote/AAPL");
    expect(screen.getByRole("link", { name: "Source: Listing exchange" })).toHaveAttribute("href", "https://finance.yahoo.com/quote/AAPL");
    expect(screen.queryByRole("navigation", { name: "Research pages" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Edit|New Analysis)$/i })).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Market Mirror home" }));
    expect(screen.getByRole("textbox", { name: "Decision" })).toHaveValue("Increase iPhone 18 Pro base price to $1500");
  });

  it("shows named competitors when there is no matching news", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      fetched_at: "2026-12-04T09:00:00Z", financial_baseline: null, notes: [], product_sources: [], sales_sources: [],
      recent_news: [], competitors: ["Apple Music", "YouTube Music"], competitor_source: "https://www.sec.gov/",
    })));
    useMarketMirrorStore.getState().beginDataPull({ companyName: "Spotify", ticker: null, logoUrl: null, scenarioText: "Increase Premium subscription prices" });
    render(<App />);
    expect(await screen.findByText(/Apple Music, YouTube Music/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Source: Competitors" })).toHaveAttribute("href", "https://www.sec.gov/");
    expect(screen.queryByText(/No recent news matched/)).not.toBeInTheDocument();
  });

  it("waits for the FastAPI health response instead of accepting the old Vercel response", async () => {
    const responses = [
      Response.json({ status: "ok", runtime: "vercel-serverless" }),
      new Response("Waking up", { status: 503 }),
      Response.json({ status: "ok", service: "market-mirror" }),
    ];
    const fetchHealth = vi.fn(async () => responses.shift());
    vi.stubGlobal("fetch", fetchHealth);
    const tick = vi.fn();
    expect(await waitForServerWakeup({ baseOverride: "https://test.example", maxWaitMs: 500, pollIntervalMs: 1, onTick: tick })).toEqual({ ready: true });
    expect(fetchHealth).toHaveBeenCalledTimes(3);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it.each([
    { title: "Investors vs Customers", mode: "dual", animation: "Comparing investor and customer reactions" },
    { title: "Only Customer Demand", mode: "customer", animation: "Testing customer demand" },
    { title: "Only Investor Sentiment", mode: "investor", animation: "Evaluating investor sentiment" },
  ])("starts $title directly and shows only the loading animation until the report", async ({ title, mode, animation }) => {
    const { detail, compare } = makeTestReportPayload();
    const send = vi.fn(async (url: string, _options?: RequestInit) => {
      if (url.endsWith("/health")) return Response.json({ status: "ok", service: "market-mirror" });
      if (url.endsWith("/compare")) return Response.json(compare);
      if (url.endsWith("/run-test")) return Response.json(detail);
      return Response.json({ run_id: "run-test", status: "running", stream_url: "/api/runs/run-test/stream" });
    });
    const listeners = new Map<string, (event: MessageEvent) => void | Promise<void>>();
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("EventSource", vi.fn(function () {
      return { addEventListener: (name: string, fn: (event: MessageEvent) => void) => listeners.set(name, fn), close: vi.fn() };
    }));
    useMarketMirrorStore.getState().beginDataPull({
      companyName: "Apple Inc.", ticker: "AAPL", logoUrl: "https://s3-symbol-logo.tradingview.com/apple--big.svg", scenarioText: "Introduce annual billing",
    });
    useMarketMirrorStore.getState().setSelectingLens();
    render(<App />);

    expect(screen.queryByRole("button", { name: "Backend & Keys" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Analyze now: ${title}` }));
    expect(screen.queryByText("Optional guardrail")).not.toBeInTheDocument();
    expect(await screen.findByTestId("working-analysis-panel")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: animation })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Apple Inc. logo" })).toHaveAttribute("src", "https://s3-symbol-logo.tradingview.com/apple--big.svg");
    expect(screen.getByText("Estimated time: 150–250 seconds. Keep this tab open.")).toBeInTheDocument();
    act(() => { listeners.get("agent_started")?.(new MessageEvent("agent_started", { data: '{"agent":"Researcher","round":0}' })); });
    expect(screen.getByRole("status")).toHaveTextContent("Researcher is running");
    act(() => { listeners.get("agent_finished")?.(new MessageEvent("agent_finished", { data: '{"agent":"Researcher","round":0}' })); });
    act(() => { listeners.get("agent_started")?.(new MessageEvent("agent_started", { data: '{"agent":"PersonaArchitect","round":0}' })); });
    expect(screen.getByRole("status")).toHaveTextContent("Persona Architect is running");
    act(() => { listeners.get("agent_started")?.(new MessageEvent("agent_started", { data: '{"agent":"Panels","round":0}' })); });
    expect(screen.getByRole("status")).toHaveTextContent("Panels are running");
    expect(screen.queryByRole("tablist", { name: "Report sections" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit and re-run" })).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledWith("/api/runs", expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"user_constraint":null'),
    }));
    const runCall = send.mock.calls.find(([url]) => url === "/api/runs");
    expect(JSON.parse(String(runCall?.[1]?.body)).mode).toBe(mode);

    await act(async () => listeners.get("complete")?.(new MessageEvent("complete", { data: "{}" })));
    expect(screen.getByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Decision Brief" }), { button: 0 });
    expect(await screen.findByTestId("verdict-panel")).toBeInTheDocument();
  });

  it("recovers a report after the stream drops without starting a second simulation", async () => {
    const { detail, compare } = makeTestReportPayload();
    const { run } = detail as { run: Record<string, unknown> };
    const post = vi.fn(() => Response.json({ run_id: String(run.id), status: "running" }));
    const listeners = new Map<string, (event: Event) => void>();
    const checks = [new Response("Temporary outage", { status: 503 }), Response.json({ ...detail, run: { ...run, status: "running" } }), Response.json(detail)];
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith("/health")) return Response.json({ status: "ok", service: "market-mirror" });
      if (url.endsWith("/api/runs") && options?.method === "POST") return post();
      if (url.endsWith("/compare")) return Response.json(compare);
      if (url.endsWith(`/api/runs/${run.id}`)) return checks.shift() ?? new Response("Unexpected check", { status: 500 });
      return Response.json([]);
    }));
    vi.stubGlobal("EventSource", vi.fn(function () {
      return { addEventListener: (name: string, listener: (event: Event) => void) => listeners.set(name, listener), close: vi.fn() };
    }));
    vi.useFakeTimers();
    try {
      render(<App />);
      await act(async () => runLiveSimulation({
        company_name: "TestCo", mode: "dual", scenario_text: "Introduce annual billing", population_size: 16,
        max_rounds: 2, use_skeptic: true, blind_personas: true,
      }));
      await act(async () => { listeners.get("error")?.(new Event("error")); });
      expect(screen.getByRole("status")).toHaveTextContent("Checking your run");
      expect(screen.queryByTestId("run-failure-panel")).not.toBeInTheDocument();

      await act(async () => { await vi.advanceTimersByTimeAsync(4_000); });
      expect(screen.getByTestId("working-analysis-panel")).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(4_000); });
      expect(screen.getByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
      expect(post).toHaveBeenCalledTimes(1);
      expect(window.sessionStorage.getItem("market_mirror_pending_run")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders 16 scoped persona opinions when the detail request fails but comparison is ready", async () => {
    const { detail, compare } = makeTestReportPayload();
    const seeds = detail.personas as Persona[];
    const personas = Array.from({ length: 16 }, (_, index) => ({ ...seeds[index % 2], id: `p${index}`, name: `Persona ${index + 1}` }));
    const makeReactions = (prefix: string, negativeScore: number) => personas.map((persona, index) => ({
      persona_id: persona.id, panel_type: persona.panel_type, sentiment_score: [negativeScore, 0, 0.5][index % 3],
      sentiment_label: ["negative", "neutral", "positive"][index % 3], reasoning: `${prefix} opinion ${index + 1}`,
    }));
    const handlers = new Map<string, (event: MessageEvent) => void | Promise<void>>();
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith("/health")) return Response.json({ status: "ok", service: "market-mirror" });
      if (url.endsWith("/api/runs") && options?.method === "POST") return Response.json({ run_id: "full-stream", status: "running" });
      if (url.endsWith("/compare")) return Response.json(compare);
      return new Response("Temporary outage", { status: 503 });
    }));
    vi.stubGlobal("EventSource", vi.fn(function () {
      return { addEventListener: (name: string, callback: (event: MessageEvent) => void | Promise<void>) => handlers.set(name, callback), close: vi.fn() };
    }));
    render(<App />);
    await act(async () => runLiveSimulation({
      company_name: "TestCo", mode: "dual", scenario_text: "Raise subscription prices", population_size: 16,
      max_rounds: 2, use_skeptic: true, blind_personas: true,
    }));
    await act(async () => handlers.get("complete")?.(new MessageEvent("complete", { data: JSON.stringify({
      winner: compare.winner, all_variants: detail.strategies, personas,
      reactions_by_strategy: { [compare.round_0.id]: makeReactions("Original", -0.65), [compare.winner.id]: makeReactions("Revision", -0.25) },
    }) })));
    const roster = screen.getByRole("region", { name: "Simulated personas · 16" });
    expect(within(roster).getAllByRole("listitem")).toHaveLength(16);
    expect(within(roster).getByText(/Original opinion 16/).closest("li")).toHaveTextContent("Sentiment score: -0.65");
    expect(screen.getByText("Paired lift")).toBeInTheDocument();
    expect(screen.getByText("Constraint and audit")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Selected revision" }));
    expect(within(roster).getByText(/Revision opinion 16/).closest("li")).toHaveTextContent("Sentiment score: -0.25");
    expect(within(roster).queryByText(/Original opinion/)).not.toBeInTheDocument();
  });

  it("keeps the comparison loading through timeouts and retries the same run without a verdict", async () => {
    const { detail, compare } = makeTestReportPayload();
    const runId = (detail.run as { id: string }).id;
    const post = vi.fn(() => Response.json({ run_id: runId, status: "running" }));
    const requests: AbortSignal[] = [];
    const handlers = new Map<string, (event: MessageEvent) => void | Promise<void>>();
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => {
      if (url.endsWith("/health")) return Response.json({ status: "ok", service: "market-mirror" });
      if (options?.method === "POST") return post();
      if (!url.endsWith("/compare")) return Response.json(detail);
      const signal = options!.signal!;
      requests.push(signal);
      if (requests.length === 4) return Response.json(compare);
      return new Promise<Response>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    }));
    vi.stubGlobal("EventSource", vi.fn(function () {
      return { addEventListener: (name: string, callback: (event: MessageEvent) => void | Promise<void>) => handlers.set(name, callback), close: vi.fn() };
    }));
    vi.useFakeTimers();
    try {
      render(<App />);
      await act(async () => runLiveSimulation({
        company_name: "TestCo", mode: "dual", scenario_text: "Raise subscription prices", population_size: 16,
        max_rounds: 2, use_skeptic: true, blind_personas: true,
      }));
      await act(async () => {
        void handlers.get("complete")?.(new MessageEvent("complete", { data: JSON.stringify({
          winner: compare.winner, all_variants: detail.strategies,
        }) }));
      });

      expect(screen.getByRole("status")).toHaveTextContent("Building the comparison. This can take up to 30 seconds.");
      expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
      expect(requests).toHaveLength(1);
      await act(async () => vi.advanceTimersByTimeAsync(89_999));
      expect(requests[0].aborted).toBe(false);
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(requests[0].aborted).toBe(true);
      expect(requests).toHaveLength(1);
      expect(screen.getByRole("status")).toHaveTextContent("Building the comparison.");
      expect(screen.queryByRole("tablist", { name: "Report sections" })).not.toBeInTheDocument();
      expect(screen.queryByTestId("headline-verdict")).not.toBeInTheDocument();
      expect(screen.queryByText("This run has no suggested pilot.")).not.toBeInTheDocument();
      await act(async () => vi.advanceTimersByTimeAsync(1_000));
      expect(requests).toHaveLength(2);
      await act(async () => vi.advanceTimersByTimeAsync(91_999));
      expect(requests).toHaveLength(2);
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(requests).toHaveLength(3);
      await act(async () => vi.advanceTimersByTimeAsync(90_000));
      expect(screen.getByRole("status")).toHaveTextContent("Building the comparison.");
      expect(screen.queryByText("How the scores changed")).not.toBeInTheDocument();
      expect(screen.queryByTestId("headline-verdict")).not.toBeInTheDocument();
      expect(window.sessionStorage.getItem("market_mirror_pending_run")).toContain(runId);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Retry" })); });
      expect(requests).toHaveLength(4);
      expect(post).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
      expect(window.sessionStorage.getItem("market_mirror_pending_run")).toBeNull();
    } finally {
      cancelActiveRunConnection();
      vi.useRealTimers();
    }
  });

  it("restores a pending report on page reload by checking the original run", async () => {
    const { detail, compare } = makeTestReportPayload();
    const { run } = detail as { run: Record<string, unknown> };
    window.sessionStorage.setItem("market_mirror_pending_run", JSON.stringify({ runId: run.id, backend: "" }));
    const read = vi.fn(async (url: string) => Response.json(url.endsWith("/compare") ? compare : detail));
    vi.stubGlobal("fetch", read);

    render(<App />);
    expect(await screen.findByRole("tab", { name: "Strategy Comparison" })).toHaveAttribute("aria-selected", "true");
    expect(read.mock.calls.map(([url]) => url)).toEqual([`/api/runs/${run.id}`, `/api/runs/${run.id}/compare`]);
    expect(window.sessionStorage.getItem("market_mirror_pending_run")).toBeNull();
  });

  it("shows the wake-up state after a cold response and starts the run once FastAPI is ready", async () => {
    const base = "https://test.example";
    setApiBase(base);
    const responses = [
      new Response("Waking up", { status: 503 }),
      Response.json({ status: "ok", service: "market-mirror" }),
      Response.json({ run_id: "warmed-run", status: "running", stream_url: "/api/runs/warmed-run/stream" }),
    ];
    const fetchBackend = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) =>
      url.startsWith(`${base}/`) ? responses.shift() ?? new Response(null, { status: 500 }) : Response.json([]),
    );
    const analysisCalls = () => fetchBackend.mock.calls.filter(([url]) => url.startsWith(`${base}/`));
    const FakeEventSource = vi.fn(function (url: string) {
      return { url, addEventListener: vi.fn(), close: vi.fn() };
    });
    vi.stubGlobal("fetch", fetchBackend);
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.useFakeTimers();

    try {
      render(<App />);
      let pending: Promise<void> | undefined;
      await act(async () => {
        pending = runLiveSimulation({
          company_name: "Anthropic", ticker: "ANT", mode: "dual",
          scenario_text: "Hypothetically raise Claude Pro from $20 to $35 and reserve Opus for Enterprise.",
          user_constraint: "Keep the free tier available.", population_size: 16, max_rounds: 2,
          use_skeptic: true, blind_personas: true,
        });
      });
      expect(screen.getByTestId("waking-server-panel")).toBeInTheDocument();
      expect(analysisCalls()).toHaveLength(1);
      expect(FakeEventSource).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
        await pending;
      });

      expect(analysisCalls().map(([url, init]) => [url, init?.method ?? "GET"])).toEqual([
        [`${base}/api/health`, "GET"], [`${base}/api/health`, "GET"], [`${base}/api/runs`, "POST"],
      ]);
      expect(FakeEventSource).toHaveBeenCalledWith(`${base}/api/runs/warmed-run/stream`);
      expect(screen.getByTestId("working-analysis-panel")).toBeInTheDocument();
      expect(screen.queryByTestId("waking-server-panel")).not.toBeInTheDocument();
      expect(screen.queryByTestId("run-failure-panel")).not.toBeInTheDocument();
    } finally {
      cancelActiveRunConnection();
      vi.useRealTimers();
    }
  });

  it("shows score movement alongside trade-offs and the selected decision's recorded opinions", () => {
    const { detail, compare } = makeTestReportPayload();
    compare.pilot_plan = {
      strategy_label: compare.winner.label, cohort: "Existing customers on the Starter plan",
      metrics: ["14-day retention", "Upgrade rate", "Contribution margin"],
      stop_rule: "Pause if retention falls by 2 percentage points.", basis: null, sample_size: 8,
    };
    const personas = detail.personas as Persona[];
    const reactions = detail.reactions as PersonaReaction[];
    personas.push({ ...personas[0], id: "c2", name: "Cust 2" });
    detail.reactions = [
      { ...reactions[0], strategy_id: compare.winner.id },
      { ...reactions[1], strategy_id: compare.winner.id, sentiment_label: "negative", sentiment_score: -0.4, reasoning: "The revision could compress margins." },
      { ...reactions[0], strategy_id: compare.winner.id, persona_id: "c2", sentiment_label: "neutral", sentiment_score: 0, reasoning: "I would wait for more details." },
      { ...reactions[0], strategy_id: compare.round_0.id, reasoning: "Opinion about the original strategy only." },
    ];
    compare.winner.alignment!.investor_score = -24;
    useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
    render(<App />);
    expect(screen.getByRole("article", { name: "Wall Street" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Main Street" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /score changes from original to selected.*combined: -36\.0 to \+32\.4/i })).toBeInTheDocument();
    const graph = screen.getByRole("region", { name: "How the scores changed" });
    const tradeOffs = screen.getByRole("region", { name: "Strategy trade-offs" });
    const roster = screen.getByRole("region", { name: "Simulated personas · 1 of 3" });
    expect(graph.parentElement).toContainElement(tradeOffs);
    expect(within(roster).getByText("Cust 1")).toBeInTheDocument();
    expect(within(roster).queryByText("Inv 1")).not.toBeInTheDocument();
    expect(within(graph).getByText("+68.4 pts change")).toBeInTheDocument();
    expect(within(graph).getByText("-44.0 pts change")).toBeInTheDocument();
    expect(within(graph).getByText("-24.0")).toHaveStyle({ color: "rgb(253, 164, 175)" });
    expect(within(roster).getAllByRole("listitem")).toHaveLength(1);
    expect(within(roster).getByText(/original strategy only/)).toBeInTheDocument();
    expect(screen.getByText("Paired lift")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Selected revision" }));
    expect(roster).toHaveAccessibleName("Simulated personas · 3");
    const positive = within(roster).getByText("Positive").closest("li");
    expect(positive).toHaveTextContent("Sentiment score: +0.55");
    expect(positive).toHaveTextContent("Grandfathering preserves loyalty.");
    const negative = within(roster).getByText("Negative").closest("li");
    expect(negative).toHaveTextContent("Sentiment score: -0.40");
    expect(negative).toHaveTextContent("The revision could compress margins.");
    const neutral = within(roster).getByText("Neutral").closest("li");
    expect(neutral).toHaveTextContent("Sentiment score: 0.00");
    expect(neutral).toHaveTextContent("I would wait for more details.");
    expect(within(roster).queryByText(/original strategy only/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pilot plan|Segments and reactions|Key Reaction Themes/i)).not.toBeInTheDocument();
  });
});
