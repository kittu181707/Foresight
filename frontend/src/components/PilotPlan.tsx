import type { PilotPlan as PilotPlanData } from "../types/api";

export function PilotPlan({ plan }: { plan?: PilotPlanData | null }) {
  return (
    <section className="finova-card space-y-4 rounded-2xl p-5 sm:p-6" aria-labelledby="pilot-heading">
      <div>
        <h3 id="pilot-heading" className="font-editorial text-xl">Pilot Plan</h3>
        <p className="mt-1 text-xs text-zinc-400"><strong>Suggested pilot — hypothesis.</strong> The stop threshold is a design choice, not a simulated result.</p>
      </div>
      {plan ? (
        <>
          <p className="text-sm"><strong>{plan.strategy_label}</strong></p>
          {plan.basis ? (
            <blockquote className="border-l border-white/25 pl-3 text-xs text-zinc-300">
              <p>“{plan.basis.quote}”</p>
              <cite className="mt-1 block not-italic text-zinc-400">Synthetic {plan.basis.panel_type} objection · {plan.basis.archetype_name}</cite>
            </blockquote>
          ) : plan.sample_size != null && <p className="text-xs text-zinc-400">Based on segment scores from {plan.sample_size} synthetic panel responses.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div><h4 className="text-sm font-semibold">Who to test</h4><p className="mt-1 text-xs leading-relaxed text-zinc-300">{plan.cohort}</p></div>
            <div><h4 className="text-sm font-semibold">What to measure</h4><ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-zinc-300">{plan.metrics.map((metric) => <li key={metric}>{metric}</li>)}</ul></div>
          </div>
          <p className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-amber-100"><strong>Proposed stop rule:</strong> {plan.stop_rule}</p>
        </>
      ) : <p className="text-sm text-zinc-400">No pilot plan was recorded for this report.</p>}
    </section>
  );
}
