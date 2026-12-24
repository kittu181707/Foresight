export type Check = {
  id: string;
  revision: number;
  run: string;
  state: string;
  token: string | null;
  expires: string | null;
  closed: string | null;
  assigned: number;
  answered: number;
  protocol: {
    target: number;
    effect: number;
    eligibility: string;
    days: number;
    cutoff: string | null;
    comparable: boolean;
  };
  frozen: {
    created: string;
    currency: string;
    simulation: string;
    model: { name: string; digest: string; prompt: string };
    snapshot: import("./compare").Snapshot;
    design: {
      behavior?: string;
      public_offer: string;
      groups: { name: string; weight: number; brief: string; size: number }[];
      constraint: string;
      repeats: number;
    };
  };
  arms: {
    id: number;
    name: string;
    price: string;
    terms?: string;
    prediction: number;
    trials: number[];
    assigned: number;
    answered: number;
    missing: number;
    buys: number;
    rate: number | null;
    gap: number | null;
    interval: number[] | null;
    feasibility: string;
    answers: { choice: string; understood: string; unclear: string }[];
  }[];
  errors: { model: number; flat: number } | null;
  verdict: string;
  warnings: string[];
  imports: {
    created: string;
    source: string;
    start: string;
    end: string;
    outcome: string;
    note: string;
    comparison: {
      mae: number;
      flat: number;
      bias: number;
      lift_mae: number;
    } | null;
    counts: {
      events: number;
      exposures: number;
      rate: number | null;
      gap: number | null;
      interval: number[] | null;
    }[];
  }[];
};
export const pct = (x: number | null) => (x === null ? "—" : x + "%");
export const range = (x: number[] | null) => (x ? x.join("–") + "%" : "—");
export const limitations =
  "Self-selection and nonresponse may bias results. A browser is a proxy for a participant. Wilson intervals describe sampling uncertainty only. Simulated interest and stated intent cannot establish conversion or profit.";
export const observedLimits =
  "Each period stands alone. Matching is self-reported. Wilson intervals assume independent exposures. The gap compares simulated intent with recorded actions and can reflect differences in timing, audience or tracking. It cannot establish causation or future accuracy.";
export function observationNotes(o: Check["imports"][number]) {
  const m = o.comparison;
  return m
    ? [
        o.note,
        "Mean absolute gap · " +
          m.mae +
          " pp across equally weighted offers vs " +
          m.flat +
          " pp if every offer used the baseline prediction.",
        "Mean signed gap · " +
          m.bias +
          " pp. Positive values indicate overestimation.",
        "Mean absolute error in change from baseline · " +
          m.lift_mae +
          " pp across alternatives.",
      ]
    : [o.note];
}
export function briefText(c: Check) {
  const f = c.frozen,
    p = c.protocol;
  const lines = [
    "FORESIGHT  /  DECISION BRIEF",
    c.verdict,
    ...c.warnings,
    "",
    f.snapshot.objective,
    f.design.public_offer,
    "Run " + c.run + " · Check " + c.id,
    "Frozen " +
      f.created +
      " · Comparison " +
      f.snapshot.version +
      " · " +
      c.state,
    "Exported " + new Date().toISOString(),
    "Audience eligibility · " + p.eligibility,
    "Primary measure · " +
      (f.design.behavior ?? "purchase") +
      " intent. Positive choices divided by submitted responses. All other choices count as negative for this measure. Unanswered assignments remain missing.",
    "Stopping rule · Up to " +
      p.target +
      " consenting browsers or " +
      p.days +
      " days, unless revoked earlier.",
    "Comparable population declared · " + (p.comparable ? "Yes" : "No"),
    "Minimum lead · " +
      p.effect +
      " percentage points. Require the target and separated 95% Wilson intervals for directional support.",
    "Assigned " +
      c.assigned +
      " · Answered " +
      c.answered +
      " · Unfilled " +
      (p.target - c.assigned),
    ...(p.cutoff ? ["Declared historical evidence cutoff · " + p.cutoff] : []),
    "",
    "SIMULATION ASSUMPTIONS",
    f.model.name + " · " + f.model.prompt + " · " + f.model.digest,
    f.simulation,
    "Constraint · " +
      f.design.constraint +
      " · " +
      f.design.repeats +
      " trial(s)",
    ...f.design.groups.map(
      (g) =>
        g.name +
        " · " +
        g.size +
        " profiles · " +
        g.weight +
        "% assumed · " +
        g.brief,
    ),
    "",
    (f.design.behavior ?? "purchase").toUpperCase() +
      " INTENT · MEAN SIMULATION VS HUMAN SAMPLE",
    ...c.arms.map((a) =>
      [
        a.id +
          " · " +
          a.name +
          " · " +
          f.currency +
          " " +
          a.price +
          (a.terms ? " · " + a.terms : "") +
          " · " +
          a.feasibility,
        "Predicted " +
          pct(a.prediction) +
          " · Trials " +
          a.trials.map(pct).join(", "),
        "Survey " +
          a.buys +
          "/" +
          a.answered +
          " · " +
          pct(a.rate) +
          " · 95% interval " +
          range(a.interval) +
          " · Missing " +
          a.missing +
          " · Absolute gap " +
          (a.gap === null ? "unavailable" : a.gap + " pp"),
      ].join("\n"),
    ),
    ...(c.errors
      ? [
          "Mean absolute error · " +
            c.errors.model +
            " pp vs " +
            c.errors.flat +
            " pp using the baseline forecast for all arms.",
        ]
      : []),
    "",
    "OBSERVED BEHAVIOR · IMPORTED AGGREGATES",
    ...(c.imports.length ? [observedLimits] : []),
    ...(c.imports.length
      ? c.imports.map((o) =>
          [
            o.outcome +
              " · " +
              o.source +
              " · " +
              o.start +
              " to " +
              o.end +
              " · Imported " +
              o.created,
            ...observationNotes(o),
            ...o.counts.map(
              (v, i) =>
                c.arms[i].name +
                " · " +
                v.events +
                "/" +
                v.exposures +
                " · " +
                pct(v.rate) +
                " · 95% interval " +
                range(v.interval) +
                (v.gap === null
                  ? ""
                  : " · Intent minus observed " + v.gap + " pp"),
            ),
          ].join("\n"),
        )
      : ["No observed outcomes imported."]),
    "",
    limitations,
    "",
    "Financial feasibility uses planned volumes, unit costs and capacity. No observed contribution was inferred.",
  ];
  return lines.join("\n");
}
export function download(c: Check) {
  const href = URL.createObjectURL(
    new Blob([briefText(c)], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = "Foresight-" + c.id.slice(0, 8) + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
