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
    return "border-slate-700 bg-slate-800 text-slate-300";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Panel:</span>
          {(["all", "customer", "investor"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPanelFilter(p)}
              className={`rounded-lg px-2.5 py-1 font-medium capitalize ${
                panelFilter === p ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Sentiment:</span>
          {(["all", "positive", "neutral", "negative"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSentimentFilter(s)}
              className={`rounded-lg px-2.5 py-1 font-medium capitalize ${
                sentimentFilter === s ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-300"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          No persona reactions match the current filter yet.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((rx, idx) => {
            const p = personaMap.get(rx.persona_id);
            return (
              <div
                key={`${rx.persona_id}-${idx}`}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p?.name || rx.persona_id.slice(0, 8)}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-indigo-300">
                        {rx.panel_type}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {p?.archetype_name || "Synthetic Persona"} · {p?.age_or_aum}
                    </div>
                  </div>
                  <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${sentimentStyle(rx.sentiment_label)}`}>
                    {rx.sentiment_score >= 0 ? "+" : ""}
                    {rx.sentiment_score.toFixed(2)} ({rx.sentiment_label})
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-200">{rx.reasoning}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="rounded bg-slate-950 px-2 py-0.5">Intent: {rx.action_intent}</span>
                  {rx.panel_type === "customer" && (
                    <span className="rounded bg-slate-950 px-2 py-0.5">
                      WTP Δ: {rx.willingness_to_pay_delta_pct >= 0 ? "+" : ""}
                      {rx.willingness_to_pay_delta_pct}%
                    </span>
                  )}
                  {rx.cited_metrics.map((m, i) => (
                    <span key={i} className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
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
