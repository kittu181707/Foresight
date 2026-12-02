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

  it("renders Setup screen leading with startup pricing & zero-token sandbox CTA", () => {
    render(<App />);
    expect(
      screen.getByText(/Stress-test pricing & packaging changes against Main Street and Wall Street/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/startup founders and product leaders/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Run Zero-Token Sandbox/i })).toBeInTheDocument();
  });

  it("runs zero-token sandbox end-to-end and populates Agent Activity, Intel, Panels, Metrics, and Compare tabs", async () => {
    render(<App />);

    // Select ANT short-history preset
    fireEvent.click(screen.getByText(/Antalpha \(ANT\)/i));
    fireEvent.click(screen.getByRole("button", { name: /Run Zero-Token Sandbox/i }));

    // Should enter Dashboard with honest simulation + investment disclaimers
    await waitFor(() => {
      expect(screen.getByText(/Synthetic Simulation/i)).toBeInTheDocument();
      expect(screen.getByText(/Not investment advice/i)).toBeInTheDocument();
    });

    // Wait for sandbox simulation to complete
    await waitFor(
      () => {
        expect(screen.getByText(/Simulation Complete|Sandbox Run Complete/i)).toBeInTheDocument();
      },
      { timeout: 6000 }
    );

    // Switch through tabs and verify real rendered data
    fireEvent.click(screen.getByRole("button", { name: /Intel & TradingView/i }));
    expect(screen.getByText(/Short-History Ticker Guard/i)).toBeInTheDocument();
    expect(screen.getByText(/TradingView Live Chart/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Customer & Investor Panels/i }));
    expect(screen.getAllByText(/gross_margin=0\.72/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Metrics & Clusters/i }));
    expect(screen.getByText(/Customer NPS-Style/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Alignment & Compare/i }));
    expect(screen.getByText(/Paired Alignment Delta/i)).toBeInTheDocument();
    expect(screen.getByText(/Winner Confirmation Pass/i)).toBeInTheDocument();
  });

  it("keeps BYOK keys in session memory only and opens History drawer", () => {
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
  });
});
