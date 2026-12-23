import type { Project } from "./model";
type Band = {
  group: number;
  count: number;
  age_band: string;
  income: number | null;
  revenue: number | null;
};
type Evidence = {
  source: string;
  currency: string;
  period: string;
  bands: Band[];
};
export type Audience = {
  industry?: string | null;
  competitor?: string | null;
  evidence?: Evidence | null;
};
export function initialAudience(p: Project): Audience {
  const sector = p.sources.filter((s) => s.research?.industry).at(-1)
    ?.research?.industry;
  return {
    industry: sector
      ? [
          sector.sector,
          sector.purchase_cycle,
          sector.decision_factors,
          sector.barriers,
        ]
          .join(" · ")
          .slice(0, 400)
      : null,
  };
}
export function AudienceForm({
  project,
  groups,
  value,
  update,
}: {
  project: Project;
  groups: { name: string }[];
  value: Audience;
  update: (v: Audience) => void;
}) {
  const e = value.evidence;
  const patch = (v: Partial<Audience>) => update({ ...value, ...v });
  const save = (v: Partial<Evidence>) =>
    e && patch({ evidence: { ...e, ...v } });
  const choices = project.sources.flatMap(
    (s) =>
      s.research?.claims
        .filter((c) => c.topic === "Competition")
        .map((c) => c.quote) ?? [],
  );
  return (
    <div className="researchBox">
      <label>
        Industry and buying context
        <textarea
          maxLength={400}
          value={value.industry ?? ""}
          onChange={(ev) => patch({ industry: ev.target.value || null })}
        />
      </label>
      <label>
        Customer population
        <select
          value={value.competitor == null ? "focal" : "rival"}
          onChange={(ev) =>
            patch({
              competitor: ev.target.value === "rival" ? "" : null,
              evidence: null,
            })
          }
        >
          <option value="focal">Focal market</option>
          <option value="rival">Current customers of a competitor</option>
        </select>
      </label>
      {value.competitor != null && (
        <>
          <label>
            Rival name, current terms and evidence
            <input
              list="alternatives"
              maxLength={400}
              value={value.competitor}
              onChange={(ev) => patch({ competitor: ev.target.value })}
            />
          </label>
          <datalist id="alternatives">
            {choices.map((c, i) => (
              <option key={i} value={c} />
            ))}
          </datalist>
          <p>
            Run a separate study for each rival. Review the group briefs and
            weights for this population. Profiles start with the rival and can
            choose to stay. Retention and reactivation require a focal audience.
          </p>
        </>
      )}
      <label>
        <input
          type="checkbox"
          checked={!!e}
          onChange={(ev) =>
            patch({
              evidence: ev.target.checked
                ? { source: "", period: "", currency: "", bands: [] }
                : null,
            })
          }
        />{" "}
        Use aggregate customer data
      </label>
      {e && (
        <>
          <p>
            Enter one row per observed group and income or age band. Use a
            common currency and reporting period. No personal records. Typical
            income and buying context go to the model. Age and revenue stay in
            the report. Group weights remain assumptions.
          </p>
          <div className="marketFields">
            {(["source", "period", "currency"] as const).map((k) => (
              <label key={k}>
                {k === "currency"
                  ? "Currency code"
                  : k === "period"
                    ? "Revenue period"
                    : "Data source"}
                <input
                  maxLength={k === "currency" ? 3 : 400}
                  value={e[k]}
                  onChange={(ev) =>
                    save({
                      [k]:
                        k === "currency"
                          ? ev.target.value.toUpperCase()
                          : ev.target.value,
                    })
                  }
                />
              </label>
            ))}
          </div>
          {e.bands.map((b, i) => {
            const set = (v: Partial<Band>) =>
              save({
                bands: e.bands.map((r, j) => (j === i ? { ...r, ...v } : r)),
              });
            return (
              <div className="marketFields" key={i}>
                <label>
                  Group
                  <select
                    value={b.group}
                    onChange={(ev) => set({ group: Number(ev.target.value) })}
                  >
                    {groups.map((g, j) => (
                      <option key={j} value={j}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Age band (optional)
                  <input
                    maxLength={30}
                    value={b.age_band}
                    onChange={(ev) => set({ age_band: ev.target.value })}
                  />
                </label>
                {(["count", "income", "revenue"] as const).map((k) => (
                  <label key={k}>
                    {k === "count"
                      ? "Customers"
                      : k === "income"
                        ? "Typical annual income"
                        : "Revenue per customer"}
                    <input
                      type="number"
                      min={k === "count" ? 1 : 0}
                      step={k === "count" ? 1 : "any"}
                      value={b[k] ?? ""}
                      onChange={(ev) =>
                        set({
                          [k]:
                            ev.target.value === "" && k !== "count"
                              ? null
                              : Number(ev.target.value),
                        })
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    save({ bands: e.bands.filter((_, j) => j !== i) })
                  }
                >
                  Remove row
                </button>
              </div>
            );
          })}
          <button
            type="button"
            disabled={!groups.length || e.bands.length >= 200}
            onClick={() =>
              save({
                bands: [
                  ...e.bands,
                  {
                    group: 0,
                    age_band: "",
                    count: 0,
                    income: null,
                    revenue: null,
                  },
                ],
              })
            }
          >
            Add observation
          </button>
          <p>
            Cover every group. Unknown values stay blank. Correlation requires
            at least three represented bands.
          </p>
        </>
      )}
    </div>
  );
}
export function observedSummary(e: Evidence) {
  const total = e.bands.reduce((s, b) => s + b.count, 0);
  const result = [total.toLocaleString() + " observed customers"];
  const ages = new Map<string, number>();
  for (const b of e.bands) {
    const label = b.age_band.trim() || "Unknown age";
    ages.set(label, (ages.get(label) ?? 0) + b.count);
  }
  for (const [label, n] of ages)
    result.push(label + " · " + ((100 * n) / total).toFixed(1) + "%");
  if (e.bands.every((b) => b.income != null))
    result.push(
      "Weighted typical annual income · " +
        e.currency +
        " " +
        (
          e.bands.reduce((s, b) => s + b.income! * b.count, 0) / total
        ).toLocaleString(),
    );
  return result;
}
export function AudienceSummary({
  design,
}: {
  design: Audience & { groups: { name: string }[] };
}) {
  const e = design.evidence;
  return (
    <>
      <p>
        {design.industry}{" "}
        {design.competitor && " · Rival customers of " + design.competitor}
      </p>
      {e && (
        <details>
          <summary>
            {e.source} · {e.period} · {e.currency}
          </summary>
          <p>{observedSummary(e).join(" / ")}</p>
          {e.bands.map((b, i) => (
            <p key={i}>
              {design.groups[b.group].name} · {b.count} customers · Age{" "}
              {b.age_band || "unknown"} · Annual income {b.income ?? "—"} ·
              Revenue per customer {b.revenue ?? "—"}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
