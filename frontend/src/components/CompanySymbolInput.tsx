import { useEffect, useRef, useState } from "react";
import { Building2, Search, X } from "lucide-react";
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
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<SymbolMatch[]>([]);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const q = companyName.trim();
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    if (!open || q.length < 1) {
      setMatches([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const results = await searchSymbols(q);
      if (!cancelled) {
        setMatches(results);
        setHighlightIdx(results.length > 0 ? 0 : -1);
        setLoading(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [companyName, open]);

  const selectMatch = (m: SymbolMatch) => {
    skipNextFetchRef.current = true;
    onChange(m.name, m.symbol, m.logo_url || "");
    setOpen(false);
    setMatches([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || matches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((idx) => (idx + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((idx) => (idx <= 0 ? matches.length - 1 : idx - 1));
    } else if (e.key === "Enter" && highlightIdx >= 0 && matches[highlightIdx]) {
      e.preventDefault();
      selectMatch(matches[highlightIdx]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-zinc-300">
        {label}
      </label>

      <div className="relative flex items-center rounded-xl border border-white/15 bg-black transition focus-within:border-white/45">
        <Search className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-zinc-500" />
        <div className="relative flex-1">
          {!companyName && focused && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center px-3 text-sm text-zinc-500"
            >
              <span className="animate-caret-blink mr-1 inline-block h-4 w-[1.5px] bg-white" />
              <span>Search NASDAQ or NYSE company</span>
            </div>
          )}
          <input
            id={id}
            required={required}
            autoComplete="off"
            value={companyName}
            onFocus={() => {
              setFocused(true);
              if (companyName.trim().length >= 1) setOpen(true);
            }}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const val = e.target.value;
              onChange(val, "", "");
              setOpen(val.trim().length >= 1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={focused ? "" : "Search NASDAQ or NYSE company"}
            className={`w-full bg-transparent px-3 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none ${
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

      {open && companyName.trim().length >= 1 && (
        <div
          role="listbox"
          data-testid="symbol-dropdown"
          className="absolute right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-white/15 bg-[#0a0a0d] shadow-2xl"
        >
          {loading && (
            <div className="px-3.5 py-2.5 text-xs text-zinc-400">Searching…</div>
          )}

          {!loading && matches.length > 0 && (
            <div className="divide-y divide-white/5">
              {matches.map((m, idx) => (
                <button
                  key={`${m.symbol}-${m.exchange}`}
                  type="button"
                  role="option"
                  aria-selected={idx === highlightIdx}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => selectMatch(m)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                    idx === highlightIdx ? "bg-white/10" : "hover:bg-white/5"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CompanyLogo companyName={m.name} ticker={m.symbol} logoUrl={m.logo_url} size="sm" />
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
          )}

          {!loading && matches.length === 0 && (
            <div className="px-3.5 py-2.5 text-xs text-zinc-400">
              No NASDAQ or NYSE listing found for &ldquo;{companyName.trim()}&rdquo;.
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onChange(companyName.trim(), "", "");
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 border-t border-white/10 bg-black/70 px-3.5 py-2 text-left text-[11px] text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <span>
              Continue with <strong className="text-zinc-200">&ldquo;{companyName.trim()}&rdquo;</strong> as unlisted company
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
