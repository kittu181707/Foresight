import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Building2, Search, X } from "lucide-react";
import { listingKey, listingTicker, normalizeSymbolQuery, rankSymbolMatches } from "../../shared/companySymbols.js";
import { searchSymbols } from "../api/client";
import type { SymbolMatch } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";

interface CompanySymbolInputProps {
  id?: string;
  label: string;
  companyName: string;
  ticker: string;
  logoUrl?: string;
  onChange: (companyName: string, ticker: string, logoUrl?: string) => void;
  required?: boolean;
}

export function CompanySymbolInput({
  id = "companySymbolInput",
  label,
  companyName,
  ticker,
  logoUrl = "",
  onChange,
  required = true,
}: CompanySymbolInputProps) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [liveResults, setLiveResults] = useState<{ query: string; matches: SymbolMatch[] } | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuPlacement, setMenuPlacement] = useState({ above: false, maxHeight: 280 });
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const query = normalizeSymbolQuery(companyName);
  const showSuggestions = open && !ticker && !!query;
  const settled = liveResults?.query === query;
  const matches = showSuggestions ? rankSymbolMatches(query, settled ? liveResults.matches : []) : [];
  const highlightedMatch = matches[highlightIdx] ?? matches[0];
  const listId = `${id}-suggestions`;
  const optionId = (match: SymbolMatch) => `${listId}-${listingKey(match)}`;

  useLayoutEffect(() => {
    if (!showSuggestions) return;

    function placeMenu() {
      const anchor = anchorRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const spaceBelow = viewportTop + viewportHeight - anchor.bottom - 14;
      const spaceAbove = anchor.top - viewportTop - 14;
      const above = spaceBelow < 200 && spaceAbove > spaceBelow;
      setMenuPlacement({ above, maxHeight: Math.max(0, Math.min(280, above ? spaceAbove : spaceBelow)) });
    }

    const viewport = window.visualViewport;
    placeMenu();
    window.addEventListener("resize", placeMenu);
    viewport?.addEventListener("resize", placeMenu);
    viewport?.addEventListener("scroll", placeMenu);
    return () => {
      window.removeEventListener("resize", placeMenu);
      viewport?.removeEventListener("resize", placeMenu);
      viewport?.removeEventListener("scroll", placeMenu);
    };
  }, [showSuggestions]);

  useEffect(() => {
    if (!showSuggestions) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const results = await searchSymbols(query, controller.signal);
      if (!controller.signal.aborted) {
        setLiveResults({ query, matches: results });
      }
    }, 100);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, showSuggestions]);

  const selectMatch = (m: SymbolMatch) => {
    onChange(m.name, listingTicker(m), m.logo_url || "");
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && showSuggestions) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown" && !open && query && !ticker) {
      e.preventDefault();
      setOpen(true);
    } else if (highlightedMatch && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const nextIndex = (matches.indexOf(highlightedMatch) + delta + matches.length) % matches.length;
      setHighlightIdx(nextIndex);
      const option = listRef.current?.children[nextIndex];
      option?.scrollIntoView?.({ block: "nearest" });
    } else if (e.key === "Enter" && highlightedMatch) {
      e.preventDefault();
      selectMatch(highlightedMatch);
    }
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="landing-field-label">
        {label}
      </label>

      <div ref={anchorRef} className="landing-field relative flex items-center">
        <Search aria-hidden="true" className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-indigo-300/75" />
        <div className="relative min-w-0 flex-1">
          {!companyName && focused && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center px-3 text-sm text-zinc-500"
            >
              <span className="animate-caret-blink mr-1 inline-block h-4 w-[1.5px] bg-white" />
              <span>Company name or ticker</span>
            </div>
          )}
          <input
            id={id}
            required={required}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showSuggestions}
            aria-controls={showSuggestions ? listId : undefined}
            aria-activedescendant={highlightedMatch ? optionId(highlightedMatch) : undefined}
            value={companyName}
            onFocus={() => {
              setFocused(true);
              if (query && !ticker) setOpen(true);
            }}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const val = e.target.value;
              onChange(val, "", "");
              setHighlightIdx(0);
              setOpen(val.trim().length >= 1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={focused ? "" : "e.g. Apple or Reliance"}
            className={`landing-company-control w-full bg-transparent px-3 text-white placeholder:text-zinc-500 focus:outline-none ${
              !companyName && focused ? "caret-transparent" : ""
            }`}
          />
        </div>
        {ticker && (
          <span
            data-testid="selected-symbol-badge"
            className="mr-2.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-zinc-900 py-0.5 pl-1 pr-2 font-mono text-[11px] font-semibold text-zinc-100"
          >
            <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="xs" />
            <span>{ticker}</span>
            <button
              type="button"
              aria-label="Clear selected symbol"
              onClick={() => onChange(companyName, "", "")}
              className="rounded-full p-0.5 text-zinc-400 hover:bg-white/15 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>

      {showSuggestions && (
        <div
          data-testid="symbol-dropdown"
          className={`landing-suggestions absolute inset-x-0 z-50 flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#141723] shadow-2xl ${menuPlacement.above ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
          style={{ maxHeight: menuPlacement.maxHeight }}
        >
          <div id={listId} ref={listRef} role="listbox" aria-label="Company listings" className="landing-suggestion-list divide-y divide-white/5">
            {matches.map((m, idx) => (
              <button
                key={`${m.symbol}-${m.exchange}`}
                id={optionId(m)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={m === highlightedMatch}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => selectMatch(m)}
                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                  m === highlightedMatch ? "bg-indigo-200/12" : "hover:bg-white/5"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CompanyLogo companyName={m.name} ticker={listingTicker(m)} logoUrl={m.logo_url} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-white">{m.name}</div>
                    <div className="mt-0.5 text-[10px] tracking-wide text-zinc-500 uppercase">
                      {m.exchange}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-950">
                  {m.symbol}
                </span>
              </button>
            ))}
          </div>

          {matches.length === 0 && (
            <div role="status" className="px-3.5 py-2.5 text-xs text-zinc-400">
              {settled ? "No listing found on NASDAQ, NYSE, NSE, or BSE." : "Searching listed companies…"}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onChange(companyName.trim(), "", "");
              setOpen(false);
            }}
            className="flex w-full shrink-0 items-center gap-2 border-t border-white/10 bg-black/70 px-3.5 py-2 text-left text-[11px] text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <span className="min-w-0 break-words">
              Continue with <strong className="text-zinc-200">&ldquo;{companyName.trim()}&rdquo;</strong> as unlisted company
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
