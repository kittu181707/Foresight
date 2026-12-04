import { useState } from "react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabPanels() {
  const personas = useMarketMirrorStore((s) => s.personas);
  const reactions = useMarketMirrorStore((s) => s.reactions);
  const [panelFilter, setPanelFilter] = useState<"all" | "customer" | "investor">("all");
  const [sentimentFilter, setSentimentFilter] = useState<"all" | "positive" | "neutral" | "negative">("all");

  const personaMap = new Map(personas.map((p) => [p.id, p]));
  const filtered = reactions.filter((r) => {
    if (panelFilter !== "all" && r.panel_type !== panelFilter) return false;
    if (sentimentFilter !== "all" && r.sentiment_label !== sentimentFilter) return false;
    return true;
  });

  const sentimentStyle = (lbl: string) => {
    if (lbl === "positive") return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
    if (lbl === "negative") return "border-rose-500/40 bg-rose-500/10 text-rose-300";
    return "border-white/15 bg-black text-zinc-300";
  };

  return (
    <div className="space-y-5">
      <div className="finova-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] tracking-wider text-zinc-500 uppercase">Panel:</span>
          {(["all", "customer", "investor"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPanelFilter(p)}
              className={`rounded-full px-3 py-1 font-medium capitalize transition ${
                panelFilter === p
                  ? "bg-white text-black"
                  : "border border-white/10 bg-black text-zinc-400 hover:text-white"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] tracking-wider text-zinc-500 uppercase">Sentiment:</span>
          {(["all", "positive", "neutral", "negative"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSentimentFilter(s)}
              className={`rounded-full px-3 py-1 font-medium capitalize transition ${
                sentimentFilter === s
                  ? "bg-white text-black"
                  : "border border-white/10 bg-black text-zinc-400 hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="finova-card rounded-2xl p-8 text-center text-xs text-zinc-500">
          No reactions match the active filters.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((rx, idx) => {
            const p = personaMap.get(rx.persona_id);
            return (
              <div key={`${rx.persona_id}-${idx}`} className="finova-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p?.name || rx.persona_id.slice(0, 8)}</span>
                      <span className="rounded-full border border-white/15 bg-black px-2 py-0.5 text-[10px] tracking-wider text-zinc-300 uppercase">
                        {rx.panel_type}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">
                      {p?.archetype_name || "Market Profile"} · {p?.age_or_aum}
                    </div>
                  </div>
                  <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${sentimentStyle(rx.sentiment_label)}`}>
                    {rx.sentiment_score >= 0 ? "+" : ""}
                    {rx.sentiment_score.toFixed(2)} ({rx.sentiment_label})
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-zinc-200">{rx.reasoning}</p>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                  <span className="rounded-full border border-white/10 bg-black px-2.5 py-0.5 font-mono capitalize">
                    {rx.action_intent.replace(/_/g, " ")}
                  </span>
                  {rx.panel_type === "customer" && (
                    <span className="rounded-full border border-white/10 bg-black px-2.5 py-0.5 font-mono">
                      WTP {rx.willingness_to_pay_delta_pct >= 0 ? "+" : ""}
                      {rx.willingness_to_pay_delta_pct}%
                    </span>
                  )}
                  {rx.cited_metrics.map((m, i) => (
                    <span
                      key={i}
                      className="rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 font-mono text-zinc-200"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
