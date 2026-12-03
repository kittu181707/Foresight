import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

describe("Market Mirror Frontend", () => {
  beforeEach(() => {
    useMarketMirrorStore.getState().resetToLanding();
    useMarketMirrorStore.getState().setDraftTarget("DevFlow Cloud", "DDOG", "saas-pricing");
    useMarketMirrorStore.getState().setEngineMode("sandbox");
    useMarketMirrorStore.getState().setBYOKKeys("", "");
  });

  it("renders Screen 1 Landing and transitions into Screen 2 Setup with company & preset hand-off", () => {
    render(<App />);
    expect(screen.getByText(/Step 01 of 03/i)).toBeInTheDocument();
    expect(screen.getByText(/Stress-test pricing & packaging/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Anthropic \(ANT\)/i));
    expect(screen.getByText(/Step 02 of 03/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue("Anthropic")).toBeInTheDocument();
    expect(screen.getByDisplayValue("ANT")).toBeInTheDocument();
  });

  it("runs zero-token sandbox through Screen 1 -> Screen 2 -> Screen 3 across all 6 Oracus-structured tabs and shows persistent sandbox banner", async () => {
    render(<App />);

    // Screen 1 -> Screen 2 via Anthropic (ANT) preset
    fireEvent.click(screen.getByText(/Anthropic \(ANT\)/i));
    fireEvent.click(screen.getByRole("button", { name: /Run Zero-Token Sandbox/i }));

    await waitFor(() => {
      expect(screen.getByText(/Synthetic Simulation/i)).toBeInTheDocument();
      expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    });

    await waitFor(
      () => {
        expect(screen.getByRole("button", { name: /View Strategic Playbook/i })).toBeInTheDocument();
      },
      { timeout: 6000 }
    );

    // Tab 1: Company Intel (TradingView Logo + Technicals Gauge + Grounded Baseline)
    expect(screen.getByText(/TradingView Symbol Identity & Logo/i)).toBeInTheDocument();
    expect(screen.getByText(/TradingView Technicals Gauge/i)).toBeInTheDocument();
    expect(screen.getByText(/Short-History Ticker Guard/i)).toBeInTheDocument();

    // Tab 2: Market Landscape (Blind Archetypes + Competitors)
    fireEvent.click(screen.getByRole("button", { name: /^Market Landscape$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/Blind Persona Landscape/i)).toBeInTheDocument();
    expect(screen.getByText(/Competitive Alternatives Considered/i)).toBeInTheDocument();

    // Tab 3: Focus Group (Customer & Investor Panels)
    fireEvent.click(screen.getByRole("button", { name: /^Focus Group$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getAllByText(/gross_margin=0\.72/i).length).toBeGreaterThan(0);

    // Tab 4: Simulation Results (KPIs, Chart, Segment Breakdown)
    fireEvent.click(screen.getByRole("button", { name: /^Simulation Results$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/Customer NPS-Style/i)).toBeInTheDocument();
    expect(screen.getByText(/Segment-by-Segment Breakdown/i)).toBeInTheDocument();

    // Tab 5: Deep Analysis (K-Means Clusters + Live Pipeline & Trace)
    fireEvent.click(screen.getByRole("button", { name: /^Deep Analysis$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/K-Means Theme Clusters & Representative Voices/i)).toBeInTheDocument();
    expect(screen.getByText(/Multi-Agent & Skeptic Audit Timeline/i)).toBeInTheDocument();

    // Tab 6: Strategic Playbook (VerdictPanel, Paired Delta, Confirmation, Quadrant, Re-Simulate)
    fireEvent.click(screen.getByRole("button", { name: /^Strategic Playbook$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByTestId("verdict-panel")).toBeInTheDocument();
    expect(screen.getByText(/Paired Alignment Delta/i)).toBeInTheDocument();
    expect(screen.getByText(/Winner Confirmation Pass/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Re-Simulate Winner/i })).toBeInTheDocument();
  });

  it("does NOT render the sandbox banner for a live run", () => {
    const store = useMarketMirrorStore.getState();
    store.setEngineMode("live");
    store.startNewRunState({
      runId: "live-uuid-1234",
      mode: "dual",
      companyName: "Anthropic",
      ticker: "ANT",
      scenarioText: "Live enterprise seat pricing evaluation",
      userConstraint: "",
    });
    render(<App />);
    expect(screen.queryByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).not.toBeInTheDocument();
  });

  it("keeps BYOK keys (including 3rd OpenAI-compat key) in session memory only and opens History drawer with quick sandbox presets", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /BYOK/i }));
    const geminiInput = screen.getByPlaceholderText("AIza...");
    const groqInput = screen.getByPlaceholderText("gsk_...");
    const compatInput = screen.getByPlaceholderText("sk-...");
    fireEvent.change(geminiInput, { target: { value: "AIzaSessionOnlyKey123" } });
    fireEvent.change(groqInput, { target: { value: "gsk_SessionOnlyKey123" } });
    fireEvent.change(compatInput, { target: { value: "sk-SessionOnlyCompatKey123" } });
    fireEvent.click(screen.getByRole("button", { name: /Save to Memory/i }));

    expect(screen.getByRole("button", { name: /BYOK \(3\/3\)/i })).toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: /^History$/i }));
    expect(screen.getByText(/Simulation History/i)).toBeInTheDocument();
    expect(screen.getByText(/Quick Sandbox Samples/i)).toBeInTheDocument();
  });

  describe("real pre-recorded runs (no backend)", () => {
    const files = import.meta.glob("../../public/prebaked/*.json", { eager: true, import: "default" }) as Record<string, any>;
    const index = (files["../../public/prebaked/index.json"] || []) as Array<{ id: string }>;
    const byId = (id: string) => files[`../../public/prebaked/${id}.json`] as { detail: any; compare: any };
    const antId = index.find((e: any) => e.ticker === "ANT")?.id as string;

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("ships at least one real run with a reliability assessment", () => {
      expect(index.length).toBeGreaterThanOrEqual(1);
      expect(antId).toBeTruthy();
      expect(byId(antId).compare.verdict_reliability.status).toMatch(/confirmed|unconfirmed|inconclusive/);
    });

    it("loads a real run from static JSON while in sandbox mode without calling it SAMPLE DATA", async () => {
      vi.stubGlobal("fetch", async (url: string) => {
        const u = String(url);
        const body = u.endsWith("/prebaked/index.json") ? index : byId(decodeURIComponent(u.split("/prebaked/")[1].replace(".json", "")));
        return { ok: true, status: 200, json: async () => body } as Response;
      });
      render(<App />);
      const section = await screen.findByTestId("example-runs");
      const exampleButton = within(section).getAllByRole("button").find((b) => /Anthropic/i.test(b.textContent || ""))!;
      fireEvent.click(exampleButton);

      await waitFor(() => expect(screen.getByTestId("verdict-panel")).toBeInTheDocument());
      expect(screen.getByTestId("prebaked-banner")).toBeInTheDocument();
      expect(screen.queryByTestId("sandbox-banner")).not.toBeInTheDocument();
      expect(screen.getByText(/Hypothetical scenario/i)).toBeInTheDocument();
    });

    it("shows Inconclusive (not the model verdict) when the confirmation re-run fails", () => {
      const { detail, compare } = byId(antId);
      const failed = JSON.parse(JSON.stringify(compare));
      failed.confirmation = { ...failed.confirmation, confirmed: false };
      failed.verdict_reliability = undefined; // force client-side assessment
      useMarketMirrorStore.getState().hydrateLoadedRun(detail, failed);
      render(<App />);
      expect(screen.getByTestId("headline-verdict")).toHaveTextContent(/Inconclusive/i);
      expect(screen.getByTestId("reliability-chip")).toHaveTextContent(/Inconclusive/i);
    });

    it("re-ranks the pick by objective without a new simulation", () => {
      const { detail, compare } = byId(antId);
      useMarketMirrorStore.getState().hydrateLoadedRun(detail, compare);
      render(<App />);
      const eligible = (detail.strategies as any[]).filter(
        (v) => v.alignment?.customer_score != null && v.alignment?.investor_score != null && v.constraint_status !== "violated"
      );
      const bestCustomer = [...eligible].sort((a, b) => b.alignment.customer_score - a.alignment.customer_score)[0];
      const bestInvestor = [...eligible].sort((a, b) => b.alignment.investor_score - a.alignment.investor_score)[0];

      fireEvent.click(screen.getByRole("button", { name: /Retention \(Main Street\)/i }));
      expect(screen.getByTestId("objective-pick")).toHaveTextContent(bestCustomer.label);
      fireEvent.click(screen.getByRole("button", { name: /Margin \(Wall Street\)/i }));
      expect(screen.getByTestId("objective-pick")).toHaveTextContent(bestInvestor.label);
    });
  });
});
