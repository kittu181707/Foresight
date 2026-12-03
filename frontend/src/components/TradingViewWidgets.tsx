import { useEffect, useRef, useState } from "react";

interface TradingViewProps {
  ticker: string | null;
}

function normalizeSymbol(ticker: string): string {
  const clean = ticker.trim().toUpperCase();
  if (clean.includes(":")) return clean;
  return clean;
}

/**
 * Compact TradingView header widget displaying company logo, live price, change %, and exchange badge.
 */
export function TradingViewSymbolInfoWidget({ ticker }: TradingViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !ticker) return;
    el.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget w-full";
    el.appendChild(widgetHost);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      symbol: normalizeSymbol(ticker),
      width: "100%",
      locale: "en",
      colorTheme: "dark",
      isTransparent: true,
      showSymbolLogo: true,
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
    };
  }, [ticker]);

  if (!ticker) {
    return (
      <div className="finova-card flex items-center justify-between rounded-2xl px-5 py-4 text-xs text-zinc-400">
        <span>Private / un-listed company — TradingView live ticker widgets activate when a public symbol (e.g., ANT, NFLX, DDOG) is supplied.</span>
      </div>
    );
  }

  return (
    <div className="finova-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-zinc-400">
        <span className="font-mono text-zinc-200">TradingView Symbol Identity &amp; Logo — {normalizeSymbol(ticker)}</span>
        <span>Market snapshot · Not investment advice</span>
      </div>
      <div ref={containerRef} className="tradingview-widget-container min-h-[160px] w-full bg-black" />
    </div>
  );
}

/**
 * Interactive TradingView Technicals speedometer gauge (Buy / Neutral / Sell across timeframes).
 */
export function TradingViewTechnicalsWidget({ ticker }: TradingViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !ticker) return;
    el.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget h-full w-full";
    el.appendChild(widgetHost);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      interval: "1D",
      width: "100%",
      isTransparent: true,
      height: 360,
      symbol: normalizeSymbol(ticker),
      showIntervalTabs: true,
      displayMode: "single",
      locale: "en",
      colorTheme: "dark",
      showSymbolLogo: true,
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
    };
  }, [ticker]);

  if (!ticker) return null;

  return (
    <div className="finova-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-zinc-400">
        <span className="font-mono text-zinc-200">TradingView Technicals Gauge — {normalizeSymbol(ticker)}</span>
        <span>Oscillators &amp; Moving Averages</span>
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[360px] w-full bg-black" />
    </div>
  );
}

/**
 * Compact interactive TradingView Mini Overview / Price & Profile switcher.
 */
export function TradingViewCompactOverviewWidget({ ticker }: TradingViewProps) {
  const [view, setView] = useState<"overview" | "financials">("overview");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !ticker) return;
    el.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget h-full w-full";
    el.appendChild(widgetHost);

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = true;

    if (view === "overview") {
      script.src = "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js";
      script.innerHTML = JSON.stringify({
        symbol: normalizeSymbol(ticker),
        width: "100%",
        height: 360,
        locale: "en",
        dateRange: "12M",
        colorTheme: "dark",
        isTransparent: true,
        autosize: true,
      });
    } else {
      script.src = "https://s3.tradingview.com/external-embedding/embed-widget-financials.js";
      script.innerHTML = JSON.stringify({
        isTransparent: true,
        largeChartUrl: "",
        displayMode: "regular",
        width: "100%",
        height: 360,
        colorTheme: "dark",
        symbol: normalizeSymbol(ticker),
        locale: "en",
      });
    }

    el.appendChild(script);
    return () => {
      el.innerHTML = "";
    };
  }, [ticker, view]);

  if (!ticker) return null;

  return (
    <div className="finova-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-zinc-400">
        <span className="font-mono text-zinc-200">
          {view === "overview" ? `Price Trend — ${normalizeSymbol(ticker)}` : `Fundamentals — ${normalizeSymbol(ticker)}`}
        </span>
        <div className="inline-flex rounded-full border border-white/15 bg-black p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => setView("overview")}
            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
              view === "overview" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            Trend
          </button>
          <button
            type="button"
            onClick={() => setView("financials")}
            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
              view === "financials" ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
          >
            Financials
          </button>
        </div>
      </div>
      <div ref={containerRef} className="tradingview-widget-container h-[360px] w-full bg-black" />
    </div>
  );
}
