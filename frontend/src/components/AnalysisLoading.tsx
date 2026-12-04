import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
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
  const agent = warming ? null : activeAgent(events);
  const activity = warming ? "Connecting to the analysis server" : agent ? `${agent} ${agent === "Panels" ? "are" : "is"} running` : "Preparing the next analysis step";

  return (
    <section data-testid={warming ? "waking-server-panel" : "working-analysis-panel"}
      className="analysis-loading mx-auto flex h-full w-full max-w-md flex-col items-center justify-center gap-4 text-center">
      <CompanyLogo companyName={companyName} ticker={ticker} logoUrl={logoUrl} size="lg" />
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-white">{companyName}</h2>
        <p className="mt-1 text-sm text-zinc-400">{perspective.title}</p>
      </div>
      <div role="progressbar" aria-label={perspective.running} className="analysis-signal w-56 max-w-full">
        <svg viewBox="0 0 240 36" fill="none" aria-hidden="true">
          <path d="M0 18H240" stroke="#26262c" strokeDasharray="2 4" />
          <path d="M0 18H41L52 25L64 11L78 18H105L116 29L128 5L143 24L156 18H183L194 10L206 22L219 18H240" stroke="#45454e" strokeWidth="1.5" />
          <path className="analysis-signal-sweep" pathLength="100" d="M0 18H41L52 25L64 11L78 18H105L116 29L128 5L143 24L156 18H183L194 10L206 22L219 18H240" stroke="#eef1ff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <p role="status" className="text-sm font-medium text-zinc-200">{activity}</p>
      <p className="text-xs text-zinc-400">Estimated time: 150–250 seconds. Keep this tab open.</p>
    </section>
  );
}
