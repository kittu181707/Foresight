import { useId } from "react";
import { Building2, Plus, Trash2, Users } from "lucide-react";
import type { Project } from "./model";
import { LiftCard, StatusPill } from "./motion-ui";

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
  const isRival = value.competitor != null;
  return (
    <LiftCard accent="violet" padding="md" className="audienceSetup">
      <div className="fs-card-head fs-wrap">
        <div className="fs-row">
          <span
            className="fs-pill"
            data-tone="violet"
            style={{ padding: 7, borderRadius: 10 }}
            aria-hidden="true"
          >
            <Users size={15} />
          </span>
          <div>
            <h3 style={{ margin: 0, fontSize: 15.5 }}>Audience context</h3>
            <p className="hint" style={{ margin: "2px 0 0" }}>
              Optional market framing, competitor target, and aggregate cohort
              data.
            </p>
          </div>
        </div>
        <div className="fs-row fs-wrap" style={{ gap: 6 }}>
          <StatusPill tone={isRival ? "amber" : "cobalt"} dot>
            {isRival ? "Rival customers" : "Focal market"}
          </StatusPill>
          {e ? (
            <StatusPill tone="violet">
              {e.bands.length} observation{e.bands.length === 1 ? "" : "s"}
            </StatusPill>
          ) : null}
        </div>
      </div>

      <div className="fs-stack" style={{ gap: 14 }}>
        <div className="fs-grid fs-grid-2">
          <label>
            Industry and buying context (optional)
            <textarea
              maxLength={400}
              value={value.industry ?? ""}
              onChange={(ev) => patch({ industry: ev.target.value || null })}
              placeholder="Typical purchase cycle, key buying criteria, and common objections"
            />
          </label>
          <div className="fs-stack" style={{ gap: 12 }}>
            <label>
              Customer population
              <select
                value={isRival ? "rival" : "focal"}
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
            {isRival && (
              <div className="fs-card-flat">
                <label>
                  Rival name, current terms and evidence
                  <input
                    list={listId}
                    maxLength={400}
                    value={value.competitor ?? ""}
                    onChange={(ev) => patch({ competitor: ev.target.value })}
                    placeholder="e.g., Competitor name, plan price, and terms"
                  />
                </label>
                <datalist id={listId}>
                  {choices.map((c, i) => (
                    <option key={i} value={c} />
                  ))}
                </datalist>
                <p className="hint" style={{ marginBottom: 0 }}>
                  Run a separate study for each rival. Profiles start with the
                  rival and can choose to stay. Retention and reactivation
                  require a focal audience.
                </p>
              </div>
            )}
          </div>
        </div>

        <label
          className="fs-card-flat studyToggle"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            cursor: "pointer",
            margin: 0,
            borderColor: e ? "var(--violet-line)" : undefined,
            background: e ? "var(--violet-wash)" : undefined,
          }}
        >
          <input
            type="checkbox"
            checked={!!e}
            style={{ width: 17, height: 17, flex: "none", margin: 0, accentColor: "var(--violet)" }}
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
          />
          <Building2 size={15} aria-hidden="true" />
          <span style={{ fontWeight: 600, color: "var(--ink)" }}>
            Use aggregate customer data
          </span>
        </label>

        {e && (
          <div className="fs-stack" style={{ gap: 12 }}>
            <div className="fs-callout" data-tone="cobalt">
              <span>
                Enter one row per observed group and income or age band using a
                common currency and period. No personal records. Typical income
                and buying context go to the model; age and revenue stay in the
                report. Group weights remain assumptions.
              </span>
            </div>

            <div className="fs-grid fs-grid-3">
              {(["source", "period", "currency"] as const).map((k) => (
                <label key={k}>
                  {k === "currency"
                    ? "Currency code"
                    : k === "period"
                      ? "Revenue period"
                      : "Data source"}
                  <input
                    maxLength={k === "currency" ? 3 : 400}
                    placeholder={
                      k === "currency"
                        ? "USD"
                        : k === "period"
                          ? "2025 FY"
                          : "CRM export or survey"
                    }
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

            <div className="fs-stack" style={{ gap: 10 }}>
              {e.bands.map((b, i) => {
                const set = (v: Partial<Band>) =>
                  save({
                    bands: e.bands.map((r, j) =>
                      j === i ? { ...r, ...v } : r,
                    ),
                  });
                return (
                  <fieldset
                    className="fs-card-flat studyBand"
                    key={i}
                    style={{ margin: 0, borderColor: "var(--line)" }}
                  >
                    <legend className="fs-sr-only">
                      Observation {i + 1}
                    </legend>
                    <div
                      className="fs-between fs-wrap"
                      style={{ marginBottom: 10 }}
                    >
                      <StatusPill tone="neutral">Observation {i + 1}</StatusPill>
                      <button
                        className="fs-btn fs-btn-ghost fs-btn-sm removeBand"
                        aria-label={"Remove observation " + (i + 1)}
                        type="button"
                        onClick={() =>
                          save({ bands: e.bands.filter((_, j) => j !== i) })
                        }
                        style={{ color: "var(--rose-ink)" }}
                      >
                        <Trash2 size={14} /> Remove row
                      </button>
                    </div>
                    <div className="fs-grid fs-grid-auto" style={{ gap: 10 }}>
                      <label>
                        Group
                        <select
                          value={b.group}
                          onChange={(ev) =>
                            set({ group: Number(ev.target.value) })
                          }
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
                          placeholder="e.g., 25–34"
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
                            value={
                              k === "count" && !b.count ? "" : (b[k] ?? "")
                            }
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
                  </fieldset>
                );
              })}
            </div>

            <div className="fs-between fs-wrap">
              <button
                className="secondary fs-btn-sm"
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
                <Plus size={14} /> Add observation
              </button>
              <span className="hint" style={{ margin: 0 }}>
                Income correlation needs 3+ bands with varying income.
              </span>
            </div>

            {!issue && (
              <div
                className="fs-callout studyPreview"
                data-tone="emerald"
                style={{ flexWrap: "wrap", gap: 6 }}
              >
                {observedSummary(e).map((chunk, i) => (
                  <StatusPill key={i} tone="positive">
                    {chunk}
                  </StatusPill>
                ))}
              </div>
            )}
          </div>
        )}

        {issue ? (
          <div role="status" className="fs-callout" data-tone="amber">
            <span>{issue}</span>
          </div>
        ) : (
          <div role="status" style={{ display: "none" }} />
        )}
      </div>
    </LiftCard>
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
    <div className="fs-stack" style={{ gap: 10 }}>
      {(design.industry || design.competitor) && (
        <div className="fs-row fs-wrap" style={{ gap: 8 }}>
          {design.industry && (
            <span className="hint" style={{ margin: 0 }}>
              {design.industry}
            </span>
          )}
          {design.competitor && (
            <StatusPill tone="amber">
              Rival customers of {design.competitor}
            </StatusPill>
          )}
        </div>
      )}
      {e && (
        <details className="fs-card-flat" style={{ padding: "12px 14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            {e.source} · {e.period}
            {e.currency ? " · " + e.currency : ""}
          </summary>
          <div className="fs-stack" style={{ gap: 10, marginTop: 10 }}>
            <div className="fs-row fs-wrap" style={{ gap: 6 }}>
              {observedSummary(e).map((chunk, i) => (
                <StatusPill key={i} tone="violet">
                  {chunk}
                </StatusPill>
              ))}
            </div>
            <div className="fs-table-wrap">
              <table className="fs-table">
                <thead>
                  <tr>
                    <th>Cohort</th>
                    <th>Age band</th>
                    <th className="num">Share / Count</th>
                    <th className="num">Annual income</th>
                    <th className="num">Revenue / customer</th>
                  </tr>
                </thead>
                <tbody>
                  {e.bands.map((b, i) => (
                    <tr key={i}>
                      <td>
                        <strong>
                          {b.group == null
                            ? b.location || "Overall audience"
                            : design.groups[b.group]?.name ||
                              "Group " + (b.group + 1)}
                        </strong>
                      </td>
                      <td>{b.age_band || "Unknown"}</td>
                      <td className="num">
                        {b.group == null
                          ? b.count / 100 + "%"
                          : b.count.toLocaleString() + " customers"}
                      </td>
                      <td className="num">{b.income ?? "—"}</td>
                      <td className="num">{b.revenue ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
