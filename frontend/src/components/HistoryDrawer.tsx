import { useEffect, useState } from "react";
import { Clock, Server, X } from "lucide-react";
import { fetchRunCompare, fetchRunDetail, listLiveRuns } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  const apiBaseUrl = useMarketMirrorStore((s) => s.apiBaseUrl);
  const history = useMarketMirrorStore((s) => s.history);
  const setHistory = useMarketMirrorStore((s) => s.setHistory);
  const hydrateLoadedRun = useMarketMirrorStore((s) => s.hydrateLoadedRun);
  const setSettingsModalOpen = useMarketMirrorStore((s) => s.setSettingsModalOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    listLiveRuns()
      .then((runs) => setHistory(runs))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load live history"))
      .finally(() => setLoading(false));
  }, [open, apiBaseUrl, setHistory]);

  if (!open) return null;

  const handleLoadRun = async (runId: string) => {
    setLoading(true);
    setError(null);
    try {
      const [detail, compare] = await Promise.all([
        fetchRunDetail(runId),
        fetchRunCompare(runId).catch(() => null),
      ]);
      hydrateLoadedRun(detail, compare);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load run details");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#050507] p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Clock className="h-4 w-4 text-zinc-400" />
            Simulation History
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
          {loading && <p className="text-xs text-zinc-400">Loading saved runs from backend…</p>}

          {error && (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setSettingsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black px-3 py-1 text-[11px] font-semibold text-amber-200 hover:border-amber-300"
              >
                <Server className="h-3.5 w-3.5" />
                Configure Backend URL
              </button>
            </div>
          )}

          {!loading && !error && history.length === 0 && (
            <p className="text-xs text-zinc-400">
              No saved live simulations yet. Configure and launch a live run to record results here.
            </p>
          )}

          {history.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
                Saved Live Runs ({history.length})
              </div>
              {history.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleLoadRun(r.id)}
                  className="finova-card w-full rounded-xl p-3.5 text-left transition hover:border-white/30"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      {r.company_name} {r.ticker ? `(${r.ticker})` : ""}
                    </span>
                    <span className="rounded-full border border-white/15 bg-black px-2 py-0.5 text-[10px] text-zinc-200">
                      {r.verdict || r.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">{r.scenario_text}</p>
                  <div className="mt-1.5 font-mono text-[10px] text-zinc-500">{r.created_at.slice(0, 19).replace("T", " ")} UTC</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
