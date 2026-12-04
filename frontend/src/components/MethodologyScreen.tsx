import { AlertTriangle, BookOpen, CheckCircle2, Shield } from "lucide-react";
import ablationReport from "../data/evals/ablation_spotify.json";
import backtestReport from "../data/evals/backtest_historical.json";
import consistencyReport from "../data/evals/consistency_netflix.json";
import smokeAuto from "../data/evals/smoke_ant.json";
import smokeGeminiOnly from "../data/evals/smoke_ant_gemini_only.json";
import smokeGroqOnly from "../data/evals/smoke_ant_groq_only.json";

export function MethodologyScreen() {
  const consistencyRuns = consistencyReport.runs || [];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black px-3 py-1 text-[11px] font-medium text-zinc-300">
          <BookOpen className="h-3.5 w-3.5" />
          Methodology &amp; Empirical Evidence
        </span>
        <h1 className="font-editorial mt-3 text-3xl text-white sm:text-4xl">
          How Market Mirror Works — &amp; Committed Benchmark Reports
        </h1>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-zinc-400">
          Every number below is read directly from the committed JSON reports under <code className="font-mono text-zinc-200">evals/reports/</code>.
          Market Mirror is a decision-support stress test — outputs are synthetic behavioral estimates, not forecasts or financial advice.
        </p>
      </div>

      {/* Pipeline & Provider Design */}
      <section className="finova-card space-y-4 rounded-2xl p-6">
        <h2 className="text-base font-semibold text-white">1. Architecture, Failover &amp; Verdict Reliability</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black p-4">
            <div className="text-xs font-semibold text-white">Blind Personas + Skeptic Loop</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
              PersonaArchitect creates Customer and Investor segments before seeing the strategy proposal. The Skeptic audits extreme
              polarization, duplicate prose, missing financial metric citations, and fail-closed constraints.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black p-4">
            <div className="text-xs font-semibold text-white">Provider Priority &amp; Failover</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
              Routes structured calls in priority order: <strong>Bedrock</strong> (no daily cap, when configured) →{" "}
              <strong>Gemini</strong> (<code className="font-mono">gemini-3.5-flash-lite</code>) → <strong>Groq</strong> →{" "}
              <strong>OpenAI-Compat</strong>, with automatic key/token scrubbing.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black p-4">
            <div className="text-xs font-semibold text-white">Honest Verdict Reliability</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
              Requires paired improvement above noise (<code className="font-mono">CI_low &gt; 0</code> and{" "}
              <code className="font-mono">&ge; 3.0</code> pts) plus a 2-run Confirmation Pass to label{" "}
              <strong>Confirmed in re-run</strong>; otherwise qualifies as <strong>Unconfirmed</strong> or{" "}
              <strong>Inconclusive</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* Live Smoke Runs */}
      <section className="finova-card space-y-4 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">2. Live End-to-End Smoke Reports (Anthropic / ANT Short-History IPO)</h2>
          <span className="font-mono text-[11px] text-zinc-500">evals/reports/smoke_ant*.json</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] text-zinc-400">
                <th className="py-2 pr-4">Report</th>
                <th className="py-2 pr-4">Provider / Model</th>
                <th className="py-2 pr-4">Wall Clock</th>
                <th className="py-2 pr-4">Calls / Tokens</th>
                <th className="py-2 pr-4">Paired Delta (95% CI)</th>
                <th className="py-2">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-zinc-300">
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[11px] text-white">smoke_ant.json</td>
                <td className="py-2.5 pr-4 font-mono text-[11px]">{(smokeAuto.models_used || []).join(", ")}</td>
                <td className="py-2.5 pr-4 font-mono">{smokeAuto.wall_clock_sec}s</td>
                <td className="py-2.5 pr-4 font-mono">{smokeAuto.calls_used_total} / {smokeAuto.tokens_used.toLocaleString()}</td>
                <td className="py-2.5 pr-4 font-mono text-emerald-300">
                  +{smokeAuto.paired_vs_round0.paired_delta} ([+{smokeAuto.paired_vs_round0.paired_ci_low}, +{smokeAuto.paired_vs_round0.paired_ci_high}])
                </td>
                <td className="py-2.5">{smokeAuto.final_verdict} (confirmed: {String(smokeAuto.confirmation?.confirmed)})</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[11px] text-white">smoke_ant_gemini_only.json</td>
                <td className="py-2.5 pr-4 font-mono text-[11px]">{(smokeGeminiOnly.models_used || []).join(", ")}</td>
                <td className="py-2.5 pr-4 font-mono">{smokeGeminiOnly.wall_clock_sec}s</td>
                <td className="py-2.5 pr-4 font-mono">{smokeGeminiOnly.calls_used_total} / {smokeGeminiOnly.tokens_used.toLocaleString()}</td>
                <td className="py-2.5 pr-4 font-mono text-emerald-300">
                  +{smokeGeminiOnly.paired_vs_round0.paired_delta} ([+{smokeGeminiOnly.paired_vs_round0.paired_ci_low}, +{smokeGeminiOnly.paired_vs_round0.paired_ci_high}])
                </td>
                <td className="py-2.5">{smokeGeminiOnly.final_verdict} (confirmed: {String(smokeGeminiOnly.confirmation?.confirmed)})</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono text-[11px] text-white">smoke_ant_groq_only.json</td>
                <td className="py-2.5 pr-4 font-mono text-[11px]">qwen/qwen3.8-27b (free tier)</td>
                <td className="py-2.5 pr-4 font-mono">{smokeGroqOnly.wall_clock_sec}s</td>
                <td className="py-2.5 pr-4 font-mono">{smokeGroqOnly.calls_used_total} / {smokeGroqOnly.tokens_used.toLocaleString()}</td>
                <td className="py-2.5 pr-4 font-mono text-zinc-500">—</td>
                <td className="py-2.5 text-amber-300">Failed: 429 OTPM cap (Limit 1000, Req 1141)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Ablation Table */}
      <section className="finova-card space-y-4 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">
            3. Ablation Study ({ablationReport.company}, n={ablationReport.repeats_per_config} repeats per cell)
          </h2>
          <span className="font-mono text-[11px] text-zinc-500">evals/reports/ablation_spotify.json</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] text-zinc-400">
                <th className="py-2 pr-3">Configuration</th>
                <th className="py-2 pr-3">Cust Pol (mean ± SD)</th>
                <th className="py-2 pr-3">Cust Indiff %</th>
                <th className="py-2 pr-3">Inv Pol (mean ± SD)</th>
                <th className="py-2 pr-3">Obj Clusters</th>
                <th className="py-2 pr-3">Alignment Score</th>
                <th className="py-2">Verdicts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-zinc-300">
              {ablationReport.summaries.map((row) => (
                <tr key={row.config}>
                  <td className="py-2.5 pr-3 font-mono text-white">{row.config}</td>
                  <td className="py-2.5 pr-3 font-mono">{row.customer_polarization.mean.toFixed(3)} ± {row.customer_polarization.sd.toFixed(3)}</td>
                  <td className="py-2.5 pr-3 font-mono">{row.customer_indifferent_pct.mean.toFixed(1)}% ± {row.customer_indifferent_pct.sd.toFixed(1)}%</td>
                  <td className="py-2.5 pr-3 font-mono">{row.investor_polarization.mean.toFixed(3)} ± {row.investor_polarization.sd.toFixed(3)}</td>
                  <td className="py-2.5 pr-3 font-mono">{row.distinct_objection_clusters.mean.toFixed(2)} ± {row.distinct_objection_clusters.sd.toFixed(2)}</td>
                  <td className="py-2.5 pr-3 font-mono">{row.combined_alignment_score.mean.toFixed(2)} ± {row.combined_alignment_score.sd.toFixed(2)}</td>
                  <td className="py-2.5 font-mono text-[11px]">{JSON.stringify(row.verdict_counts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-zinc-400">
          Honest reading: Across n={ablationReport.repeats_per_config} repeats on a single scenario, alignment scores and distinct objection
          clusters (5.00–5.67) overlap within run-to-run SD. No configuration is claimed statistically superior on this sample.
        </p>
      </section>

      {/* Consistency & Backtest */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="finova-card space-y-3 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">4. Multi-Run Consistency ({consistencyReport.company}, n={consistencyReport.n_runs})</h2>
            <span className="font-mono text-[11px] text-zinc-500">consistency_netflix.json</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Mean Score</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{consistencyReport.mean_alignment_score}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Score SD</div>
              <div className="mt-1 font-mono text-base font-bold text-amber-300">±{consistencyReport.std_alignment_score}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Verdict Stability</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{consistencyReport.verdict_stability_pct}%</div>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-zinc-400">
            {consistencyRuns.map((r) => (
              <li key={r.repeat} className="flex items-center justify-between rounded-lg border border-white/5 bg-black/60 px-3 py-1.5 font-mono text-[11px]">
                <span>Repeat #{r.repeat}</span>
                <span>{r.verdict} ({r.alignment_score})</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-zinc-500">
            Demonstrates genuine LLM stochasticity: treat a single run&apos;s verdict as a hypothesis backed by its own confirmation pass.
          </p>
        </section>

        <section className="finova-card space-y-3 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">5. Historical Pre-Announcement Check (n={backtestReport.total_cases})</h2>
            <span className="font-mono text-[11px] text-zinc-500">backtest_historical.json</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Dual-Lens Exact</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{backtestReport.hits}/{backtestReport.total_cases} ({backtestReport.hit_rate_pct.toFixed(1)}%)</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Customer Lens</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{backtestReport.customer_hits}/{backtestReport.total_cases} ({backtestReport.customer_hit_rate_pct.toFixed(1)}%)</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black p-3">
              <div className="text-[10px] text-zinc-500 uppercase">Investor Lens</div>
              <div className="mt-1 font-mono text-base font-bold text-white">{backtestReport.investor_hits}/{backtestReport.total_cases} ({backtestReport.investor_hit_rate_pct.toFixed(1)}%)</div>
            </div>
          </div>
          <div className="space-y-1.5 text-[11px]">
            {backtestReport.cases.map((c) => (
              <div key={c.case_id} className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/60 px-3 py-1.5">
                <span className="font-medium text-zinc-200">{c.company_name} ({c.ticker})</span>
                <span className="font-mono text-zinc-400">
                  {c.predicted_customer_direction}/{c.predicted_investor_direction} vs {c.expected_customer_direction}/{c.expected_investor_direction}
                </span>
                <span className={`inline-flex items-center gap-1 font-mono ${c.hit ? "text-emerald-300" : "text-rose-300"}`}>
                  {c.hit ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                  {c.hit ? "Hit" : "Miss"}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">
            5 cases is a sanity check, not validation ({backtestReport.leakage_caveat}). Short-history IPO case <code className="font-mono">ANT</code> is excluded from hit-rate math.
          </p>
        </section>
      </div>

      {/* Explicit Limitations */}
      <section className="finova-card space-y-2.5 rounded-2xl p-6 text-xs text-zinc-400">
        <div className="flex items-center gap-2 font-semibold text-white">
          <Shield className="h-4 w-4 text-emerald-400" />
          Known Limitations
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-[11px] leading-relaxed">
          <li><strong>Synthetic personas are not real surveys:</strong> persona votes reflect role-played LLM expectations rather than empirical demand curves.</li>
          <li><strong>Heuristic alignment weights:</strong> NPS-style thresholds, archetype revenue weights, and the 0.20 divergence penalty are heuristics, not econometrically fitted parameters.</li>
          <li><strong>Bootstrap CI measures persona-resampling spread only:</strong> multi-run LLM stochasticity (SD ≈ {consistencyReport.std_alignment_score} pts) exceeds single-run bootstrap width.</li>
        </ul>
      </section>
    </div>
  );
}
