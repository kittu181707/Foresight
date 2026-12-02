import { Activity, AlertTriangle, CheckCircle2, Cpu, RefreshCw, Wrench } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabActivity() {
  const events = useMarketMirrorStore((s) => s.events);
  const warnings = useMarketMirrorStore((s) => s.warnings);
  const traceId = useMarketMirrorStore((s) => s.traceId);
  const budget = useMarketMirrorStore((s) => s.budgetSummary);
  const status = useMarketMirrorStore((s) => s.status);

  const badgeForType = (type: string) => {
    switch (type) {
      case "critique":
        return "border-amber-500/40 bg-amber-500/10 text-amber-300";
      case "warning":
        return "border-orange-500/40 bg-orange-500/10 text-orange-300";
      case "error":
        return "border-rose-500/40 bg-rose-500/10 text-rose-300";
      case "revision":
        return "border-indigo-500/40 bg-indigo-500/10 text-indigo-300";
      case "complete":
        return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
      default:
        return "border-slate-700 bg-slate-800/80 text-slate-300";
    }
  };

  return (
    <div className="space-y-4">
      {/* OTel Trace & Budget Header */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cpu className="h-3.5 w-3.5 text-indigo-400" />
            Orchestrator Status
          </div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold capitalize text-white">
            {status === "running" && <RefreshCw className="h-4 w-4 animate-spin text-indigo-400" />}
            {status === "completed" && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            {status}
            {budget?.partial && (
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">Partial Budget</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">OpenTelemetry Trace ID</div>
          <div className="mt-1 truncate font-mono text-xs text-indigo-300">{traceId || "Pending..."}</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Call & Token Budget</div>
          <div className="mt-1 text-sm font-semibold text-white">
            {budget ? `${budget.calls_used}/${budget.max_calls} calls · ${budget.tokens_used.toLocaleString()} tok` : "Tracking live..."}
          </div>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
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

      {/* Live Timeline */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-indigo-400" />
            Live Multi-Agent Timeline ({events.length} events)
          </div>
        </div>

        {events.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">Waiting for orchestrator events...</p>
        ) : (
          <div className="space-y-2.5">
            {events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
                <div className="mt-0.5">
                  {ev.tool ? (
                    <Wrench className="h-4 w-4 text-cyan-400" />
                  ) : (
                    <Cpu className="h-4 w-4 text-indigo-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${badgeForType(ev.type)}`}>
                      {ev.type}
                    </span>
                    {ev.agent && <span className="text-xs font-semibold text-slate-200">{ev.agent}</span>}
                    {typeof ev.round === "number" && (
                      <span className="text-[11px] text-slate-500">Round {ev.round}</span>
                    )}
                    <span className="ml-auto font-mono text-[10px] text-slate-500">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-white">{ev.title}</p>
                  {ev.detail && <p className="mt-0.5 break-words text-xs text-slate-400">{ev.detail}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
