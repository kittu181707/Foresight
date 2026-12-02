import { AlertTriangle, CheckCircle2, Download, ShieldAlert } from "lucide-react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { downloadRunExport } from "../../api/client";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabCompare() {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const runId = useMarketMirrorStore((s) => s.runId);
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  const round0 = variants[0] || null;
  const compare = useMarketMirrorStore((s) => s.compareData);
  const confirmation = compare?.confirmation ?? useMarketMirrorStore((s) => s.confirmation);
  const constraintWarning = compare?.constraint_warning || useMarketMirrorStore((s) => s.constraintWarning);

  if (!winner || !round0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        Alignment Matrix and Round 0 vs. Winner paired comparison will appear once the loop completes.
      </div>
    );
  }

  const handleDownloadBrief = async () => {
    let mdText = "";
    if (engineMode === "live" && runId && !runId.startsWith("sandbox-")) {
      mdText = await downloadRunExport(runId);
    } else {
      mdText = [
        `# Market Mirror Strategy Brief — ${companyName}`,
        "",
        "> **Disclaimer:** Synthetic behavioral simulation only. Not investment advice.",
        "",
        `## Round 0: ${round0.label}`,
        round0.strategy_text,
        "",
        `## Winning Strategy: ${winner.label} (Round ${winner.round_num})`,
        winner.strategy_text,
        "",
        `- **Final Verdict:** ${winner.alignment?.verdict} (${winner.alignment?.quadrant})`,
        `- **Paired Delta:** ${compare ? `${compare.deltas.paired_delta >= 0 ? "+" : ""}${compare.deltas.paired_delta} (95% CI [${compare.deltas.paired_ci_low}, ${compare.deltas.paired_ci_high}])` : "N/A"}`,
        `- **Confirmation:** ${confirmation ? `2-run confirmed_delta=${confirmation.confirmed_delta}` : "unconfirmed (single run)"}`,
      ].join("\n");
    }
    const blob = new Blob([mdText], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `market-mirror-${companyName.toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scatterData = variants
    .filter((v) => v.alignment && v.alignment.customer_score != null && v.alignment.investor_score != null)
    .map((v) => ({
      name: v.label,
      customer: v.alignment!.customer_score!,
      investor: v.alignment!.investor_score!,
    }));

  const deltas = compare?.deltas;

  return (
    <div className="space-y-6">
      {/* Warning Banners */}
      {constraintWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <strong>Constraint Alert:</strong> {constraintWarning}
          </div>
        </div>
      )}

      {winner.audit_unresolved && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Audit Warning:</strong> Skeptic re-audit remained unresolved on the winning variant.
          </div>
        </div>
      )}

      {/* Verdict & Export Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-slate-900 to-indigo-950/50 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-500/20 px-3 py-0.5 text-xs font-semibold text-indigo-300">
              Verdict: {winner.alignment?.verdict || "N/A"}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-0.5 text-xs text-slate-300">
              {winner.alignment?.quadrant}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-0.5 text-xs text-slate-300">
              Constraint: {winner.constraint_status}
            </span>
          </div>
          <h2 className="mt-2 text-xl font-bold text-white">{winner.label}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">{winner.strategy_text}</p>
        </div>

        <button
          type="button"
          onClick={handleDownloadBrief}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:border-indigo-500"
        >
          <Download className="h-4 w-4" />
          Export Markdown Brief
        </button>
      </div>

      {/* Paired Comparison Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Paired Alignment Delta</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">
            {deltas ? `${deltas.paired_delta >= 0 ? "+" : ""}${deltas.paired_delta}` : "—"}
          </div>
          <div className="text-[11px] text-slate-400">
            {deltas ? `Shared n=${deltas.paired_n} · 95% CI [${deltas.paired_ci_low}, ${deltas.paired_ci_high}]` : "Single strategy"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Improved Beyond Noise?</div>
          <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-white">
            {deltas?.improved_beyond_noise ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-400" /> Yes
              </>
            ) : (
              "No / Same"
            )}
          </div>
          <div className="text-[11px] text-slate-400">
            Heuristic threshold &ge; {deltas?.min_effect_points ?? 3.0} pts
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Winner Confirmation Pass</div>
          <div className="mt-1 text-lg font-bold text-white">
            {confirmation
              ? `${confirmation.confirmed_delta >= 0 ? "+" : ""}${confirmation.confirmed_delta} (${confirmation.confirmed ? "Confirmed" : "Not Confirmed"})`
              : "Unconfirmed (single run)"}
          </div>
          <div className="text-[11px] text-slate-400">
            {confirmation ? `2-run means: R0 ${confirmation.round0_mean} vs Win ${confirmation.winner_mean}` : "Skipped or single round"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400">Single-Run Resampling Spread</div>
          <div className="mt-1 text-2xl font-bold text-slate-200">
            &plusmn;{winner.alignment?.score_spread_std ?? 0}
          </div>
          <div className="text-[11px] text-slate-400">Persona resampling spread (not LLM run variance)</div>
        </div>
      </div>

      {/* Round 0 vs Winner Text & Quadrant Scatter */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h3 className="text-sm font-semibold text-white">Round 0 vs. Winner Side-by-Side</h3>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Round 0 (Baseline)</span>
              <span>
                Score: {round0.alignment?.combined_alignment_score} · Coverage: {round0.coverage_pct}%
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-200">{round0.strategy_text}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span>Winner (Round {winner.round_num})</span>
              <span>
                Score: {winner.alignment?.combined_alignment_score} · Coverage: {winner.coverage_pct}%
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-100">{winner.strategy_text}</p>
            {winner.constraint_note && (
              <p className="mt-2 text-[11px] text-slate-400">Constraint note: {winner.constraint_note}</p>
            )}
          </div>
        </div>

        {scatterData.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">Main Street vs. Wall Street Quadrant</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis type="number" dataKey="customer" name="Customer Score" domain={[-100, 100]} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <YAxis type="number" dataKey="investor" name="Investor Score" domain={[-100, 100]} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                  <ReferenceLine x={5} stroke="#475569" strokeDasharray="3 3" />
                  <ReferenceLine y={5} stroke="#475569" strokeDasharray="3 3" />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155" }} />
                  <Scatter name="Strategy Variants" data={scatterData} fill="#6366f1" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
