import { ExternalLink, RefreshCw } from "lucide-react";
import type { Citation, DecisionResearchPreview } from "../types/api";

function Finding({ citation, category }: { citation: Citation; category: string }) {
  const label = citation.title.includes(" — ") ? citation.title.split(" — ")[0] : category;
  return (
    <p className="setup-finding">
      <strong className="font-semibold text-white">{label}.</strong> {citation.snippet}
      <a href={citation.url} aria-label={`Source: ${citation.title}`} target="_blank" rel="noreferrer"
        className="ml-2 inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium text-zinc-400 underline decoration-white/30 underline-offset-2 hover:text-white">
        Source <ExternalLink aria-hidden="true" size={11} />
      </a>
    </p>
  );
}

function withExcerpts(citations: Citation[]): Citation[] {
  return citations.filter(({ snippet }) => snippet.trim() && !snippet.startsWith("Published headline"));
}

export function ResearchPreview({ preview, error, onRetry }: {
  preview: DecisionResearchPreview | null;
  error: string;
  onRetry: () => void;
}) {
  const pricing = withExcerpts(preview?.product_sources ?? []);
  // Show the two comparable models when the same official source lists both.
  const featuredPrices = pricing.filter(({ url }) => url === pricing[0]?.url).slice(0, 2);
  const [sales] = withExcerpts(preview?.sales_sources ?? []);
  const hasFindings = featuredPrices.length > 0 || Boolean(sales);

  return (
    <section aria-labelledby="research-preview-heading" className="finova-card setup-evidence rounded-2xl">
      <div className="flex items-center justify-between gap-2">
        <h3 id="research-preview-heading" className="font-editorial text-xl font-semibold text-white">What we found</h3>
        {error && <button type="button" onClick={onRetry} className="review-action"><RefreshCw aria-hidden="true" size={14} /> Retry research</button>}
      </div>
      <div className="setup-evidence-content" aria-live="polite" tabIndex={0}>
        {error ? <p role="status" className="setup-finding text-amber-200">{error}</p> : (
          <>
            {featuredPrices.map((citation) => <Finding key={`${citation.url}:${citation.title}`} citation={citation} category="Pricing" />)}
            {sales && <Finding citation={sales} category="Sales and demand" />}
            {!hasFindings && <p className="setup-finding">No detailed public pricing or sales figures were available for this decision.</p>}
          </>
        )}
      </div>
    </section>
  );
}
