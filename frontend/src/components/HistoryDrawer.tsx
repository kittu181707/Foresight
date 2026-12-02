import { useEffect, useState } from "react";
import { Clock, X } from "lucide-react";
import { fetchRunCompare, fetchRunDetail, listLiveRuns } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const history = useMarketMirrorStore((s) => s.history);
  const setHistory = useMarketMirrorStore((s) => s.setHistory);
  const hydrateLoadedRun = useMarketMirrorStore((s) => s.hydrateLoadedRun);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || engineMode !== "live") return;
    setLoading(true);
    listLiveRuns()
      .then((runs) => setHistory(runs))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, engineMode, setHistory]);

  if (!open) return null;

  const handleLoadRun = async (runId: string) => {
    if (runId.startsWith("sandbox-")) {
      onClose();
      return;
    }
    setLoading(true);
    try {
      const [detail, compare] = await Promise.all([
        fetchRunDetail(runId),
        fetchRunCompare(runId).catch(() => null),
      ]);
      hydrateLoadedRun(detail, compare);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950 p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Clock className="h-4 w-4 text-indigo-400" />
            Simulation History
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto">
          {loading && <p className="text-xs text-slate-400">Loading saved runs...</p>}
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">
              No saved runs in this session yet. Run a Sandbox simulation or switch to Live Backend to browse SQLite history.
            </p>
          ) : (
            history.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => handleLoadRun(r.id)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-left transition hover:border-indigo-500/60"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    {r.company_name} {r.ticker ? `(${r.ticker})` : ""}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-indigo-300">
                    {r.verdict || r.status}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{r.scenario_text}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
