import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import { checkExistingAnalysis } from "../api/liveRunner";
import type { ActivityEvent } from "../types/api";
import { CompanyLogo } from "./CompanyLogo";
import { PERSPECTIVES } from "./DecisionSetup";

function activeAgent(events: ActivityEvent[]): string | null {
  const finished = new Set<string>();
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const { agent, round, type } = events[index];
    if (!agent) continue;
    const key = `${agent}:${round ?? 0}`;
    if (type === "agent_finished") finished.add(key);
    if (type === "agent_started" && !finished.has(key)) return agent.replace(/([a-z])([A-Z])/g, "$1 $2");
  }
  return null;
}

export function AnalysisLoading() {
  const companyName = useMarketMirrorStore((s) => s.companyName);
  const ticker = useMarketMirrorStore((s) => s.ticker);
  const logoUrl = useMarketMirrorStore((s) => s.logoUrl);
  const warming = useMarketMirrorStore((s) => s.status === "waking");
  const perspective = useMarketMirrorStore((s) => PERSPECTIVES[s.mode]);
  const events = useMarketMirrorStore((s) => s.events);
  const runId = useMarketMirrorStore((s) => s.runId);
  const recovery = useMarketMirrorStore((s) => s.runRecovery);
  const comparing = recovery === "comparing" || recovery === "comparison-paused";
  const agent = warming ? null : activeAgent(events);
  const activity = comparing ? "Building the comparison. This can take up to 30 seconds."
    : recovery === "paused" ? "Couldn’t confirm the status of this run"
    : recovery === "checking" ? "Connection interrupted. Checking your run…"
      : warming ? "Connecting to the analysis server"
        : agent ? `${agent} ${agent === "Panels" ? "are" : "is"} running` : "Preparing the next analysis step";

  return (
    <section data-testid={warming ? "waking-server-panel" : "working-analysis-panel"}
      className="analysis-loading mx-auto flex h-full w-full max-w-md flex-col items-center justify-center gap-4 text-center">
      {companyName && <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="lg" />}
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-white">{companyName || "Recovering your analysis"}</h2>
        {companyName && <p className="mt-1 text-sm text-zinc-400">{perspective.title}</p>}
      </div>
      {recovery !== "paused" && recovery !== "comparison-paused" && <div role="progressbar" aria-label={perspective.running} className="analysis-signal w-56 max-w-full">
        <svg viewBox="0 0 240 36" fill="none" aria-hidden="true">
          <path d="M0 18H240" stroke="#26262c" strokeDasharray="2 4" />
          <path d="M0 18H41L52 25L64 11L78 18H105L116 29L128 5L143 24L156 18H183L194 10L206 22L219 18H240" stroke="#45454e" strokeWidth="1.5" />
          <path className="analysis-signal-sweep" pathLength="100" d="M0 18H41L52 25L64 11L78 18H105L116 29L128 5L143 24L156 18H183L194 10L206 22L219 18H240" stroke="#eef1ff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>}
      <p role="status" className="text-sm font-medium text-zinc-200">{activity}</p>
      {recovery ? <p className="text-xs text-zinc-400">This is the original run. No new analysis was started.</p>
        : <p className="text-xs text-zinc-400">Estimated time: 150–250 seconds. Keep this tab open.</p>}
      {recovery === "paused" && runId && (
        <button type="button" onClick={() => void checkExistingAnalysis(runId)} className="review-action">Check run status</button>
      )}
      {comparing && runId && (
        <button type="button" onClick={() => void checkExistingAnalysis(runId, true)} className="review-action">Retry</button>
      )}
    </section>
  );
}
