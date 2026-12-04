import { useEffect, useState } from "react";
import { ArrowRight, Clock, Plus, RefreshCw, Server } from "lucide-react";
import { fetchRunCompare, fetchRunDetail, getOrCreateSessionId, listLiveRuns } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { CompanyLogo } from "./CompanyLogo";

export function MyAnalysesScreen() {
  const apiBaseUrl = useMarketMirrorStore((s) => s.apiBaseUrl);
  const history = useMarketMirrorStore((s) => s.history);
  const setHistory = useMarketMirrorStore((s) => s.setHistory);
  const hydrateLoadedRun = useMarketMirrorStore((s) => s.hydrateLoadedRun);
  const setScreen = useMarketMirrorStore((s) => s.setScreen);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);

  const [loading, setLoading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sessionId = getOrCreateSessionId();

  const loadRuns = () => {
    setLoading(true);
    setError(null);
    listLiveRuns()
      .then((runs) => setHistory(runs))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not fetch your analyses"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBaseUrl]);

  const handleOpenRun = async (runId: string) => {
    setOpeningId(runId);
    setError(null);
    try {
      const [detail, compare] = await Promise.all([
        fetchRunDetail(runId),
        fetchRunCompare(runId).catch(() => null),
      ]);
      hydrateLoadedRun(detail, compare);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analysis report");
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 text-[11px] font-medium text-zinc-300">
            <Clock className="h-3.5 w-3.5" />
            Anonymous Session History
          </span>
          <h1 className="font-editorial mt-3 text-3xl text-white">My Analyses</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Live analyses run from this browser session (<code className="font-mono text-zinc-300">{sessionId.slice(0, 8)}…</code>). No account required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadRuns}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-4 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setScreen("home")}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            New Analysis
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <span>{error}</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadRuns}
              className="rounded-full border border-amber-400/50 bg-black px-3 py-1 text-[11px] font-semibold text-amber-200 hover:border-amber-300"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black px-3 py-1 text-[11px] font-semibold text-white hover:border-white/50"
            >
              <Server className="h-3.5 w-3.5" />
              Backend &amp; Keys
            </button>
          </div>
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div className="finova-card rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-zinc-200">No live analyses saved for this browser session yet.</p>
          <p className="mt-1.5 text-xs text-zinc-500">
            Start a live strategy review from Home to persist and inspect reports here.
          </p>
          <button
            type="button"
            onClick={() => setScreen("home")}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200"
          >
            Start First Analysis
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {history.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {history.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={openingId === r.id}
              onClick={() => handleOpenRun(r.id)}
              className="finova-card group rounded-2xl p-5 text-left transition hover:border-white/30 disabled:opacity-60"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CompanyLogo companyName={r.company_name} ticker={r.ticker} size="sm" />
                  <div className="min-w-0 truncate">
                    <span className="text-sm font-semibold text-white group-hover:text-zinc-100">
                      {r.company_name}
                    </span>
                    {r.ticker && (
                      <span className="ml-2 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {r.ticker}
                      </span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] font-medium text-zinc-200">
                  {openingId === r.id ? "Opening…" : r.verdict || r.status}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">{r.scenario_text}</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                <span className="font-mono">{r.created_at.slice(0, 19).replace("T", " ")} UTC</span>
                {r.winning_alignment_score != null && (
                  <span className="font-mono text-zinc-300">
                    Score: {r.winning_alignment_score >= 0 ? "+" : ""}
                    {r.winning_alignment_score.toFixed(1)}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
