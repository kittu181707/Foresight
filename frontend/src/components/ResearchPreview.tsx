import { RefreshCw } from "lucide-react";
import type { Citation, DecisionResearchPreview } from "../types/api";

function Finding({ citation, category }: { citation: Citation; category: string }) {
  const label = citation.title.includes(" — ") ? citation.title.split(" — ")[0] : category;
  return (
    <p className="setup-finding">
      <strong className="font-semibold text-white">{label}.</strong> {citation.snippet}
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
  const overview = preview?.company_overview;
  const news = preview?.recent_news ?? [];
  const competitors = preview?.competitors ?? [];
  const hasFindings = featuredPrices.length > 0 || Boolean(sales) || Boolean(overview) || news.length > 0 || competitors.length > 0;

  return (
    <section aria-labelledby="research-preview-heading" className="finova-card setup-evidence rounded-2xl">
      <div className="flex items-center justify-between gap-2">
        <h3 id="research-preview-heading" className="font-editorial text-xl font-semibold text-white">What we found</h3>
        {error && <button type="button" onClick={onRetry} className="review-action"><RefreshCw aria-hidden="true" size={14} /> Retry research</button>}
      </div>
      <div className="setup-evidence-content" aria-live="polite" tabIndex={0}>
        {error ? <p role="status" className="setup-finding text-amber-200">{error}</p> : (
          <>
            {overview && <p className="setup-finding">{overview.snippet}</p>}
            {featuredPrices.map((citation) => <Finding key={`${citation.url}:${citation.title}`} citation={citation} category="Pricing" />)}
            {sales && <Finding citation={sales} category="Sales and demand" />}
            {news.length > 0 && (
              <section aria-labelledby="recent-news-heading" className="mt-3 border-t border-white/10 pt-3">
                <h4 id="recent-news-heading" className="mb-2 text-sm font-semibold text-white">Recent news about this decision</h4>
                <ul className="space-y-3">
                  {news.map((item) => (
                    <li key={item.url}>
                      <p className="text-[11px] font-medium text-zinc-400">
                        {item.publisher} · <time dateTime={item.published_at}>{new Date(item.published_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</time>
                      </p>
                      <p className="setup-finding">
                        <strong className="font-semibold text-white">{item.title}</strong>
                        {item.description && <> — {item.description}</>}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {preview && !news.length && (competitors.length > 0 ? (
              <p className="setup-finding mt-2">
                <strong className="text-white">Competitors.</strong> {competitors.join(", ")}.
                {preview.competitor_source && <a href={preview.competitor_source} target="_blank" rel="noreferrer" className="ml-2 text-xs text-zinc-400 underline underline-offset-2">Source</a>}
              </p>
            ) : <p className="mt-2 text-xs text-zinc-400">No recent news or named competitors were found for this decision.</p>)}
            {!hasFindings && <p className="setup-finding">No detailed public pricing or sales figures were available for this decision.</p>}
          </>
        )}
      </div>
    </section>
  );
}
