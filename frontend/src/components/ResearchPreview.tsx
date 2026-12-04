import { useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import type { Citation, DecisionResearchPreview } from "../types/api";
import { FinancialFigures } from "./tabs/TabIntel";

function SourceList({ heading, citations }: { heading: string; citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="text-xs font-semibold text-zinc-400">{heading}</h4>
      <ul className="mt-1 space-y-2">
        {citations.map((citation) => (
          <li key={`${citation.url}:${citation.title}`}>
            <a href={citation.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-100 underline decoration-white/30 underline-offset-4 hover:text-white">
              {citation.title}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            </a>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">{citation.snippet}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ResearchPreview({ preview, error, onRetry }: {
  preview: DecisionResearchPreview | null;
  error: string;
  onRetry: () => void;
}) {
  const [page, setPage] = useState(0);
  const sourcePages = preview ? Math.ceil(Math.max(preview.product_sources.length, preview.sales_sources.length) / 2) : 0;
  const pages = [];
  if (preview) {
    for (let index = 0; index < sourcePages; index += 1) {
      pages.push(
        <div key={`sources-${index}`} className="grid gap-3 sm:grid-cols-2 sm:gap-6">
          <SourceList heading="Products and pricing" citations={preview.product_sources.slice(index * 2, index * 2 + 2)} />
          <SourceList heading="Sales and earnings" citations={preview.sales_sources.slice(index * 2, index * 2 + 2)} />
        </div>,
      );
    }
    if (preview.financial_baseline?.current_price != null || preview.financial_baseline?.revenue_growth != null || preview.financial_baseline?.market_cap != null) {
      pages.push(
        <div key="financials">
          <h4 className="text-xs font-semibold text-zinc-400">Company financials · Yahoo Finance</h4>
          <FinancialFigures baseline={preview.financial_baseline} />
        </div>,
      );
    }
    if (preview.notes.length) {
      pages.push(
        <ul key="notes" className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-300">
          {preview.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>,
      );
    }
  }
  const currentPage = Math.max(0, Math.min(page, pages.length - 1));
  return (
    <section aria-labelledby="research-preview-heading" className="setup-evidence border-b border-white/10">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="research-preview-heading" className="font-editorial text-lg font-semibold text-white sm:text-xl">What we found</h3>
          {preview && <p className="text-[11px] text-zinc-500"><time dateTime={preview.fetched_at}>{new Date(preview.fetched_at).toLocaleString()}</time> · Public sources</p>}
        </div>
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-zinc-200 hover:border-white/45">
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          {error ? "Retry research" : "Refresh research"}
        </button>
      </div>
      <div className="setup-evidence-content" aria-live="polite" tabIndex={0}>
        {error ? <p role="status" className="text-xs text-amber-200">{error}</p> : pages[currentPage] ?? <p className="text-xs text-zinc-400">No relevant public figures were available.</p>}
      </div>
      {pages.length > 1 && (
        <nav aria-label="Research pages" className="flex items-center justify-between text-xs text-zinc-300">
          <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0} className="review-action disabled:opacity-40"><ChevronLeft aria-hidden="true" size={14} /> Previous</button>
          <span>Evidence {currentPage + 1} / {pages.length}</span>
          <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pages.length - 1} className="review-action disabled:opacity-40">Next <ChevronRight aria-hidden="true" size={14} /></button>
        </nav>
      )}
    </section>
  );
}
