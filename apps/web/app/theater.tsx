"use client";

const steps = [
  ["profiles", "Building customer profiles"],
  ["choices", "Simulating independent reactions"],
  ["diversity", "Checking profile diversity"],
  ["themes", "Clustering reaction themes"],
  ["diagnostic", "Writing the diagnostic report"],
  ["playbook", "Preparing the strategic playbook"],
] as const;

function stageKey(
  stage: string | undefined,
  completed: number,
  profiles: number,
) {
  if (stage === "diversity") return "diversity";
  if (stage === "themes") return "themes";
  if (stage === "diagnostic") return "diagnostic";
  if (stage === "playbook") return "playbook";
  if (completed < profiles) return "profiles";
  return "choices";
}

export default function Theater({
  stage,
  completed,
  total,
  profiles,
  company,
}: {
  stage?: string;
  completed: number;
  total: number;
  profiles: number;
  company?: string;
}) {
  const current = stageKey(stage, completed, profiles);
  const index = steps.findIndex(([key]) => key === current);
  return (
    <section className="theater" aria-live="polite">
      <small>Live simulation</small>
      <h2>{company ? "Testing " + company : "Running the market"}</h2>
      <p>
        Each profile reacts on its own. Foresight then computes the indicators
        from those recorded choices.
      </p>
      <ol>
        {steps.map(([key, label], i) => (
          <li
            key={key}
            data-state={i < index ? "done" : i === index ? "active" : "wait"}
          >
            <i aria-hidden />
            <span>{label}</span>
            <span>
              {i < index ? "Done" : i === index ? "In progress" : "Waiting"}
            </span>
          </li>
        ))}
      </ol>
      <progress value={completed} max={Math.max(total, 1)} />
      <p className="launchHint">
        {completed} of {total} recorded steps
      </p>
    </section>
  );
}
