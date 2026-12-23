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
  const valid =
    groups.length > 0 &&
    Number.isInteger(count) &&
    count >= groups.length &&
    count <= 100 &&
    !!offer.trim() &&
    !!proposal.trim() &&
    proposal.trim() !== offer.trim();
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
      className="researchBox"
      onChange={() => {
        nonce.current = "";
      }}
    >
      <summary>Test a decision without financial inputs</summary>
      <p>
        Compare the same audience before and after a proposed change. A buy
        choice represents simulated willingness to choose the offer.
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
        Proposed change
        <textarea
          maxLength={400}
          value={proposal}
          onChange={(e) => change(e.target.value)}
        />
      </label>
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
      <div className="between">
        <span className="hint">
          {valid
            ? count * (1 + 2 * trials) + " model steps · Review before approval"
            : "Complete the offer, change and audience."}
        </span>
        <button
          className="primary"
          disabled={!valid}
          onClick={() => {
            nonce.current ||= crypto.randomUUID().replaceAll("-", "");
            submit({
              revision: project.revision,
              version: 0,
              nonce: nonce.current,
              public_offer: offer,
              proposal,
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
