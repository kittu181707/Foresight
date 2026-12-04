import { ExternalLink, RefreshCw } from "lucide-react";
import type { Citation, DecisionResearchPreview } from "../types/api";
import { FinancialFigures } from "./tabs/TabIntel";

function SourceList({ heading, citations }: { heading: string; citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <div className="mt-5">
      <h4 className="text-sm font-semibold text-zinc-100">{heading}</h4>
      <ul className="mt-1 divide-y divide-white/10">
        {citations.map((citation) => (
          <li key={`${citation.url}:${citation.title}`} className="py-3">
            <a href={citation.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-zinc-100 underline decoration-white/30 underline-offset-4 hover:text-white">
              {citation.title}<ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            </a>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">{citation.snippet}</p>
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
  return (
    <section aria-labelledby="research-preview-heading" className="border-b border-white/10 pb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="research-preview-heading" className="font-editorial text-2xl text-white">What we found</h3>
          {preview && <p className="mt-1 text-xs text-zinc-400"><time dateTime={preview.fetched_at}>{new Date(preview.fetched_at).toLocaleString()}</time> · Public sources</p>}
        </div>
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-zinc-200 hover:border-white/45">
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          {error ? "Retry research" : "Refresh research"}
        </button>
      </div>
      {error && <p role="status" className="mt-3 text-sm text-amber-200">{error}</p>}
      {preview && (
        <>
          <SourceList heading="Products and pricing" citations={preview.product_sources} />
          <SourceList heading="Sales and earnings" citations={preview.sales_sources} />
          {preview.financial_baseline && (
            <div className="mt-5">
              <h4 className="text-sm font-semibold text-zinc-100">Stock and company financials · Yahoo Finance</h4>
              <FinancialFigures baseline={preview.financial_baseline} />
              <p className="mt-2 text-xs text-zinc-400">Stock price is separate from product pricing.</p>
            </div>
          )}
          {preview.notes.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-400">
              {preview.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
