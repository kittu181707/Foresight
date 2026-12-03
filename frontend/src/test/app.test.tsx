import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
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

    fireEvent.click(screen.getByRole("button", { name: /Alignment & Compare/i }));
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
});
