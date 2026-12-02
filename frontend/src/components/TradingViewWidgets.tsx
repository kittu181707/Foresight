import { useEffect, useRef } from "react";

interface TradingViewProps {
  ticker: string | null;
}

function normalizeSymbol(ticker: string): string {
  const clean = ticker.trim().toUpperCase();
  if (clean.includes(":")) return clean;
  return clean;
}

export function TradingViewChartWidget({ ticker }: TradingViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !ticker) return;
    el.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget h-full w-full";
    el.appendChild(widgetHost);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: normalizeSymbol(ticker),
      interval: "D",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      allow_symbol_change: true,
      calendar: false,
      backgroundColor: "#000000",
      support_host: "https://www.tradingview.com",
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
    };
  }, [ticker]);

  if (!ticker) {
    return (
      <div className="finova-card flex h-72 items-center justify-center rounded-2xl p-6 text-center text-xs text-zinc-400">
        Private company or no ticker supplied — TradingView chart activates when testing a public ticker (e.g., NFLX, DDOG, ANT).
      </div>
    );
  }

  return (
    <div className="finova-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-zinc-400">
        <span className="font-mono text-zinc-200">TradingView Live Chart — {normalizeSymbol(ticker)}</span>
        <span>Not investment advice</span>
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[380px] w-full bg-black" />
    </div>
  );
}

export function TradingViewFinancialsWidget({ ticker }: TradingViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !ticker) return;
    el.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget h-full w-full";
    el.appendChild(widgetHost);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-financials.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      isTransparent: true,
      largeChartUrl: "",
      displayMode: "regular",
      width: "100%",
      height: 380,
      colorTheme: "dark",
      symbol: normalizeSymbol(ticker),
      locale: "en",
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
    };
  }, [ticker]);

  if (!ticker) return null;

  return (
    <div className="finova-card overflow-hidden rounded-2xl">
      <div className="border-b border-white/10 px-4 py-2.5 font-mono text-[11px] text-zinc-200">
        TradingView Fundamental Snapshot — {normalizeSymbol(ticker)}
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[380px] w-full bg-black" />
    </div>
  );
}
