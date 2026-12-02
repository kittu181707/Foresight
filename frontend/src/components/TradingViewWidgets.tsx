import { useEffect, useRef } from "react";

interface TradingViewProps {
  ticker: string | null;
}

function normalizeSymbol(ticker: string): string {
  const clean = ticker.trim().toUpperCase();
  if (clean.includes(":")) return clean;
  // Default plain US tickers cleanly; TradingView resolves plain ticker symbols automatically too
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
      support_host: "https://www.tradingview.com",
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
    };
  }, [ticker]);

  if (!ticker) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-sm text-slate-400">
        Private company or no ticker supplied — TradingView chart is active when testing a public ticker (e.g., NFLX, DDOG, ANT).
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
        <span>TradingView Live Chart — {normalizeSymbol(ticker)}</span>
        <span>Not investment advice</span>
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[380px] w-full" />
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
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
        TradingView Fundamental Snapshot — {normalizeSymbol(ticker)}
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[380px] w-full" />
    </div>
  );
}
