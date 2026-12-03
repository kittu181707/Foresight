import { AlertTriangle, Database } from "lucide-react";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

export function SandboxBanner() {
  const runId = useMarketMirrorStore((s) => s.runId);
  const isPrebaked = useMarketMirrorStore((s) => s.isPrebaked);
  const runCreatedAt = useMarketMirrorStore((s) => s.runCreatedAt);
  const budgetSummary = useMarketMirrorStore((s) => s.budgetSummary);

  // Sample data is determined by the loaded run itself, never by the engine toggle (a real pre-recorded run can be viewed in sandbox mode).
  const isSandbox = Boolean(runId && runId.startsWith("sandbox-"));

  if (isSandbox) {
    return (
      <div
        role="status"
        data-testid="sandbox-banner"
        className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-400 px-4 py-3 text-xs font-bold tracking-wide text-black shadow-lg"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-black" />
        <span>SAMPLE DATA — zero-token sandbox, not a real simulation</span>
      </div>
    );
  }

  if (isPrebaked) {
    const dateLabel = runCreatedAt ? runCreatedAt.slice(0, 10) : "unknown date";
    const modelsLabel =
      budgetSummary?.models_used && budgetSummary.models_used.length > 0
        ? budgetSummary.models_used.join(", ")
        : "Gemini + Groq";
    return (
      <div
        role="status"
        data-testid="prebaked-banner"
        className="flex items-center gap-3 rounded-2xl border border-sky-400/50 bg-sky-500/15 px-4 py-2.5 text-xs font-medium text-sky-100"
      >
        <Database className="h-4 w-4 shrink-0 text-sky-300" />
        <span>
          Pre-recorded real run ({dateLabel}, {modelsLabel})
        </span>
      </div>
    );
  }

  return null;
}
