import { audienceIssue, AudienceForm, initialAudience } from "./cohorts";
import { useState, useRef } from "react";
import type { Project } from "./model";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import { LiftCard, MiniMeter, StaggerGrid, StatusPill } from "./motion-ui";

export default function Concept({
  project,
  submit,
  expanded,
}: {
  project: Project;
  submit: (body: object) => void;
  expanded: boolean;
}) {
  const source = project.sources
    .filter((s) => s.research?.segments.length)
    .at(-1);
  const [offer, describe] = useState(project.facts.offer?.value || "");
  const [proposal, change] = useState(project.question);
  const [count, set] = useState(100);
  const [trials, repeat] = useState(1);
  const [manual, write] = useState(project.facts.audience?.value || "");
  const [audience, update] = useState(() => initialAudience(project));
  const [behavior, measure] = useState("purchase");
  const [optimize, mode] = useState(false);
  const [inputs, adjust] = useState({
    price: "",
    features: "",
    positioning: "",
    subscription: "",
  });
  const levers = Object.fromEntries(
    Object.entries(inputs).filter(([, v]) => v.trim()),
  );
  const arms = optimize ? 2 ** Object.keys(levers).length : 2;
  const steps = count * (1 + arms * trials);
  const [automate, auto] = useState(false);
  const nonce = useRef("");
  const segments = source?.research?.segments ?? [];
  const groups = segments.length
    ? segments
    : manual.trim()
      ? [
          {
            name: "Target audience",
            brief: manual.trim(),
            weight: 100,
            source: 0,
          },
        ]
      : [];
  const issue = audienceIssue(audience, groups, behavior);
  const valid =
    !issue &&
    groups.length > 0 &&
    Number.isInteger(count) &&
    count >= groups.length &&
    count <= 100 &&
    !!offer.trim() &&
    steps <= 1000 &&
    (optimize
      ? arms > 1
      : !!proposal.trim() && proposal.trim() !== offer.trim());
  const sizes = groups.map((g) =>
    Math.max(1, Math.floor((count * g.weight) / 100)),
  );
  if (valid) {
    let diff = count - sizes.reduce((a, b) => a + b, 0);
    while (diff) {
      const sign = Math.sign(diff);
      const residuals = groups.map((g, i) =>
        sign < 0 && sizes[i] === 1
          ? -Infinity
          : sign * ((g.weight * count) / 100 - sizes[i]),
      );
      sizes[residuals.indexOf(Math.max(...residuals))] += sign;
      diff -= sign;
    }
  }
  const segCols =
    segments.length >= 3 && segments.length % 3 === 0 ? 3 : 2;
  const statusMsg = valid
    ? arms + " offers · " + steps + " model steps · Review before approval"
    : issue ||
      (!Number.isInteger(count) ||
      count < Math.max(1, groups.length) ||
      count > 100
        ? "Choose " +
          Math.max(1, groups.length) +
          " to 100 whole profiles."
        : steps > 1000
          ? steps +
            " steps exceed the 1,000-step limit. Reduce to " +
            Math.floor(1000 / (1 + arms * trials)) +
            " profiles or fewer."
          : optimize && arms === 1
            ? "Add at least one change."
            : !optimize &&
                proposal.trim() === offer.trim() &&
                !!offer.trim()
              ? "The change must differ from the baseline."
              : "Complete the offer, change and audience.");
  return (
    <LiftCard accent="violet" padding="md" className="decisionSetup">
      <details
        open={expanded}
        onChange={() => {
          nonce.current = "";
        }}
      >
        <summary
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            fontWeight: 700,
            fontSize: 15.5,
            listStyle: "none",
          }}
        >
          <span className="fs-row">
            <span
              className="fs-pill"
              data-tone="violet"
              style={{ padding: 7, borderRadius: 10 }}
              aria-hidden="true"
            >
              <Sparkles size={15} />
            </span>
            <span>Test a decision without financial inputs</span>
          </span>
          <StatusPill tone={valid ? "positive" : steps > 1000 ? "rose" : "violet"}>
            {arms} offer{arms === 1 ? "" : "s"} · {steps.toLocaleString()} steps
          </StatusPill>
        </summary>

        <div className="fs-stack" style={{ gap: 16, marginTop: 16 }}>
          <p className="hint" style={{ margin: 0 }}>
            Compare the same people under each set of terms. Positive choices
            measure simulated intent for the selected action.
          </p>

          <div className="fs-grid fs-grid-2">
            <label>
              Public baseline
              <textarea
                maxLength={400}
                value={offer}
                placeholder="Describe the current offer, pricing, and terms customers see today"
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            <div className="fs-stack" style={{ gap: 12 }}>
              <label>
                Primary action
                <select
                  value={behavior}
                  onChange={(ev) => measure(ev.target.value)}
                >
                  {[
                    "purchase",
                    "adoption",
                    "retention",
                    "referral",
                    "reactivation",
                  ].map((k) => (
                    <option key={k} value={k}>
                      {k[0].toUpperCase() + k.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="fs-card-flat studyToggle"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  cursor: "pointer",
                  margin: 0,
                  borderColor: optimize ? "var(--violet-line)" : undefined,
                  background: optimize ? "var(--violet-wash)" : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={optimize}
                  style={{ width: 17, height: 17, flex: "none", margin: 0, accentColor: "var(--violet)" }}
                  onChange={(ev) => mode(ev.target.checked)}
                />
                <Layers size={15} aria-hidden="true" />
                <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                  Optimize combinations
                </span>
              </label>
            </div>
          </div>

          {optimize ? (
            <div className="fs-card-flat fs-stack" style={{ gap: 12 }}>
              <div className="fs-between fs-wrap">
                <span className="fs-kpi-label">Factorial lever matrix</span>
                <StatusPill tone="violet">
                  {arms} combination{arms === 1 ? "" : "s"}
                </StatusPill>
              </div>
              <p className="hint" style={{ margin: 0 }}>
                Enter one independent change per dimension. Specify currency and
                billing interval in any price. Leave unused dimensions empty.
                All combinations are tested against the baseline.
              </p>
              <div className="fs-grid fs-grid-2">
                {Object.entries(inputs).map(([key, v]) => (
                  <label key={key}>
                    {key[0].toUpperCase() + key.slice(1)}
                    <input
                      maxLength={400}
                      value={v}
                      placeholder={`Optional ${key} change`}
                      onChange={(ev) =>
                        adjust({ ...inputs, [key]: ev.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <label>
              Proposed change
              <textarea
                maxLength={400}
                value={proposal}
                placeholder="Describe the proposed offer or policy change"
                onChange={(e) => change(e.target.value)}
              />
            </label>
          )}

          {segments.length ? (
            <div className="fs-stack" style={{ gap: 10 }}>
              <div className="fs-between fs-wrap">
                <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                  Suggested audience · {source?.name}
                </strong>
                <StatusPill tone="positive">
                  {segments.length} segments
                </StatusPill>
              </div>
              <StaggerGrid cols={segCols} gap="sm">
                {groups.map((g, i) => (
                  <div
                    key={g.name}
                    className="fs-card-flat"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 7,
                    }}
                  >
                    <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                      <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                        {g.name}
                      </strong>
                      <StatusPill tone="cobalt">
                        {g.weight}% assumed
                      </StatusPill>
                    </div>
                    <MiniMeter value={g.weight} max={100} tone="cobalt" height={6} />
                    <p style={{ fontSize: 12.5, margin: 0, flex: 1 }}>
                      {g.brief}
                    </p>
                    <div className="fs-between" style={{ fontSize: 12, color: "var(--muted)" }}>
                      <span>Source [{g.source}]</span>
                      {valid ? (
                        <strong style={{ color: "var(--ink)" }}>
                          {sizes[i]} profiles
                        </strong>
                      ) : null}
                    </div>
                  </div>
                ))}
              </StaggerGrid>
            </div>
          ) : (
            <label>
              Audience brief
              <textarea
                maxLength={400}
                value={manual}
                placeholder="Goals, experience, constraints, alternatives, and price sensitivity"
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}

          <AudienceForm
            project={project}
            behavior={behavior}
            groups={groups}
            value={audience}
            update={(v) => {
              nonce.current = "";
              update(v);
            }}
          />

          <div className="fs-grid fs-grid-2">
            <label>
              Simulated profiles
              <input
                type="number"
                min={Math.max(1, groups.length)}
                max={100}
                value={count || ""}
                onChange={(e) => set(Number(e.target.value))}
              />
            </label>
            <label>
              Trials
              <select
                value={trials}
                onChange={(e) => repeat(Number(e.target.value))}
              >
                {[1, 2, 3].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>

          <label
            className="fs-card-flat sourceChecks"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              cursor: "pointer",
              margin: 0,
            }}
          >
            <input
              type="checkbox"
              checked={automate}
              style={{ width: 17, height: 17, flex: "none", margin: 0, accentColor: "var(--accent)" }}
              onChange={(e) => auto(e.target.checked)}
            />
            <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: 13.5 }}>
              Include reaction themes, diagnosis and playbook
            </span>
          </label>

          <div className="controls fs-between fs-wrap studyReview">
            <span
              role="status"
              className="fs-pill"
              data-tone={valid ? "positive" : steps > 1000 ? "rose" : "neutral"}
              style={{ whiteSpace: "normal", lineHeight: 1.35 }}
            >
              {statusMsg}
            </span>
            <button
              className="primary"
              disabled={!valid}
              onClick={() => {
                nonce.current ||= crypto.randomUUID().replaceAll("-", "");
                submit({
                  revision: project.revision,
                  version: 0,
                  automate,
                  nonce: nonce.current,
                  public_offer: offer,
                  ...audience,
                  behavior,
                  ...(optimize ? { levers } : { proposal }),
                  groups: groups.map((g, i) => ({
                    name: g.name,
                    brief: g.brief,
                    weight: g.weight,
                    size: sizes[i],
                  })),
                  repeats: trials,
                  constraint: "none",
                });
              }}
            >
              Review experiment <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </details>
    </LiftCard>
  );
}
