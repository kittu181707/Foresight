import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabMetrics() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants[variants.length - 1] || null;
  const round0 = variants[0] || null;

  if (!winner) {
    return (
      <div className="finova-card rounded-2xl p-8 text-center text-xs text-zinc-500">
        Metrics and K-Means theme clusters will appear once Round 0 finishes scoring.
      </div>
    );
  }

  const chartData = [
    ...(winner.customer_metrics
      ? [
          {
            metric: "Customer NPS-Style",
            round0: round0?.customer_metrics?.nps_style_score ?? 0,
            winner: winner.customer_metrics.nps_style_score,
          },
          {
            metric: "Customer Churn %",
            round0: round0?.customer_metrics?.churn_or_sell_risk_pct ?? 0,
            winner: winner.customer_metrics.churn_or_sell_risk_pct,
          },
          {
            metric: "Customer Adopt %",
            round0: round0?.customer_metrics?.adopt_or_buy_pct ?? 0,
            winner: winner.customer_metrics.adopt_or_buy_pct,
          },
        ]
      : []),
    ...(winner.investor_metrics
      ? [
          {
            metric: "Investor NPS-Style",
            round0: round0?.investor_metrics?.nps_style_score ?? 0,
            winner: winner.investor_metrics.nps_style_score,
          },
          {
            metric: "Investor Buy/Hold %",
            round0: round0?.investor_metrics?.adopt_or_buy_pct ?? 0,
            winner: winner.investor_metrics.adopt_or_buy_pct,
          },
        ]
      : []),
  ];

  const segmentEntries = [
    ...Object.entries(winner.customer_metrics?.segment_breakdown || {}).map(([name, stats]) => ({
      panel: "Customer",
      name,
      ...stats,
    })),
    ...Object.entries(winner.investor_metrics?.segment_breakdown || {}).map(([name, stats]) => ({
      panel: "Investor",
      name,
      ...stats,
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="finova-card rounded-2xl px-4 py-3 text-xs text-zinc-300">
        <strong className="text-white">Deterministic Analytics Note:</strong> Metrics are computed in Python (`pandas` + `scikit-learn` K-Means) from synthetic reactions.{" "}
        <span className="text-zinc-400">
          NPS-style scores (`[-100..+100]`) and revenue weights are behavioral heuristics, not empirical survey NPS.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {winner.customer_metrics && (
          <>
            <div className="metallic-surface rounded-2xl p-4">
              <div className="text-[11px] tracking-wider text-zinc-400 uppercase">Customer NPS-Style</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-white">{winner.customer_metrics.nps_style_score}</div>
              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                Weighted Sent: {winner.customer_metrics.weighted_sentiment >= 0 ? "+" : ""}
                {winner.customer_metrics.weighted_sentiment}
              </div>
            </div>
            <div className="finova-card rounded-2xl p-4">
              <div className="text-[11px] tracking-wider text-zinc-400 uppercase">Customer Churn Risk</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-rose-300">
                {winner.customer_metrics.churn_or_sell_risk_pct}%
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                Indifferent: {winner.customer_metrics.indifferent_pct}%
              </div>
            </div>
          </>
        )}
        {winner.investor_metrics && (
          <>
            <div className="metallic-surface rounded-2xl p-4">
              <div className="text-[11px] tracking-wider text-zinc-400 uppercase">Investor Weighted Sent</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-300">
                {winner.investor_metrics.weighted_sentiment >= 0 ? "+" : ""}
                {winner.investor_metrics.weighted_sentiment}
              </div>
              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                Buy/Hold: {winner.investor_metrics.adopt_or_buy_pct}%
              </div>
            </div>
            <div className="finova-card rounded-2xl p-4">
              <div className="text-[11px] tracking-wider text-zinc-400 uppercase">Panel Coverage</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-white">{winner.coverage_pct}%</div>
              <div className="mt-1 font-mono text-[11px] text-zinc-400">
                Polarization: {winner.investor_metrics.polarization_index}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bar Chart */}
      {chartData.length > 0 && (
        <div className="finova-card rounded-2xl p-5">
          <h3 className="font-editorial mb-4 text-xl text-white">Round 0 vs. Winner Metrics</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#18181b" />
                <XAxis dataKey="metric" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "#0a0a0d", borderColor: "rgba(255,255,255,0.15)", color: "#fff" }} />
                <Legend />
                <Bar dataKey="round0" name="Round 0" fill="#52525b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="winner" name="Winner" fill="#ffffff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Segment-by-Segment Action Breakdown */}
      {segmentEntries.length > 0 && (
        <div className="finova-card rounded-2xl p-5">
          <h3 className="font-editorial mb-3 text-xl text-white">Segment-by-Segment Breakdown</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {segmentEntries.map((seg) => (
              <div key={`${seg.panel}-${seg.name}`} className="rounded-xl border border-white/10 bg-black p-3.5">
                <div className="flex items-center justify-between text-[10px] text-zinc-500 uppercase">
                  <span>{seg.panel}</span>
                  <span className="font-mono">n={seg.count}</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-white">{seg.name}</div>
                <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-400">
                  <div>
                    Sent: <span className="text-zinc-200">{seg.avg_sentiment >= 0 ? "+" : ""}{seg.avg_sentiment}</span>
                  </div>
                  <div>
                    Churn/Sell: <span className="text-rose-300">{seg.churn_or_sell_pct}%</span>
                  </div>
                  <div>
                    Adopt/Buy: <span className="text-emerald-300">{seg.adopt_or_buy_pct}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* K-Means Clusters */}
      <div className="finova-card rounded-2xl p-5">
        <h3 className="font-editorial mb-3 text-xl text-white">K-Means Theme Clusters &amp; Representative Voices</h3>
        {winner.themes.length === 0 ? (
          <p className="text-xs text-zinc-500">No theme clusters available.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {winner.themes.map((t, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-black p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[10px] tracking-wider text-zinc-300 uppercase">
                    {t.panel_type}
                  </span>
                  <span className="font-mono text-xs font-medium text-zinc-300">
                    {t.share_pct}% share · avg {t.avg_sentiment >= 0 ? "+" : ""}
                    {t.avg_sentiment}
                  </span>
                </div>
                <div className="mt-2.5 text-sm font-semibold text-white">{t.label}</div>
                <p className="mt-1.5 text-xs italic text-zinc-400">&ldquo;{t.representative_quote}&rdquo;</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
