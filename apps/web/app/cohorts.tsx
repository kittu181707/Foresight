import { useId } from "react";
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
          .filter((part) => part?.trim())
          .join(" · ")
          .slice(0, 400)
      : null,
  };
}
const emptyBand = (group: number): Band => ({
  group,
  age_band: "",
  count: 0,
  income: null,
  revenue: null,
});
export function audienceIssue(
  value: Audience,
  groups: { name: string }[],
  behavior = "purchase",
): string {
  if (value.industry != null && !value.industry.trim())
    return "Enter the industry context or clear this field.";
  if (value.competitor != null) {
    if (["retention", "reactivation"].includes(behavior))
      return "Choose the focal market for retention or reactivation.";
    if (!value.competitor.trim())
      return "Describe the rival and current offer.";
  }
  const e = value.evidence;
  if (!e) return "";
  if (!groups.length)
    return "Describe the audience before adding observations.";
  if (!e.source.trim() || !e.period.trim())
    return "Enter the source and reporting period.";
  if (!/^[A-Z]{3}$/.test(e.currency))
    return "Enter a three-letter currency code.";
  for (const [i, b] of e.bands.entries()) {
    const label = "Observation " + (i + 1) + " · ";
    if (!groups[b.group]) return label + "Select an available group.";
    if (!Number.isInteger(b.count) || b.count < 1 || b.count > 1e9)
      return label + "Enter a whole customer count from 1 to 1,000,000,000.";
    if (
      [b.income, b.revenue].some(
        (v) => v != null && (!Number.isFinite(v) || v < 0 || v > 1e15),
      )
    )
      return (
        label +
        "Enter nonnegative amounts up to 1 quadrillion or leave them blank."
      );
  }
  const missing = groups.findIndex(
    (_, i) => !e.bands.some((b) => b.group === i),
  );
  if (missing >= 0)
    return (
      "Add an observation for " +
      (groups[missing].name || "group " + (missing + 1)) +
      "."
    );
  return "";
}
export function AudienceForm({
  project,
  behavior = "purchase",
  groups,
  value,
  update,
}: {
  project: Project;
  behavior?: string;
  groups: { name: string }[];
  value: Audience;
  update: (v: Audience) => void;
}) {
  const e = value.evidence;
  const issue = audienceIssue(value, groups, behavior);
  const listId = useId();
  const clearRows = () =>
    !e ||
    !(
      e.source ||
      e.currency ||
      e.period ||
      e.bands.some(
        (b) => b.age_band || b.count || b.income != null || b.revenue != null,
      )
    ) ||
    window.confirm("This clears the entered customer data. Continue?");
  const unrepresented = groups.findIndex(
    (_, i) => !e?.bands.some((b) => b.group === i),
  );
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
    <div className="researchBox audienceSetup">
      <h3>Audience context</h3>
      <label>
        Industry and buying context (optional)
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
            clearRows() &&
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
              list={listId}
              maxLength={400}
              value={value.competitor}
              onChange={(ev) => patch({ competitor: ev.target.value })}
            />
          </label>
          <datalist id={listId}>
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
      <label className="studyToggle">
        <input
          type="checkbox"
          checked={!!e}
          onChange={(ev) =>
            (ev.target.checked || clearRows()) &&
            patch({
              evidence: ev.target.checked
                ? {
                    source: "",
                    period: "",
                    currency: "",
                    bands: groups.map((_, i) => emptyBand(i)),
                  }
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
              <fieldset className="studyBand" key={i}>
                <legend>Observation {i + 1}</legend>
                <div className="marketFields">
                  <label>
                    Group
                    <select
                      value={b.group}
                      onChange={(ev) => set({ group: Number(ev.target.value) })}
                    >
                      {groups.map((g, j) => (
                        <option key={j} value={j}>
                          {g.name || "Group " + (j + 1)}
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
                        max={k === "count" ? 1e9 : 1e15}
                        value={k === "count" && !b.count ? "" : (b[k] ?? "")}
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
                </div>
                <button
                  className="removeBand"
                  aria-label={"Remove observation " + (i + 1)}
                  type="button"
                  onClick={() =>
                    save({ bands: e.bands.filter((_, j) => j !== i) })
                  }
                >
                  Remove row
                </button>
              </fieldset>
            );
          })}
          <button
            className="secondary"
            type="button"
            disabled={!groups.length || e.bands.length >= 200}
            onClick={() =>
              save({
                bands: [
                  ...e.bands,
                  emptyBand(unrepresented < 0 ? 0 : unrepresented),
                ],
              })
            }
          >
            + Add observation
          </button>
          <p className="hint">
            Leave unknown amounts blank. Income correlation requires three
            represented bands with varying income. Revenue weights require
            revenue for every band.
          </p>
          {!issue && (
            <p className="studyPreview">{observedSummary(e).join(" · ")}</p>
          )}
        </>
      )}
      <div role="status" className="caution">
        {issue}
      </div>
    </div>
  );
}
type SavedEvidence = Omit<Evidence, "currency" | "bands"> & {
  currency: string | null;
  bands: (Omit<Band, "group"> & {
    group: number | null;
    location?: string | null;
  })[];
};
export function observedSummary(e: SavedEvidence) {
  const total = e.bands.reduce((s, b) => s + b.count, 0);
  const result = [
    e.bands[0]?.group == null
      ? "Reported customer shares · sample size unknown"
      : total.toLocaleString() + " observed customers",
  ];
  const ages = new Map<string, number>();
  for (const b of e.bands) {
    const label =
      [b.age_band.trim(), b.location].filter(Boolean).join(" · ") ||
      "Unknown age";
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
  design: Omit<Audience, "evidence"> & {
    evidence?: SavedEvidence | null;
    groups: { name: string }[];
  };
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
            {e.source} · {e.period}
            {e.currency && " · " + e.currency}
          </summary>
          <p>{observedSummary(e).join(" / ")}</p>
          {e.bands.map((b, i) => (
            <p key={i}>
              {b.group == null
                ? [b.location || "Overall audience", b.count / 100 + "%"].join(
                    " · ",
                  )
                : design.groups[b.group].name +
                  " · " +
                  b.count +
                  " customers"}{" "}
              · Age {b.age_band || "unknown"} · Annual income {b.income ?? "—"}{" "}
              · Revenue per customer {b.revenue ?? "—"}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
