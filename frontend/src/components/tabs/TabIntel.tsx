import { AlertCircle, ExternalLink } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import type { ReactNode } from "react";
import type { Citation, FinancialBaseline } from "../../types/api";

function percent(value: number | null, scale = 1): string | null {
  return value == null ? null : `${(value * scale).toFixed(1)}%`;
}

function multiple(value: number | null): string | null {
  return value == null ? null : `${value.toFixed(1)}×`;
}

function marketFigures(baseline: FinancialBaseline) {
  const currency = baseline.currency || "USD";
  const price = new Intl.NumberFormat(undefined, { style: "currency", currency });
  const capitalization = new Intl.NumberFormat(undefined, { style: "currency", currency, notation: "compact" });

  return [
    { label: "Last price", value: baseline.current_price == null ? null : price.format(baseline.current_price) },
    { label: "Market cap", value: baseline.market_cap == null ? null : capitalization.format(baseline.market_cap) },
    { label: "Trailing P/E", value: multiple(baseline.pe_ratio) },
    { label: "Forward P/E", value: multiple(baseline.forward_pe) },
    { label: "Price / sales", value: multiple(baseline.price_to_sales) },
    { label: "Gross margin", value: percent(baseline.gross_margin, 100) },
    { label: "Operating margin", value: percent(baseline.operating_margin, 100) },
    { label: "Revenue growth", value: percent(baseline.revenue_growth, 100) },
    { label: "7-day return", value: percent(baseline.return_7d_pct) },
    { label: "30-day return", value: percent(baseline.return_30d_pct) },
    { label: "90-day return", value: percent(baseline.return_90d_pct) },
    { label: "1-year return", value: percent(baseline.return_1y_pct) },
  ].filter(({ value }) => value !== null);
}

export function FinancialFigures({ baseline, empty = null }: { baseline: FinancialBaseline | null; empty?: ReactNode }) {
  const figures = baseline ? marketFigures(baseline) : [];
  if (!figures.length) return empty;
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
      {figures.map(({ label, value }) => (
        <div key={label} className="border-b border-white/10 py-3">
          <dt className="text-xs text-zinc-400">{label}</dt>
          <dd className="mt-1 font-mono text-lg tabular-nums text-white">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Sources({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <div className="mt-5">
      <h4 className="text-xs font-medium text-zinc-400">Sources</h4>
      <ul className="mt-1.5 space-y-1 text-xs text-zinc-400">
        {citations.slice(0, 4).map((citation, index) => (
          <li key={index}>
            {citation.url ? (
              <a href={citation.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-zinc-200 underline decoration-white/30 hover:text-white">
                <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
                {citation.title}
              </a>
            ) : citation.title}
            {citation.snippet && ` — ${citation.snippet.slice(0, 100)}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TabIntel() {
  const profile = useMarketMirrorStore((s) => s.companyProfile);
  const baseline = useMarketMirrorStore((s) => s.financialBaseline);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const activeSymbol = baseline?.ticker || profile?.ticker || ticker;

  return (
    <div className="space-y-7">
      <section aria-labelledby="market-baseline-heading">
        <h3 id="market-baseline-heading" className="font-editorial text-2xl text-white">
          Financial Baseline
          {activeSymbol && <span className="ml-3 font-mono text-sm text-zinc-400">{activeSymbol}</span>}
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Market snapshot from this run{baseline?.as_of_date ? ` · As of ${baseline.as_of_date}` : ""}
          {baseline?.history_days ? ` · ${baseline.history_days} trading days of history` : ""}
        </p>
        <FinancialFigures baseline={baseline} empty={(
          <p className="mt-3 text-sm text-zinc-400">
            {activeSymbol ? "No market figures are available for this run yet." : "No public-market figures for an unlisted company."}
          </p>
        )} />
        {baseline?.short_history_note && (
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-amber-200">
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />{baseline.short_history_note}
          </p>
        )}
        <Sources citations={baseline?.data_citations ?? []} />
      </section>

      {baseline?.peers?.length ? (
        <section aria-labelledby="peer-multiples-heading" className="border-t border-white/10 pt-5">
          <h3 id="peer-multiples-heading" className="font-editorial text-xl text-white">Peer Multiples</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400">
                <tr className="border-b border-white/10">
                  <th scope="col" className="py-2 pr-4">Ticker</th>
                  <th scope="col" className="py-2 pr-4">P/E</th>
                  <th scope="col" className="py-2 pr-4">P/S</th>
                  <th scope="col" className="py-2">Revenue growth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 font-mono text-zinc-300">
                {baseline.peers.map((peer) => (
                  <tr key={peer.ticker}>
                    <th scope="row" className="py-2 pr-4 text-white">{peer.ticker}</th>
                    <td className="py-2 pr-4">{multiple(peer.pe_ratio) ?? "N/A"}</td>
                    <td className="py-2 pr-4">{multiple(peer.price_to_sales) ?? "N/A"}</td>
                    <td className="py-2">{percent(peer.revenue_growth, 100) ?? "N/A"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="company-profile-heading" className="border-t border-white/10 pt-5">
        <h3 id="company-profile-heading" className="font-editorial text-xl text-white">Company Profile</h3>
        {profile ? (
          <>
            <p className="mt-1 text-xs text-zinc-400">
              {profile.is_public ? "Public company" : "Private company"}{profile.sector && ` · ${profile.sector}`}
            </p>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ["Business model", profile.business_model],
                ["Current pricing", profile.pricing_summary],
                ["Core products", profile.core_products?.join(", ")],
                ["Competitors", profile.competitors?.join(", ")],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-zinc-400">{label}</dt>
                  <dd className="mt-0.5 text-zinc-100">{value}</dd>
                </div>
              ))}
            </dl>
            <Sources citations={profile.citations ?? []} />
          </>
        ) : <p className="mt-3 text-sm text-zinc-400">No company overview is available for this run yet.</p>}
      </section>
    </div>
  );
}
