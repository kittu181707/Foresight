import { Sparkles } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabDeepAnalysis() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants[variants.length - 1] || null;
  const segments = [winner?.customer_metrics, winner?.investor_metrics].flatMap((panel) =>
    panel ? Object.entries(panel.segment_breakdown)
      .map(([name, metrics]) => ({ name, panel: panel.panel_type, ...metrics }))
      .sort((a, b) => b.churn_or_sell_pct - a.churn_or_sell_pct || a.avg_sentiment - b.avg_sentiment)
      .slice(0, 2) : [],
  );

  return (
    <div className="space-y-6">
      {segments.length > 0 && (
        <section className="finova-card rounded-2xl p-5">
          <h3 className="font-editorial text-xl">Segments to investigate</h3>
          <p className="mt-1 text-xs text-zinc-400">Up to two segments per audience, ranked by synthetic exit intent and then sentiment. Small segments can swing sharply.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {segments.map((segment) => (
              <article key={`${segment.panel}:${segment.name}`} className="rounded-xl border border-white/10 bg-black p-4">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">{segment.panel} · {segment.count} synthetic responses</p>
                <h4 className="mt-1 text-sm font-semibold">{segment.name}</h4>
                <p className="mt-2 flex justify-between text-xs text-zinc-300">
                  <span>{segment.panel === "customer" ? "Churn intent" : "Sell intent"}</span>
                  <strong>{segment.churn_or_sell_pct.toFixed(1)}%</strong>
                </p>
                <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-amber-300" style={{ width: `${segment.churn_or_sell_pct}%` }} />
                </div>
                <p className="mt-2 text-xs text-zinc-400">{segment.panel === "customer"
                  ? "Validate with opt-in uptake and retention in a small pricing pilot."
                  : "Check the unit economics and margin assumptions against current costs."}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      <div className="finova-card rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-zinc-300" />
            Key Reaction Themes &amp; Drivers
          </div>
        </div>
        {!winner || winner.themes.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            Key drivers will appear once audience responses are synthesized.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {winner.themes.map((t, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-black p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[10px] tracking-wider text-zinc-300 uppercase">
                    {t.panel_type}
                  </span>
                  <span className="font-mono text-xs font-medium text-zinc-300">
                    {t.share_pct}% share · {t.avg_sentiment >= 0 ? "+" : ""}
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
