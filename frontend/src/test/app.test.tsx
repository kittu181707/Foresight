import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

describe("Market Mirror Frontend", () => {
  beforeEach(() => {
    useMarketMirrorStore.getState().resetToSetup();
    useMarketMirrorStore.getState().setEngineMode("sandbox");
    useMarketMirrorStore.getState().setBYOKKeys("", "");
  });

  it("renders Finova-inspired Setup screen leading with startup pricing & zero-token sandbox CTA", () => {
    render(<App />);
    expect(screen.getByText(/Stress-test pricing & packaging/i)).toBeInTheDocument();
    expect(screen.getByText(/startup founders and product leaders/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Run Zero-Token Sandbox/i }).length).toBeGreaterThanOrEqual(1);
  });

  it("runs zero-token sandbox end-to-end and populates all 5 Finova-styled tabs including persistent sandbox banner", async () => {
    render(<App />);

    fireEvent.click(screen.getByText(/Anthropic \(ANT\)/i));
    fireEvent.click(screen.getAllByRole("button", { name: /Run Zero-Token Sandbox/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Synthetic Simulation/i)).toBeInTheDocument();
      expect(screen.getByText(/Not investment advice/i)).toBeInTheDocument();
      expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    });

    await waitFor(
      () => {
        expect(screen.getByRole("button", { name: /View Winning Verdict & Compare/i })).toBeInTheDocument();
      },
      { timeout: 6000 }
    );

    fireEvent.click(screen.getByRole("button", { name: /Intel & TradingView/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/Short-History Ticker Guard/i)).toBeInTheDocument();
    expect(screen.getByText(/TradingView Live Chart/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Customer & Investor Panels/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getAllByText(/gross_margin=0\.72/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Metrics & Clusters/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/Customer NPS-Style/i)).toBeInTheDocument();
    expect(screen.getByText(/Segment-by-Segment Breakdown/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Result$/i }));
    expect(screen.getByText(/SAMPLE DATA — zero-token sandbox, not a real simulation/i)).toBeInTheDocument();
    expect(screen.getByText(/Paired Alignment Delta/i)).toBeInTheDocument();
    expect(screen.getByText(/Winner Confirmation Pass/i)).toBeInTheDocument();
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

  it("keeps BYOK keys in session memory only and opens History drawer with quick sandbox presets", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /BYOK/i }));
    const geminiInput = screen.getByPlaceholderText("AIza...");
    const groqInput = screen.getByPlaceholderText("gsk_...");
    fireEvent.change(geminiInput, { target: { value: "AIzaSessionOnlyKey123" } });
    fireEvent.change(groqInput, { target: { value: "gsk_SessionOnlyKey123" } });
    fireEvent.click(screen.getByRole("button", { name: /Save to Memory/i }));

    expect(screen.getByRole("button", { name: /BYOK \(2\/2\)/i })).toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: /^History$/i }));
    expect(screen.getByText(/Simulation History/i)).toBeInTheDocument();
    expect(screen.getByText(/Quick Sandbox Samples/i)).toBeInTheDocument();
  });

  describe("real pre-recorded runs (no backend)", () => {
    // Real exported runs shipped in frontend/public/prebaked (derived from backend/data/prebaked_runs.db).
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
