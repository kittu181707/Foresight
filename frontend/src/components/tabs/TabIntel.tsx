import { AlertCircle, ExternalLink } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import { TradingViewChartWidget, TradingViewFinancialsWidget } from "../TradingViewWidgets";

export function TabIntel() {
  const profile = useMarketMirrorStore((s) => s.companyProfile);
  const baseline = useMarketMirrorStore((s) => s.financialBaseline);
  const ticker = useMarketMirrorStore((s) => s.ticker);

  return (
    <div className="space-y-6">
      {/* Honest Financial Disclaimer */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
        <strong>Market & TradingView Grounding:</strong> Real financial snapshots via Yahoo Finance paired with live TradingView widgets.{" "}
        <span className="text-amber-300">Not investment advice.</span>
      </div>

      {baseline?.short_history_note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Short-History Ticker Guard:</strong> {baseline.short_history_note}
          </div>
        </div>
      )}

      {/* Company Profile + Fundamentals */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="text-sm font-semibold text-white">Company Profile</h3>
          {!profile ? (
            <p className="mt-3 text-xs text-slate-400">Researcher is gathering company intelligence...</p>
          ) : (
            <div className="mt-3 space-y-2.5 text-xs text-slate-300">
              <div className="flex flex-wrap gap-2">
                <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-medium text-indigo-300">
                  {profile.is_public ? `Public (${profile.ticker || ticker})` : "Private"}
                </span>
                {profile.sector && <span className="rounded bg-slate-800 px-2 py-0.5">{profile.sector}</span>}
              </div>
              <p>
                <strong className="text-slate-200">Business Model:</strong> {profile.business_model || "—"}
              </p>
              <p>
                <strong className="text-slate-200">Current Pricing:</strong> {profile.pricing_summary || "—"}
              </p>
              {profile.core_products.length > 0 && (
                <p>
                  <strong className="text-slate-200">Core Products:</strong> {profile.core_products.join(", ")}
                </p>
              )}
              {profile.competitors.length > 0 && (
                <p>
                  <strong className="text-slate-200">Competitors:</strong> {profile.competitors.join(", ")}
                </p>
              )}

              {profile.citations.length > 0 && (
                <div className="border-t border-slate-800 pt-2">
                  <div className="mb-1 font-semibold text-slate-200">Research Citations</div>
                  <ul className="space-y-1">
                    {profile.citations.slice(0, 4).map((c, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-400">
                        <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-indigo-400" />
                        <span>
                          {c.url ? (
                            <a href={c.url} target="_blank" rel="noreferrer" className="text-indigo-300 hover:underline">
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

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="text-sm font-semibold text-white">Grounded Financial Baseline</h3>
          {!baseline ? (
            <p className="mt-3 text-xs text-slate-400">Waiting for yfinance fundamentals...</p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                {[
                  { label: "Price", val: baseline.current_price != null ? `$${baseline.current_price}` : "N/A" },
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
                  { label: "History Window", val: `${baseline.history_days} trading days` },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                    <div className="text-[11px] text-slate-400">{m.label}</div>
                    <div className="mt-0.5 text-sm font-semibold text-white">{m.val}</div>
                  </div>
                ))}
              </div>

              {baseline.peers.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-200">Peer Multiples</div>
                  <div className="overflow-x-auto rounded-lg border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950 text-slate-400">
                        <tr>
                          <th className="px-3 py-1.5">Ticker</th>
                          <th className="px-3 py-1.5">P/E</th>
                          <th className="px-3 py-1.5">P/S</th>
                          <th className="px-3 py-1.5">Rev Growth</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-slate-300">
                        {baseline.peers.map((p) => (
                          <tr key={p.ticker}>
                            <td className="px-3 py-1.5 font-semibold text-white">{p.ticker}</td>
                            <td className="px-3 py-1.5">{p.pe_ratio != null ? p.pe_ratio.toFixed(1) : "N/A"}</td>
                            <td className="px-3 py-1.5">{p.price_to_sales != null ? p.price_to_sales.toFixed(1) : "N/A"}</td>
                            <td className="px-3 py-1.5">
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

      {/* TradingView Widgets */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TradingViewChartWidget ticker={profile?.ticker || ticker} />
        <TradingViewFinancialsWidget ticker={profile?.ticker || ticker} />
      </div>
    </div>
  );
}
