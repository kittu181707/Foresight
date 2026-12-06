import { ExternalLink, RefreshCw } from "lucide-react";
import type { Citation, DecisionResearchPreview } from "../types/api";
import { plainReportText } from "../utils/reportLanguage";

export function sourceHref(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function ResearchSource({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`Source: ${plainReportText(label)}`} className="ml-2 inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-sky-300 underline underline-offset-2 hover:text-white">
      Source <ExternalLink aria-hidden="true" size={11} />
    </a>
  );
}

function Finding({ citation, category, showLabel = true }: { citation: Citation; category: string; showLabel?: boolean }) {
  const label = citation.title.includes(" — ") ? citation.title.split(" — ")[0] : category;
  const href = sourceHref(citation.url);
  if (!href) return null;
  return (
    <p className="setup-finding">
      {showLabel && <><strong className="font-semibold text-white">{plainReportText(label)}.</strong>{" "}</>}
      {plainReportText(citation.snippet)}
      <ResearchSource href={href} label={citation.title} />
    </p>
  );
}

function withExcerpts(citations: Citation[]): Citation[] {
  return citations.filter(({ url, snippet }) => sourceHref(url) && snippet.trim() && !snippet.startsWith("Published headline"));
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
  const overview = preview?.company_overview && withExcerpts([preview.company_overview])[0];
  const news = (preview?.recent_news ?? []).flatMap((item) => {
    const href = sourceHref(item.url);
    return href ? [{ ...item, href }] : [];
  });
  const competitorHref = sourceHref(preview?.competitor_source);
  const competitors = competitorHref ? preview?.competitors ?? [] : [];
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
            {overview && <Finding citation={overview} category="Company overview" showLabel={false} />}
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
                         <strong className="font-semibold text-white">{plainReportText(item.title)}</strong>
                         {item.description && <> — {plainReportText(item.description)}</>}
                         <ResearchSource href={item.href} label={item.title} />
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {preview && !news.length && (competitorHref && competitors.length > 0 ? (
              <p className="setup-finding mt-2">
                <strong className="text-white">Competitors.</strong> {competitors.join(", ")}.
                <ResearchSource href={competitorHref} label="Competitors" />
              </p>
            ) : <p className="mt-2 text-xs text-zinc-400">No recent news or named competitors were found for this decision.</p>)}
            {!hasFindings && <p className="setup-finding">No detailed public pricing or sales figures were available for this decision.</p>}
          </>
        )}
      </div>
    </section>
  );
}
