import { useMarketMirrorStore } from "../store/useMarketMirrorStore";
import type { ConfirmationResult, PilotPlan as PilotPlanData, StrategyVariant } from "../types/api";
import { plainReportText } from "../utils/reportLanguage";
import { signedScore } from "./DecisionScoreBar";

const AGENTS = [
  { name: "Researcher", label: "Researcher", contribution: "Gathered company context and available public market data." },
  { name: "PersonaArchitect", label: "Persona Architect", contribution: "Built the simulated audience used throughout the comparison." },
  { name: "Panels", label: "Audience Panels", contribution: "Collected the simulated customer and investor reactions for the chosen perspective." },
  { name: "Skeptic", label: "Skeptic", contribution: "Checked the simulated reactions for bias and unsupported claims." },
  { name: "Analyst", label: "Analyst", contribution: "Computed audience metrics, alignment scores, and themes from the recorded reactions." },
  { name: "Strategist", label: "Strategist", contribution: "Proposed revisions in response to the audience feedback." },
  { name: "ConfirmationPass", label: "Confirmation Pass", contribution: "Retested the original and selected decisions with the same personas." },
];

function AgentTrace() {
  const events = useMarketMirrorStore((s) => s.events);

  return (
    <section className="border-t border-white/10 pt-3" aria-labelledby="agent-trace-title">
      <h3 id="agent-trace-title" className="font-editorial text-xl font-semibold">Agent Trace</h3>
      <ol className="mt-2 divide-y divide-white/10">
        {AGENTS.map(({ name, label, contribution }) => {
          const completed = events.filter((event) => event.agent === name && (
            event.type === "agent_finished" || (name === "Analyst" && event.tool === "compute_analytics" && event.type === "tool_result")
            || (name === "Researcher" && event.type === "tool_result")
          ));
          const summaries = name === "Analyst" || name === "Researcher" ? [] : completed
            .filter(({ detail }) => detail && detail !== "Completed")
            .map(({ id, round, detail }) => ({ id, round, detail: plainReportText(detail).replace(/confirmed=(True|False)/i, (_, value) => value.toLowerCase() === "true" ? "repeat passed" : "repeat did not pass") }));
          return (
            <li key={name} className="grid gap-1 py-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
              <h4 className="font-semibold text-zinc-100">{label}</h4>
              <div className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">
                <p>{completed.length ? contribution : "No completed step recorded for this run."}</p>
                {summaries.length > 0 && <ul className="mt-1 space-y-1 text-xs text-zinc-400">
                  {summaries.map(({ id, round, detail }) => <li key={id}>{round != null && <strong>Round {round}: </strong>}{detail}</li>)}
                </ul>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function EvidenceTrail({ variants, winner, repeat }: { variants: StrategyVariant[]; winner: StrategyVariant; repeat: ConfirmationResult | null }) {
  const revisions = variants.filter((variant) => variant.round_num > 0);

  return (
    <section className="border-t border-white/10 pt-3" aria-labelledby="evidence-trail-title">
      <h3 id="evidence-trail-title" className="font-editorial text-xl font-semibold">Evidence Trail</h3>
      {revisions.length ? (
        <ol className="mt-2 divide-y divide-white/10">
          {revisions.map((revision) => {
            const selected = revision.id === winner.id;
            const check = selected ? repeat : null;
            const objection = revision.revision_evidence?.objection;
            const source = variants.find(({ id }) => id === revision.revision_evidence?.source_variant_id);
            return (
              <li key={revision.id} className="space-y-2 py-3 [overflow-wrap:anywhere]">
                <h4 className="font-semibold">{plainReportText(revision.label)}{selected && <span className="ml-2 text-xs text-zinc-400">Selected</span>}</h4>
                {source && <p className="text-xs text-zinc-400">Revised from {plainReportText(source.label)}</p>}
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="font-medium">Simulated objection</dt>
                    <dd className="mt-1 text-zinc-300">{objection ? <>“{plainReportText(objection.quote)}”<span className="mt-1 block text-xs text-zinc-400">{plainReportText(objection.archetype_name)} · {plainReportText(objection.panel_type)}</span></> : "No objection was linked to this revision."}</dd>
                  </div>
                  <div>
                    <dt className="font-medium">Strategist’s change</dt>
                    <dd className="mt-1 text-zinc-300">{plainReportText(revision.strategy_text)}</dd>
                    {revision.rationale && <dd className="mt-1 text-xs text-zinc-400">{plainReportText(revision.rationale)}</dd>}
                  </div>
                  <div>
                    <dt className="font-medium">Repeat check</dt>
                    <dd className="mt-1 text-zinc-300">{check ? check.confirmed ? "Held against the original." : "Did not hold against the original." : "This revision was not repeated."}{check?.repeat_delta != null && ` Second-pass lift: ${signedScore(check.repeat_delta)} points.`}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ol>
      ) : <p className="mt-1 text-sm text-zinc-400">No revision was evaluated in this run.</p>}
    </section>
  );
}

function PilotPlan({ plan }: { plan?: PilotPlanData | null }) {
  return (
    <section className="space-y-2 border-t border-white/10 pt-3" aria-labelledby="pilot-plan-title">
      <h3 id="pilot-plan-title" className="font-editorial text-xl font-semibold">Pilot Plan</h3>
      <p className="text-sm text-zinc-400">Suggested pilot, hypothesis</p>
      {plan ? (
        <>
          <p className="text-sm font-semibold">{plainReportText(plan.strategy_label)}</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="font-medium">Who to test with</dt><dd className="mt-1 text-zinc-300">{plainReportText(plan.cohort)}</dd></div>
            <div><dt className="font-medium">What to measure</dt><dd className="mt-1 text-zinc-300"><ul className="list-disc space-y-1 pl-4">{plan.metrics.map((metric) => <li key={metric}>{plainReportText(metric)}</li>)}</ul></dd></div>
            <div><dt className="font-medium">Proposed stop rule</dt><dd className="mt-1 text-amber-100">{plainReportText(plan.stop_rule)}</dd></div>
          </dl>
          {plan.basis ? <p className="text-xs text-zinc-400">Simulated objection to test: “{plainReportText(plan.basis.quote)}”</p>
            : plan.sample_size != null && <p className="text-xs text-zinc-400">Based on {plan.sample_size} simulated panel responses.</p>}
        </>
      ) : <p className="text-sm text-zinc-400">This run has no suggested pilot.</p>}
    </section>
  );
}

export function ReportEvidence({ variants, winner, repeat, plan }: { variants: StrategyVariant[]; winner: StrategyVariant; repeat: ConfirmationResult | null; plan?: PilotPlanData | null }) {
  return (
    <div className="space-y-4">
      <EvidenceTrail variants={variants} winner={winner} repeat={repeat} />
      <PilotPlan plan={plan} />
      <AgentTrace />
    </div>
  );
}
