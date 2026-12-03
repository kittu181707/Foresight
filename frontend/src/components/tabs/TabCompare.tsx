import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, RotateCcw, ShieldAlert } from "lucide-react";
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
import { runLiveSimulation } from "../../api/liveRunner";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";
import { runSandboxSimulation } from "../../utils/sandboxSimulator";

export function TabCompare() {
  const engineMode = useMarketMirrorStore((s) => s.engineMode);
  const runId = useMarketMirrorStore((s) => s.runId);
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const mode = useMarketMirrorStore((s) => s.mode);
  const personas = useMarketMirrorStore((s) => s.personas);
  const userConstraint = useMarketMirrorStore((s) => s.userConstraint);
  const geminiKey = useMarketMirrorStore((s) => s.geminiKey);
  const groqKey = useMarketMirrorStore((s) => s.groqKey);
  const variants = useMarketMirrorStore((s) => s.variants);
  const winner = useMarketMirrorStore((s) => s.winner) || variants.find((v) => v.is_winner) || variants[variants.length - 1] || null;
  const round0 = variants[0] || null;
  const compare = useMarketMirrorStore((s) => s.compareData);
  const confirmation = compare?.confirmation ?? useMarketMirrorStore((s) => s.confirmation);
  const constraintWarning = compare?.constraint_warning || useMarketMirrorStore((s) => s.constraintWarning);
  const [resimulating, setResimulating] = useState(false);

  if (!winner || !round0) {
    return (
      <div className="finova-card rounded-2xl p-8 text-center text-xs text-zinc-500">
        Strategic Playbook, Alignment Quadrant, and Round 0 vs. Winner comparison will appear once the loop completes.
      </div>
    );
  }

  const handleResimulateWinner = async () => {
    setResimulating(true);
    try {
      const req = {
        company_name: companyName,
        ticker,
        mode,
        scenario_text: winner.strategy_text,
        population_size: Math.max(16, personas.length || 16),
        max_rounds: 2,
        use_skeptic: true,
        blind_personas: true,
        user_constraint: userConstraint || null,
      };
      if (engineMode === "live") {
        await runLiveSimulation(req, { geminiKey, groqKey });
      } else {
        await runSandboxSimulation(req);
      }
    } finally {
      setResimulating(false);
    }
  };

  const handleDownloadBrief = async () => {
    const isSandbox = Boolean((runId && runId.startsWith("sandbox-")) || engineMode === "sandbox");
    let mdText = "";
    if (!isSandbox && runId) {
      mdText = await downloadRunExport(runId);
    } else {
      mdText = [
        `# Market Mirror Strategy Brief — ${companyName}`,
        "",
        "> **SAMPLE DATA — zero-token sandbox, not a real simulation.**",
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
  const customerScore = winner.alignment?.customer_score;
  const investorScore = winner.alignment?.investor_score;
  const scoreGap = customerScore != null && investorScore != null ? Math.abs(customerScore - investorScore) : null;
  const honestVerdict = !confirmation?.confirmed || Boolean(deltas && deltas.paired_ci_low <= 0 && deltas.paired_ci_high >= 0)
    ? "Inconclusive"
    : winner.alignment?.verdict || "Inconclusive";

  return (
    <div className="space-y-6">
      {constraintWarning && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <strong>Constraint Alert:</strong> {constraintWarning}
          </div>
        </div>
      )}

      {winner.audit_unresolved && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Audit Warning:</strong> Skeptic re-audit remained unresolved on the winning variant.
          </div>
        </div>
      )}

      {/* Brushed Metallic Verdict Banner */}
      <div className="metallic-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 sm:p-7">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-zinc-100 px-3 py-0.5 text-[10px] font-semibold tracking-wider text-zinc-950 uppercase">
              Verdict: {honestVerdict}
            </span>
            <span className="rounded-full border border-white/15 bg-black px-3 py-0.5 text-[11px] text-zinc-200">
              {winner.alignment?.quadrant}
            </span>
            <span className="rounded-full border border-white/15 bg-black px-3 py-0.5 font-mono text-[11px] text-zinc-300">
              Constraint: {winner.constraint_status}
            </span>
          </div>
          <h2 className="font-editorial mt-3 text-2xl text-white sm:text-3xl">{winner.label}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-black/60 p-3"><div className="text-[10px] uppercase tracking-wider text-zinc-500">Customer score</div><div className="mt-1 font-mono text-xl text-white">{customerScore == null ? "—" : `${customerScore >= 0 ? "+" : ""}${customerScore}`}</div></div>
            <div className="rounded-xl border border-white/10 bg-black/60 p-3"><div className="text-[10px] uppercase tracking-wider text-zinc-500">Investor score</div><div className="mt-1 font-mono text-xl text-white">{investorScore == null ? "—" : `${investorScore >= 0 ? "+" : ""}${investorScore}`}</div></div>
            <div className="rounded-xl border border-white/10 bg-black/60 p-3"><div className="text-[10px] uppercase tracking-wider text-zinc-500">Score gap</div><div className="mt-1 font-mono text-xl text-amber-200">{scoreGap == null ? "—" : scoreGap}</div></div>
          </div>
          <p className="mt-2 text-xs text-zinc-400">Combined score: <span className="font-mono text-zinc-200">{winner.alignment?.combined_alignment_score ?? "—"}</span> · Objective: <span className="capitalize">{winner.alignment?.objective || "balanced"}</span></p>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-300">{winner.strategy_text}</p>
          <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-100"><strong>Hypothesis, not a forecast.</strong> What would change our mind: observe real retention, revenue, margin, and market response after launch.</div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleResimulateWinner}
            disabled={resimulating}
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black px-4 py-2.5 text-xs font-semibold text-white transition hover:border-white/50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Re-Simulate Winner
          </button>
          <button
            type="button"
            onClick={handleDownloadBrief}
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown Brief
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="finova-card rounded-2xl p-4"><div className="text-[11px] uppercase tracking-wider text-zinc-500">Run-to-run variance</div><div className="mt-1 font-mono text-xl text-white">SD 11.06</div><div className="mt-1 text-[11px] text-zinc-500">Netflix, n=3 · consistency_netflix.json</div></div>
        <div className="finova-card rounded-2xl p-4"><div className="text-[11px] uppercase tracking-wider text-zinc-500">Evidence status</div><div className="mt-1 text-sm text-zinc-200">{honestVerdict === "Inconclusive" ? "Confirmation or paired CI is insufficient for a confident verdict." : "Confirmation passed and the paired interval excludes zero."}</div></div>
      </div>

      {/* Paired Comparison Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">Paired Alignment Delta</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-300">
            {deltas ? `${deltas.paired_delta >= 0 ? "+" : ""}${deltas.paired_delta}` : "—"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            {deltas ? `n=${deltas.paired_n} · 95% CI [${deltas.paired_ci_low}, ${deltas.paired_ci_high}]` : "Single strategy"}
          </div>
        </div>

        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">Improved Beyond Noise?</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-lg font-bold text-white">
            {deltas?.improved_beyond_noise ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-400" /> Yes
              </>
            ) : (
              "No / Same"
            )}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            Heuristic &ge; {deltas?.min_effect_points ?? 3.0} pts
          </div>
        </div>

        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">Winner Confirmation Pass</div>
          <div className="mt-1.5 font-mono text-base font-bold text-white">
            {confirmation
              ? `${confirmation.confirmed_delta >= 0 ? "+" : ""}${confirmation.confirmed_delta} (${confirmation.confirmed ? "Confirmed" : "Not Confirmed"})`
              : "Unconfirmed (single run)"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            {confirmation ? `R0 ${confirmation.round0_mean} vs Win ${confirmation.winner_mean}` : "Skipped or single round"}
          </div>
        </div>

        <div className="finova-card rounded-2xl p-4">
          <div className="text-[11px] tracking-wider text-zinc-500 uppercase">Single-Run Resampling Spread</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-zinc-200">
            &plusmn;{winner.alignment?.score_spread_std ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Persona resampling spread (not LLM run variance)</div>
        </div>
      </div>

      {/* Round 0 vs Winner Side-by-Side & Quadrant */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="finova-card space-y-3 rounded-2xl p-5">
          <h3 className="font-editorial text-xl text-white">Round 0 vs. Winner Side-by-Side</h3>
          <div className="rounded-xl border border-white/10 bg-black p-4">
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>ROUND 0 (BASELINE)</span>
              <span>
                Score: {round0.alignment?.combined_alignment_score} · Cov: {round0.coverage_pct}%
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{round0.strategy_text}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-4">
            <div className="flex items-center justify-between font-mono text-[11px] text-emerald-300">
              <span>WINNER (ROUND {winner.round_num})</span>
              <span>
                Score: {winner.alignment?.combined_alignment_score} · Cov: {winner.coverage_pct}%
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-100">{winner.strategy_text}</p>
            {winner.constraint_note && (
              <p className="mt-2 text-[11px] text-zinc-400">Constraint note: {winner.constraint_note}</p>
            )}
          </div>
        </div>

        {scatterData.length > 0 && (
          <div className="finova-card rounded-2xl p-5">
            <h3 className="font-editorial mb-3 text-xl text-white">Main Street vs. Wall Street Quadrant</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#18181b" />
                  <XAxis type="number" dataKey="customer" name="Customer Score" domain={[-100, 100]} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                  <YAxis type="number" dataKey="investor" name="Investor Score" domain={[-100, 100]} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                  <ReferenceLine x={5} stroke="#3f3f46" strokeDasharray="3 3" />
                  <ReferenceLine y={5} stroke="#3f3f46" strokeDasharray="3 3" />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ backgroundColor: "#0a0a0d", borderColor: "rgba(255,255,255,0.15)", color: "#fff" }} />
                  <Scatter name="Strategy Variants" data={scatterData} fill="#ffffff" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
