import { Activity, AlertTriangle, CheckCircle2, Cpu, RefreshCw, Sparkles, Wrench } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabDeepAnalysis() {
  const events = useMarketMirrorStore((s) => s.events);
  const warnings = useMarketMirrorStore((s) => s.warnings);
  const traceId = useMarketMirrorStore((s) => s.traceId);
  const budget = useMarketMirrorStore((s) => s.budgetSummary);
  const status = useMarketMirrorStore((s) => s.status);
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants[variants.length - 1] || null;

  const badgeForType = (type: string) => {
    switch (type) {
      case "critique":
        return "border-amber-500/40 bg-amber-500/10 text-amber-300";
      case "warning":
        return "border-orange-500/40 bg-orange-500/10 text-orange-300";
      case "error":
        return "border-rose-500/40 bg-rose-500/10 text-rose-300";
      case "revision":
        return "border-white/30 bg-white/10 text-white";
      case "complete":
        return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
      default:
        return "border-white/15 bg-black text-zinc-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Unsupervised K-Means Theme Clusters */}
      <div className="finova-card rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-zinc-300" />
            K-Means Theme Clusters &amp; Representative Voices
          </div>
          <span className="font-mono text-[11px] text-zinc-500">Embeddings / TF-IDF</span>
        </div>
        {!winner || winner.themes.length === 0 ? (
          <p className="py-4 text-xs text-zinc-500">Theme clusters will appear once Analyst completes clustering.</p>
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

      {/* OTel Trace & Budget Telemetry */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="finova-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[11px] tracking-wider text-zinc-500 uppercase">
            <Cpu className="h-3.5 w-3.5 text-zinc-300" />
            Orchestrator Status
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold capitalize text-white">
            {status === "running" && <RefreshCw className="h-4 w-4 animate-spin text-white" />}
            {status === "completed" && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            {status}
            {budget?.partial && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                Partial Budget
              </span>
            )}
          </div>
        </div>

        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">OpenTelemetry Trace ID</div>
          <div className="mt-1.5 truncate font-mono text-xs text-zinc-200">{traceId || "Pending..."}</div>
        </div>

        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">Call &amp; Token Budget</div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-white">
            {budget ? `${budget.calls_used}/${budget.max_calls} calls · ${budget.tokens_used.toLocaleString()} tok` : "Tracking live..."}
          </div>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Runtime Warnings ({warnings.length})
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-200/90">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Multi-Agent & Skeptic Audit Event Timeline */}
      <div className="finova-card rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-zinc-300" />
            Multi-Agent &amp; Skeptic Audit Timeline ({events.length} events)
          </div>
        </div>

        {events.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">Waiting for orchestrator events...</p>
        ) : (
          <div className="space-y-2.5">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/80 p-3.5"
              >
                <div className="mt-0.5">
                  {ev.tool ? (
                    <Wrench className="h-4 w-4 text-zinc-300" />
                  ) : (
                    <Cpu className="h-4 w-4 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${badgeForType(ev.type)}`}>
                      {ev.type}
                    </span>
                    {ev.agent && <span className="text-xs font-semibold text-zinc-100">{ev.agent}</span>}
                    {typeof ev.round === "number" && (
                      <span className="font-mono text-[10px] text-zinc-500">R{ev.round}</span>
                    )}
                    <span className="ml-auto font-mono text-[10px] text-zinc-600">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-white">{ev.title}</p>
                  {ev.detail && <p className="mt-0.5 break-words text-xs text-zinc-400">{ev.detail}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
