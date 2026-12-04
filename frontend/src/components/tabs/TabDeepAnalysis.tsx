import { Sparkles } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabDeepAnalysis() {
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants[variants.length - 1] || null;

  return (
    <div className="space-y-6">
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
