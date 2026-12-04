import { Activity, ChevronDown, CircleDot } from "lucide-react";
import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

const stages = [
  { title: "Researcher", agents: ["Researcher"], role: "Retrieves company context and market data." },
  { title: "Persona Architect", agents: ["PersonaArchitect"], role: "Builds the synthetic audience before it sees the decision." },
  { title: "Audience Panels", agents: ["Panels", "CustomerPanel", "InvestorPanel"], role: "Simulates separate customer and investor reactions." },
  { title: "Skeptic", agents: ["Skeptic"], role: "Audits reactions and can request targeted retries." },
  { title: "Analyst", agents: ["Analyst"], role: "Computes scores, themes and paired evidence deterministically." },
  { title: "Strategist", agents: ["Strategist"], role: "Proposes revisions and checks the stated constraint." },
  { title: "Confirmation Pass", agents: ["ConfirmationPass"], role: "Repeats the comparison on the same personas." },
];

export function TabAgentTrace() {
  const { events, budgetSummary, status, traceId } = useMarketMirrorStore();
  const live = status === "running";
  const evidence = events.filter((event) => ["agent_finished", "critique", "revision", "warning", "error"].includes(event.type));

  return (
    <section className="space-y-4" aria-label="Agent trace">
      <div className="finova-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-semibold"><Activity size={17} className="text-sky-300" /> Agent activity</h3>
            <p className="mt-1 text-xs text-zinc-400">Stages are marked from actual run events. Panels and audits may run more than once.</p>
          </div>
          {budgetSummary && <p className="font-mono text-xs text-zinc-300">{budgetSummary.calls_used} model calls · {budgetSummary.elapsed_sec.toFixed(1)} s{budgetSummary.partial ? " · partial" : ""}</p>}
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {stages.map(({ title, agents, role }) => {
            const stageEvents = events.filter((event) => event.agent && agents.includes(event.agent));
            const lastStep = stageEvents.filter((event) => event.type === "agent_started" || event.type === "agent_finished").at(-1);
            const finished = stageEvents.some((event) => event.type === "agent_finished" || event.type === "tool_result");
            const contribution = stageEvents.filter((event) => event.type === "agent_finished" || event.type === "tool_result")
              .filter((event) => event.detail && event.detail !== "Completed").at(-1);
            const inProgress = live && lastStep?.type === "agent_started";
            const label = inProgress ? "Running" : finished ? "Recorded" : stageEvents.length ? "Started" : live ? "Waiting" : "Not recorded";
            return (
              <li key={title} className="rounded-xl border border-white/10 bg-black/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <strong>{title}</strong>
                  <span className={inProgress ? "text-sky-300" : finished ? "text-emerald-300" : "text-zinc-400"}>{label}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{role}</p>
                {contribution && <p className="mt-2 border-t border-white/10 pt-2 text-[11px] leading-relaxed text-zinc-300">{contribution.detail}</p>}
              </li>
            );
          })}
        </ol>
        {traceId && <p className="mt-4 break-all font-mono text-[11px] text-zinc-500">Trace ID: {traceId}</p>}
      </div>

      {evidence.length > 0 && (
        <div className="finova-card rounded-2xl p-5" aria-label="Execution details">
          <h4 className="mb-3 text-sm font-semibold">Decisions and checks</h4>
          <ol className="space-y-2">
            {evidence.slice(-8).reverse().map((event) => {
              const latency = event.payload?.latency_ms;
              return (
                <li key={event.id} className="flex items-start gap-2.5 border-l border-white/15 py-2 pl-3">
                  <CircleDot aria-hidden="true" size={12} className="mt-1 shrink-0 text-sky-300" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">{event.title}{typeof event.round === "number" ? ` · Round ${event.round}` : ""}</p>
                    <p className="mt-1 break-words text-xs text-zinc-400">{event.detail}</p>
                  </div>
                  {typeof latency === "number" && latency > 0 && <span className="font-mono text-[10px] text-zinc-400">{(latency / 1000).toFixed(2)} s</span>}
                </li>
              );
            })}
          </ol>
          {events.some((event) => event.type === "tool_call" || event.type === "tool_result") && (
            <details className="mt-4 border-t border-white/10 pt-3">
              <summary className="cursor-pointer text-xs text-zinc-300"><ChevronDown size={13} className="mr-1 inline" /> Tool activity</summary>
              <ul className="mt-2 space-y-2 text-xs text-zinc-400">
                {events.filter((event) => event.tool).map((event) => <li key={event.id}>{event.agent} · {event.tool}{event.detail ? ` — ${event.detail}` : ""}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
