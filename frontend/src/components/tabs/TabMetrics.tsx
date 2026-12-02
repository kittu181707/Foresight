import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabMetrics() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants[variants.length - 1] || null;
  const round0 = variants[0] || null;

  if (!winner) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        Metrics and K-Means theme clusters will appear once Round 0 finishes scoring.
      </div>
    );
  }

  const chartData = [
    ...(winner.customer_metrics
      ? [
          {
            metric: "Customer NPS-Style (Heuristic)",
            round0: round0?.customer_metrics?.nps_style_score ?? 0,
            winner: winner.customer_metrics.nps_style_score,
          },
          {
            metric: "Customer Churn Risk %",
            round0: round0?.customer_metrics?.churn_or_sell_risk_pct ?? 0,
            winner: winner.customer_metrics.churn_or_sell_risk_pct,
          },
          {
            metric: "Customer Adopt/Buy %",
            round0: round0?.customer_metrics?.adopt_or_buy_pct ?? 0,
            winner: winner.customer_metrics.adopt_or_buy_pct,
          },
        ]
      : []),
    ...(winner.investor_metrics
      ? [
          {
            metric: "Investor NPS-Style (Heuristic)",
            round0: round0?.investor_metrics?.nps_style_score ?? 0,
            winner: winner.investor_metrics.nps_style_score,
          },
          {
            metric: "Investor Adopt/Buy %",
            round0: round0?.investor_metrics?.adopt_or_buy_pct ?? 0,
            winner: winner.investor_metrics.adopt_or_buy_pct,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-300">
        <strong>Deterministic Analytics Note:</strong> Metrics are computed in Python (`pandas` + `scikit-learn` K-Means) from synthetic reactions.
        <span className="text-slate-400">
          {" "}
          NPS-style scores (`[-100..+100]`) and revenue weights are behavioral heuristics, not empirical survey NPS.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {winner.customer_metrics && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs text-slate-400">Customer NPS-Style</div>
              <div className="mt-1 text-2xl font-bold text-white">{winner.customer_metrics.nps_style_score}</div>
              <div className="text-[11px] text-slate-400">
                Weighted Sent: {winner.customer_metrics.weighted_sentiment >= 0 ? "+" : ""}
                {winner.customer_metrics.weighted_sentiment}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs text-slate-400">Customer Churn Risk</div>
              <div className="mt-1 text-2xl font-bold text-rose-300">{winner.customer_metrics.churn_or_sell_risk_pct}%</div>
              <div className="text-[11px] text-slate-400">Indifferent: {winner.customer_metrics.indifferent_pct}%</div>
            </div>
          </>
        )}
        {winner.investor_metrics && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs text-slate-400">Investor Weighted Sent</div>
              <div className="mt-1 text-2xl font-bold text-cyan-300">
                {winner.investor_metrics.weighted_sentiment >= 0 ? "+" : ""}
                {winner.investor_metrics.weighted_sentiment}
              </div>
              <div className="text-[11px] text-slate-400">Buy/Hold: {winner.investor_metrics.adopt_or_buy_pct}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs text-slate-400">Panel Coverage</div>
              <div className="mt-1 text-2xl font-bold text-emerald-300">{winner.coverage_pct}%</div>
              <div className="text-[11px] text-slate-400">
                Polarization: {winner.investor_metrics.polarization_index}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bar Chart */}
      {chartData.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Round 0 vs. Winner Metrics</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="metric" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", color: "#f8fafc" }} />
                <Legend />
                <Bar dataKey="round0" name="Round 0" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="winner" name="Winner" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* K-Means Clusters */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">K-Means Theme Clusters & Representative Voices</h3>
        {winner.themes.length === 0 ? (
          <p className="text-xs text-slate-400">No theme clusters available.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {winner.themes.map((t, idx) => (
              <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-indigo-300">
                    {t.panel_type}
                  </span>
                  <span className="text-xs font-semibold text-slate-300">
                    {t.share_pct}% share · avg {t.avg_sentiment >= 0 ? "+" : ""}
                    {t.avg_sentiment}
                  </span>
                </div>
                <div className="mt-2 text-sm font-semibold text-white">{t.label}</div>
                <p className="mt-1.5 text-xs italic text-slate-300">"{t.representative_quote}"</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
