import { useEffect, useState } from "react";
import { ArrowRight, Clock, X } from "lucide-react";
import { fetchRunCompare, fetchRunDetail, listLiveRuns } from "../api/client";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { runSandboxSimulation, SANDBOX_PRESETS, type SandboxPreset } from "../utils/sandboxSimulator";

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

  const handleLaunchPreset = async (preset: SandboxPreset) => {
    onClose();
    await runSandboxSimulation(preset.req);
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
          {loading && <p className="text-xs text-zinc-400">Loading saved runs...</p>}

          {history.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
                Saved Runs ({history.length})
              </div>
              {history.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleLoadRun(r.id)}
                  className="finova-card w-full rounded-xl p-3.5 text-left transition hover:border-white/30"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      {r.company_name} {r.ticker ? `(${r.ticker})` : ""}
                    </span>
                    <span className="rounded-full border border-white/15 bg-black px-2 py-0.5 text-[10px] text-zinc-200">
                      {r.verdict || r.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">{r.scenario_text}</p>
                </button>
              ))}
            </div>
          )}

          {/* Instant Zero-Token Preset Launcher */}
          <div className="space-y-2.5">
            <div className="text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
              Quick Sandbox Samples (0 Tokens)
            </div>
            {SANDBOX_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleLaunchPreset(p)}
                className="finova-card flex w-full items-center justify-between gap-2 rounded-xl p-3.5 text-left transition hover:border-white/30"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">{p.title}</div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-400">{p.req.scenario_text}</div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
