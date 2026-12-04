import { useMarketMirrorStore } from "../../store/useMarketMirrorStore";

export function TabEvidenceTrail() {
  const { variants, winner, compareData, confirmation } = useMarketMirrorStore();
  const revisions = variants.filter((variant) => variant.round_num > 0);
  const repeat = compareData?.confirmation ?? confirmation;

  return (
    <section className="finova-card rounded-2xl p-5 sm:p-6">
      <h3 className="font-editorial text-xl">Evidence Trail</h3>
      <p className="mt-1 text-sm text-zinc-400">Objections are synthetic reactions explicitly cited by the Strategist. Only the selected strategy is eligible for a repeat check against the original.</p>
      {revisions.length ? (
        <ol className="mt-4 space-y-4">
          {revisions.map((revision) => {
            const evidence = revision.revision_evidence;
            const source = variants.find(({ id }) => id === evidence?.source_variant_id);
            const objection = evidence?.objection;
            const repeated = revision.id === winner?.id && repeat;
            return (
              <li key={revision.id} className="space-y-2 rounded-xl border border-white/10 bg-black p-4">
                <p className="text-[11px] uppercase tracking-wide text-zinc-400">Round {revision.round_num}{source && ` · From ${source.label}`}</p>
                <h4 className="text-sm font-semibold">{revision.label}</h4>
                <p className="text-xs leading-relaxed text-zinc-300"><strong>Recorded objection:</strong> {objection ? `“${objection.quote}” (${objection.panel_type} · ${objection.archetype_name})` : "No verified link was recorded for this revision."}</p>
                <p className="text-xs leading-relaxed text-zinc-300"><strong>Strategist’s change:</strong> {revision.strategy_text}</p>
                {revision.rationale && <p className="text-xs leading-relaxed text-zinc-400">{revision.rationale}</p>}
                <p className="text-xs text-zinc-300"><strong>Repeat check:</strong> {repeated ? (repeated.confirmed ? "Passed against the original" : "Did not pass against the original") : "Not repeated"}{repeated && repeated.repeat_delta != null ? ` · ${repeated.repeat_delta > 0 ? "+" : ""}${repeated.repeat_delta.toFixed(2)} points in the second pass` : ""}</p>
              </li>
            );
          })}
        </ol>
      ) : <p className="mt-4 text-sm text-zinc-400">No revised strategy was scored in this run.</p>}
    </section>
  );
}
