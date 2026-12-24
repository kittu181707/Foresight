import { audienceIssue, AudienceForm, initialAudience } from "./cohorts";
import { useState, useRef } from "react";
import type { Project } from "./model";
import { ArrowRight } from "lucide-react";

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
  return (
    <details
      open={expanded}
      className="researchBox decisionSetup"
      onChange={() => {
        nonce.current = "";
      }}
    >
      <summary>Test a decision without financial inputs</summary>
      <p>
        Compare the same people under each set of terms. Positive choices
        measure simulated intent for the selected action.
      </p>
      <label>
        Public baseline
        <textarea
          maxLength={400}
          value={offer}
          onChange={(e) => describe(e.target.value)}
        />
      </label>
      <label>
        Primary action
        <select value={behavior} onChange={(ev) => measure(ev.target.value)}>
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
      <label className="studyToggle">
        <input
          type="checkbox"
          checked={optimize}
          onChange={(ev) => mode(ev.target.checked)}
        />{" "}
        Optimize combinations
      </label>
      {optimize ? (
        <>
          <p>
            Enter one independent change per dimension. Specify currency and
            billing interval in any price. Leave unused dimensions empty. All
            combinations are tested against the baseline.
          </p>
          <div className="marketFields">
            {Object.entries(inputs).map(([key, v]) => (
              <label key={key}>
                {key[0].toUpperCase() + key.slice(1)}
                <input
                  maxLength={400}
                  value={v}
                  onChange={(ev) =>
                    adjust({ ...inputs, [key]: ev.target.value })
                  }
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <label>
          Proposed change
          <textarea
            maxLength={400}
            value={proposal}
            onChange={(e) => change(e.target.value)}
          />
        </label>
      )}
      {segments.length ? (
        <>
          <strong>Suggested audience · {source?.name}</strong>
          {groups.map((g, i) => (
            <p key={g.name}>
              <b>{g.name}</b> · {g.weight}% assumed{" "}
              {valid && " · " + sizes[i] + " profiles"} · Source [{g.source}]
              <br />
              {g.brief}
            </p>
          ))}
        </>
      ) : (
        <label>
          Audience brief
          <textarea
            maxLength={400}
            value={manual}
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
      <div className="marketFields">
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
      <div className="sourceChecks">
        <label>
          <input
            type="checkbox"
            checked={automate}
            onChange={(e) => auto(e.target.checked)}
          />{" "}
          Include reaction themes, diagnosis and playbook
        </label>
      </div>
      <div className="between studyReview">
        <span role="status" className="hint">
          {valid
            ? arms +
              " offers · " +
              steps +
              " model steps · Review before approval"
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
                      : "Complete the offer, change and audience.")}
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
          Review experiment <ArrowRight />
        </button>
      </div>
    </details>
  );
}
