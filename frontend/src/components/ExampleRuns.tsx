import { useEffect, useState } from "react";
import { Database } from "lucide-react";
import { listStaticExamples, loadStaticExample } from "../api/staticExamples";
import type { StaticExampleSummary } from "../types/api";
import { RELIABILITY_LABEL } from "../utils/verdictReliability";

interface ExampleRunsProps {
  /** Shown when a live run failed or quota ran out. */
  fallbackReason?: string | null;
}

export function ExampleRuns({ fallbackReason }: ExampleRunsProps) {
  const [examples, setExamples] = useState<StaticExampleSummary[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listStaticExamples()
      .then(setExamples)
      .catch(() => setExamples([]));
  }, []);

  if (examples.length === 0) return null;

  const open = async (id: string) => {
    setError(null);
    setLoadingId(id);
    try {
      await loadStaticExample(id);
    } catch {
      setError("Could not load the pre-recorded run.");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section data-testid="example-runs" className="space-y-3 rounded-2xl border border-sky-400/30 bg-sky-500/5 p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        <Database className="h-4 w-4 text-sky-300" />
        {fallbackReason ? "Live run unavailable — replay a real pre-recorded run" : "See a real run (no API key needed)"}
      </div>
      {fallbackReason && <p className="text-xs text-zinc-400">{fallbackReason}</p>}
      <p className="text-xs text-zinc-400">
        These are real, completed runs recorded earlier with the live pipeline (not sample data). Scenarios are hypothetical and are not announcements by
        the companies named.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {examples.map((ex) => (
          <button
            key={ex.id}
            type="button"
            disabled={loadingId !== null}
            onClick={() => open(ex.id)}
            className="finova-card rounded-xl p-4 text-left transition hover:border-white/30 disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">
                {ex.company_name} {ex.ticker ? `(${ex.ticker})` : ""}
              </span>
              <span className="rounded-full border border-white/15 bg-black px-2 py-0.5 text-[10px] text-zinc-200">
                {RELIABILITY_LABEL[ex.verdict_reliability]}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-[11px] text-zinc-400">{ex.scenario_text}</p>
            <div className="mt-2 text-[10px] text-sky-200">
              {loadingId === ex.id ? "Loading…" : `Pre-recorded real run · ${ex.created_at.slice(0, 10)}`}
            </div>
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </section>
  );
}
