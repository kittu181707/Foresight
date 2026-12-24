import type { Run } from "./market";

// Hold group weights fixed and remove all trials of one profile together.
function influence(run: Run) {
  const { winner, rounds, feasibility } = run.analysis;
  if (winner === null) return "No repeatable lead to check.";
  const { design, records, snapshot } = run.data;
  if (design.groups.some((g) => g.size === 1))
    return "Sensitivity unavailable. Removing a profile would leave an empty group. Increase each group to at least two profiles.";
  const eligible = snapshot.rows
    .map((_, a) => a)
    .filter(
      (a) =>
        design.constraint === "none" || feasibility[a] === "Within capacity",
    );
  let fragile = 0;
  for (const [g, group] of design.groups.entries()) {
    for (let i = 0; i < group.size; i++) {
      const changed = rounds.some((trial, t) => {
        const adjusted = (a: number) =>
          trial.segments.reduce((sum, segment, k) => {
            const omit = k === g;
            const choice = records[[g, i, t, a].join(".")]?.choice;
            const removed = omit && ["buy", "accept"].includes(choice) ? 1 : 0;
            return (
              sum +
              (design.groups[k].weight * (segment.buys[a] - removed)) /
                (segment.matched - Number(omit))
            );
          }, 0);
        const lead = Number(adjusted(winner).toFixed(3));
        return eligible.some(
          (a) => a !== winner && Number(adjusted(a).toFixed(3)) >= lead,
        );
      });
      if (changed) fragile++;
    }
  }
  return (
    "Removing one profile at a time while preserving group weights changed or tied the lead in " +
    fragile +
    " of " +
    run.analysis.profiles +
    " removals across the trials."
  );
}

export function diagnostics(run: Run) {
  const {
    records,
    design,
    snapshot,
    inference_seconds,
    cost_usd,
    cost_count,
    attempts,
  } = run.data;
  const seen = new Set<string>();
  let profiles = 0,
    comparisons = 0,
    changed = 0;
  const details = design.groups.map((group, g) => {
    const descriptions = new Set<string>();
    let count = 0;
    for (let i = 0; i < group.size; i++) {
      const id = g + "." + i,
        p = records[id];
      if (!p) continue;
      profiles++;
      count++;
      const signature = JSON.stringify(
        [p.goal, p.constraint, p.alternative].map((v) =>
          v.trim().toLowerCase().replace(/\s+/g, " "),
        ),
      );
      descriptions.add(signature);
      seen.add(signature);
      if (design.repeats < 2) continue;
      snapshot.rows.forEach((_, a) => {
        const choices = run.analysis.rounds.map(
          (_, t) => records[[id, t, a].join(".")]?.choice,
        );
        if (!choices.every(Boolean)) return;
        comparisons++;
        if (new Set(choices).size > 1) changed++;
      });
    }
    return (
      group.name +
      " · " +
      count +
      " of " +
      group.size +
      " profiles generated · " +
      descriptions.size +
      " distinct descriptions"
    );
  });
  return [
    influence(run),
    comparisons
      ? changed +
        " of " +
        comparisons +
        " complete profile and offer pairs changed choice across trials."
      : "Choice stability requires repeated complete responses for the same profile and offer.",
    profiles +
      " profiles generated · " +
      (profiles - seen.size) +
      " repeated descriptions. Matching uses goal, constraint and alternative text. Different wording alone cannot establish audience diversity.",
    ...details,
    ...(inference_seconds != null
      ? ["Inference time · " + inference_seconds.toFixed(1) + " seconds"]
      : []),
    cost_usd != null && cost_count
      ? "Provider-reported simulation charges · USD " +
        cost_usd.toFixed(6) +
        " across " +
        cost_count +
        " of " +
        attempts +
        " attempts. Other model calls excluded."
      : "No provider cost reported for this simulation.",
  ];
}
