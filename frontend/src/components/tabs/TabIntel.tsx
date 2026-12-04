import { AlertCircle, ExternalLink } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import {
  TradingViewCompactOverviewWidget,
  TradingViewSymbolInfoWidget,
  TradingViewTechnicalsWidget,
} from "../TradingViewWidgets";

export function TabIntel() {
  const profile = useMarketMirrorStore((s) => s.companyProfile);
  const baseline = useMarketMirrorStore((s) => s.financialBaseline);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const activeSymbol = profile?.ticker || ticker;

  return (
    <div className="space-y-6">
      {/* TradingView Company Logo + Live Quote Banner */}
      <TradingViewSymbolInfoWidget ticker={activeSymbol} />

      {baseline?.short_history_note && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Recent Listing Notice:</strong> {baseline.short_history_note}
          </div>
        </div>
      )}

      {/* Interactive Technicals Speedometer Gauge + Compact Price/Financials Switcher */}
      {activeSymbol && (
        <div className="grid gap-4 lg:grid-cols-2">
          <TradingViewTechnicalsWidget ticker={activeSymbol} />
          <TradingViewCompactOverviewWidget ticker={activeSymbol} />
        </div>
      )}

      {/* Company Profile + Grounded Financial Baseline */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="finova-card rounded-2xl p-5">
          <h3 className="font-editorial text-xl text-white">Company Profile</h3>
          {!profile ? (
            <p className="mt-3 text-xs text-zinc-500">Gathering company overview…</p>
          ) : (
            <div className="mt-3 space-y-2.5 text-xs text-zinc-300">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950">
                  {profile.is_public ? `Public (${profile.ticker || ticker})` : "Private"}
                </span>
                {profile.sector && (
                  <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
                    {profile.sector}
                  </span>
                )}
              </div>
              <p>
                <strong className="text-zinc-100">Business Model:</strong> {profile.business_model || "—"}
              </p>
              <p>
                <strong className="text-zinc-100">Current Pricing:</strong> {profile.pricing_summary || "—"}
              </p>
              {profile.core_products.length > 0 && (
                <p>
                  <strong className="text-zinc-100">Core Products:</strong> {profile.core_products.join(", ")}
                </p>
              )}
              {profile.competitors.length > 0 && (
                <p>
                  <strong className="text-zinc-100">Competitors:</strong> {profile.competitors.join(", ")}
                </p>
              )}

              {profile.citations.length > 0 && (
                <div className="border-t border-white/10 pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Sources
                  </div>
                  <ul className="space-y-1.5">
                    {profile.citations.slice(0, 4).map((c, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-zinc-400">
                        <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-zinc-300" />
                        <span>
                          {c.url ? (
                            <a href={c.url} target="_blank" rel="noreferrer" className="text-zinc-200 underline decoration-white/30 hover:text-white">
                              {c.title}
                            </a>
                          ) : (
                            c.title
                          )}
                          {c.snippet ? ` — ${c.snippet.slice(0, 100)}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="finova-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-editorial text-xl text-white">Financial Baseline</h3>
            <span className="text-[10px] text-zinc-500">Market data · Not investment advice</span>
          </div>
          {!baseline ? (
            <p className="mt-3 text-xs text-zinc-500">Loading financial metrics…</p>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                {[
                  { label: "Price", val: baseline.current_price != null
                    ? new Intl.NumberFormat(undefined, { style: "currency", currency: baseline.currency || "USD" }).format(baseline.current_price)
                    : "N/A" },
                  { label: "Trailing P/E", val: baseline.pe_ratio != null ? baseline.pe_ratio.toFixed(1) : "N/A" },
                  {
                    label: "Gross Margin",
                    val: baseline.gross_margin != null ? `${(baseline.gross_margin * 100).toFixed(1)}%` : "N/A",
                  },
                  {
                    label: "7D Return",
                    val: baseline.return_7d_pct != null ? `${baseline.return_7d_pct > 0 ? "+" : ""}${baseline.return_7d_pct}%` : "N/A",
                  },
                  {
                    label: "30D Return",
                    val: baseline.return_30d_pct != null ? `${baseline.return_30d_pct > 0 ? "+" : ""}${baseline.return_30d_pct}%` : "N/A",
                  },
                  { label: "History Window", val: `${baseline.history_days} days` },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-white/10 bg-black p-3">
                    <div className="text-[10px] tracking-wider text-zinc-500 uppercase">{m.label}</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-white">{m.val}</div>
                  </div>
                ))}
              </div>

              {baseline.peers.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Peer Multiples</div>
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-black text-[10px] tracking-wider text-zinc-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Ticker</th>
                          <th className="px-3 py-2">P/E</th>
                          <th className="px-3 py-2">P/S</th>
                          <th className="px-3 py-2">Rev Growth</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 font-mono text-zinc-300">
                        {baseline.peers.map((p) => (
                          <tr key={p.ticker}>
                            <td className="px-3 py-2 font-semibold text-white">{p.ticker}</td>
                            <td className="px-3 py-2">{p.pe_ratio != null ? p.pe_ratio.toFixed(1) : "N/A"}</td>
                            <td className="px-3 py-2">{p.price_to_sales != null ? p.price_to_sales.toFixed(1) : "N/A"}</td>
                            <td className="px-3 py-2">
                              {p.revenue_growth != null ? `${(p.revenue_growth * 100).toFixed(1)}%` : "N/A"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
