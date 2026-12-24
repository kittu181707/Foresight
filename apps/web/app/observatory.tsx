import { observedSummary } from "./cohorts";
import { diagnostics } from "./diagnostics";
import Executive from "./executive";
import { printReport } from "./model";
import { createContext, useContext, useState, useEffect } from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import { date, request } from "./model";
import type { Run, Advice } from "./market";
import { Download, Printer, ScanSearch } from "lucide-react";

const labels = {
  incomeCorrelation: "Income × sentiment (r)",
  revenueSentiment: "Revenue-weighted sentiment",
  sentimentMean: "Mean sentiment",
  polarization: "Sentiment spread (SD)",
  churnRisk: "Existing · leave or reduce",
  acquisition: "Prospective · join",
  winBack: "Former · return",
  loyaltyParadox: "Existing · unhappy but staying",
  positive: "Positive",
  neutral: "Neutral",
  mixed: "Mixed",
  growth: "Growing engagement",
  steady: "Steady engagement",
  flight: "Flight risk",
  netGrowth: "Net engagement change",
  promoters: "Promoters",
  passive: "Passives",
  detractors: "Detractors",
  wtpCoverage: "Willingness-to-pay coverage",
  negative: "Negative",
  recommendation: "Simulated NPS",
  ratingResponses: "Ratings",
  matched: "Matched responses",
  coverage: "Matched coverage",
  weighted: "Weighted intent share",
  buy: "Selected action",
  defer: "Defer",
  decline: "Decline",
  competitor: "Competitor",
  uncertain: "Uncertain",
  changed: "Changed choice",
  gained: "Gained intent",
  lost: "Lost intent",
  net: "Net intent change",
  groupSpread: "Group spread",
  trialSpread: "Trial spread",
  aboveBudget: "Over stated limit",
  budgetResponses: "Known limits",
};
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];
type Metric = { offer: string; feasibility: string } & Record<
  Field,
  number | null
>;
type Clusters = { model: string; groups: { keys: string[]; quote: string }[] };
type Props = {
  iterate: (candidate?: { arm: number; price: string }) => void;
  busy: boolean;
  run: Run;
  path: string;
  history: Pick<Run, "id" | "created" | "state" | "behavior" | "competitor">[];
  compact?: boolean;
};
type Data = Props & { arm: number; rows: Metric[] };
const Context = createContext<Data | null>(null);
const choices = [
  "buy",
  "accept",
  "defer",
  "decline",
  "competitor",
  "uncertain",
  "missing",
];
function show(k: Field, value: number | null) {
  if (value === null) return "—";
  return (
    value +
    ([
      "matched",
      "budgetResponses",
      "recommendation",
      "ratingResponses",
      "incomeCorrelation",
      "revenueSentiment",
      "sentimentMean",
      "polarization",
    ].includes(k)
      ? ""
      : ["trialSpread", "groupSpread", "net", "netGrowth"].includes(k)
        ? " pp"
        : "%")
  );
}
function download(data: Data) {
  const csv = (x: string | number | null) => {
    if (typeof x === "number") return String(x);
    const v = x ?? "";
    return (
      '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"'
    );
  };
  const head = [
    "run",
    "date",
    "behavior",
    "rival",
    "industry",
    "offer",
    "terms",
    "constraint",
    ...fields.map((k) => labels[k]),
  ];
  const lines = data.rows.map((r, i) => [
    data.run.id,
    data.run.created,
    data.run.data.design.behavior ?? "purchase",
    data.run.data.design.competitor ?? "",
    data.run.data.design.industry ?? "",
    r.offer,
    data.run.data.snapshot.inputs.variants[i - 1]?.terms ?? "",
    r.feasibility,
    ...fields.map((k) => r[k]),
  ]);
  const url = URL.createObjectURL(
    new Blob(
      [[head, ...lines].map((row) => row.map(csv).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "simulation-" + data.run.id.slice(0, 8) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Population() {
  const { run, arm } = useContext(Context)!;
  const { records, design } = run.data;
  const [trial, set] = useState(0),
    [group, filter] = useState(""),
    [selected, inspect] = useState(""),
    [changed, toggle] = useState(false);
  const people = design.groups
    .flatMap((g, i) =>
      Array.from({ length: g.size }, (_, j) => {
        const id = i + "." + j;
        const base = records[id + "." + trial + ".0"];
        const answer = records[id + "." + trial + "." + arm];
        return {
          id,
          name: g.name + " · " + (j + 1),
          group: String(i),
          choice: answer?.choice ?? "missing",
          answer,
          base,
          moved: !!(base && answer && base.choice !== answer.choice),
        };
      }),
    )
    .filter((x) => (!group || x.group === group) && (!changed || x.moved));
  const person = people.find((p) => p.id === selected) ?? people[0];
  return (
    <div className="people">
      <div className="between">
        <select
          aria-label="Trial"
          value={trial}
          onChange={(e) => set(Number(e.target.value))}
        >
          {run.analysis.rounds.map((_, i) => (
            <option value={i} key={i}>
              Trial {i + 1}
            </option>
          ))}
        </select>
        <select
          aria-label="Audience group"
          value={group}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All groups</option>
          {design.groups.map((g, i) => (
            <option key={i} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        <button aria-pressed={changed} onClick={() => toggle(!changed)}>
          {changed ? "Show everyone" : "Changed choices only"}
        </button>
      </div>
      <p className="hint">
        Each dot represents one simulated profile. Rings indicate a different
        choice from baseline.
      </p>
      <div className="personGrid">
        <div>
          {choices.map((c) => {
            const members = people.filter((x) => x.choice === c);
            return (
              members.length > 0 && (
                <div className="personLane" key={c}>
                  <span>
                    {c} · {members.length}
                  </span>
                  <div>
                    {members.map((x) => (
                      <button
                        key={x.id}
                        title={x.name + " · " + x.choice}
                        aria-label={x.name + " · " + x.choice}
                        aria-pressed={person?.id === x.id}
                        data-choice={c}
                        data-moved={x.moved}
                        onClick={() => inspect(x.id)}
                      />
                    ))}
                  </div>
                </div>
              )
            );
          })}
          {!people.length && <p>No profiles match these filters.</p>}
        </div>
        {person && (
          <aside>
            <strong>{person.name}</strong>
            <p>{records[person.id]?.goal}</p>
            <p>
              {person.base?.choice || "Missing"} → {person.choice}
            </p>
            <p>{person.answer?.reason || "No recorded answer"}</p>
            <small>{person.answer?.passage}</small>
          </aside>
        )}
      </div>
    </div>
  );
}

function Themes() {
  const { path, run, arm } = useContext(Context)!;
  const [result, set] = useState<Clusters>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <div>
      <p>
        Group objections across trials using the configured embedding provider.
        A response joins a representative at cosine
        similarity of 0.78 or higher.
      </p>
      <button
        className="secondary"
        disabled={busy}
        onClick={async () => {
          wait(true);
          fail("");
          try {
            set(
              await request<Clusters>(
                path + "/" + run.id + "/objections/" + arm,
                "POST",
                {},
              ),
            );
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <ScanSearch />
        {busy ? "Grouping…" : "Group objections"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <p>
          {result.model} · {result.groups.length} themes
        </p>
      )}
      {result?.groups.map((g) => (
        <details key={g.keys[0]}>
          <summary>
            {g.keys.length} responses · {g.quote}
          </summary>
          {g.keys.map((k) => (
            <p key={k}>
              {k} · {run.data.records[k]?.reason}
            </p>
          ))}
        </details>
      ))}
    </div>
  );
}

function Scorecard() {
  const { path, run, history, rows } = useContext(Context)!;
  const [prior, pick] = useState(""),
    [previous, set] = useState<Metric[]>([]),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    set([]);
    fail("");
    if (prior)
      request<Metric[]>(path + "/" + prior + "/indicators")
        .then((x) => {
          if (active) set(x);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    return () => {
      active = false;
    };
  }, [prior, path]);
  return (
    <>
      <label>
        Compare with a saved run
        <select value={prior} onChange={(e) => pick(e.target.value)}>
          <option value="">Current run only</option>
          {history
            .filter(
              (h) =>
                h.id !== run.id &&
                (h.behavior ?? "purchase") ===
                  (run.data.design.behavior ?? "purchase") &&
                ["partial", "complete"].includes(h.state),
            )
            .map((h) => (
              <option key={h.id} value={h.id}>
                {date(h.created)} · {h.behavior ?? "purchase"} ·{" "}
                {h.competitor?.slice(0, 50) || "Focal"} · {h.id.slice(0, 6)}
              </option>
            ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {prior && (
        <p>
          Runs may use different offers, models and audiences. Compare
          descriptively.
        </p>
      )}
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Simulated metric</th>
              {[...rows, ...previous].map((r, i) => (
                <th key={i}>
                  {i >= rows.length ? "Comparison · " : ""}
                  {r.offer}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map((k) => (
              <tr key={k}>
                <th>{labels[k]}</th>
                {[...rows, ...previous].map((r, i) => (
                  <td key={i}>{show(k, r[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Matched profile-trials only. Shares are unweighted except weighted
        intent share. Gained, lost and changed use the matched baseline. Spreads
        show maximum minus minimum. Budget comparisons exclude unknown limits.
        Sentiment and ratings are simulated. NPS subtracts the percentage rating
        0–6 from the percentage rating 9–10 and requires complete ratings. A
        dash means insufficient evidence. Pearson r compares observed band
        income with mean simulated sentiment across at least three bands.
        Revenue weights use observed count times revenue per customer. Both
        require complete scores and every band represented. These associations
        do not establish causation.
      </p>
    </>
  );
}

function Strategy() {
  const { run, rows } = useContext(Context)!;
  const [goal, set] = useState(""),
    [cap, limit] = useState("");
  const { snapshot, design } = run.data;
  const best = run.analysis.winner;
  const effects = Object.keys(design.levers ?? {}).map((key) => {
    const deltas: number[] = [];
    snapshot.rows.forEach(({ changes }, i) => {
      if (!changes.includes(key)) return;
      const j = snapshot.rows.findIndex(
        (x) =>
          x.changes.length === changes.length - 1 &&
          x.changes.every((k) => k !== key && changes.includes(k)),
      );
      const on = rows[i].weighted,
        off = rows[j]?.weighted;
      if (on != null && off != null) deltas.push(on - off);
    });
    return { key, deltas };
  });
  const options = rows
    .map((r, i) => ({ r, i, changes: snapshot.rows[i].changes }))
    .filter(
      ({ r, i }) =>
        i > 0 &&
        r.weighted !== null &&
        (design.constraint === "none" || r.feasibility === "Within capacity") &&
        (!goal || r.weighted >= Number(goal)) &&
        (!cap || (r.competitor !== null && r.competitor <= Number(cap))),
    )
    .sort(
      (a, b) =>
        a.changes.length - b.changes.length ||
        Number(b.r.weighted) - Number(a.r.weighted),
    );
  const frontier = options.filter(
    ({ r, changes }) =>
      !options.some(
        (o) =>
          o.changes.length <= changes.length &&
          Number(o.r.weighted) >= Number(r.weighted) &&
          Number(o.r.competitor) <= Number(r.competitor) &&
          (o.changes.length < changes.length ||
            Number(o.r.weighted) > Number(r.weighted) ||
            Number(o.r.competitor) < Number(r.competitor)),
      ),
  );
  return (
    <>
      {effects.length > 0 && (
        <>
          <h3>Isolated change in weighted intent</h3>
          <p>
            Each comparison toggles one dimension and holds the others fixed.
            Average across combinations, in percentage points.
          </p>
          {effects.map(({ key, deltas }) => (
            <p key={key}>
              <b>{key}</b> ·{" "}
              {deltas.length === rows.length / 2
                ? (deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(
                    2,
                  ) +
                  " pp · " +
                  deltas.length +
                  " pairs"
                : "Awaiting complete trials"}
            </p>
          ))}
        </>
      )}
      <p>
        <strong>
          {best === null ? "No stable recommendation" : rows[best].offer}
        </strong>{" "}
        · {run.analysis.verdict}
      </p>
      <div className="marketFields">
        <label>
          Minimum simulated intent share (%)
          <input
            type="number"
            min={0}
            max={100}
            value={goal}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Maximum competitor choice (%)
          <input
            type="number"
            min={0}
            max={100}
            value={cap}
            onChange={(e) => limit(e.target.value)}
          />
        </label>
      </div>
      <p>
        Tested alternatives meeting your thresholds and selected financial
        constraint, ordered by number of changed fields and then weighted
        interest.
      </p>
      {frontier.length > 0 && (
        <p>
          Best trade-offs among qualifying changes for higher intent, lower
          competitor choice and fewer edits ·{" "}
          {frontier.map((o) => o.r.offer).join(" / ")}
        </p>
      )}
      {options.map(({ r, i, changes }) => (
        <div className="strategyLine" key={i}>
          <span>
            {r.offer} · {changes.join(", ")}
            <small>{snapshot.inputs.variants[i - 1]?.terms}</small>
          </span>
          <meter
            min={0}
            max={100}
            value={r.weighted ?? 0}
            aria-label={r.offer}
          />
          <b>{r.weighted}%</b>
        </div>
      ))}
      {!options.length && (
        <p>
          No fully measured alternative meets those conditions. Revise the
          comparison or collect missing responses.
        </p>
      )}
      {options.length > 0 && (
        <p>
          Next test ·{" "}
          {options[0].changes.length > 1
            ? "Isolate one change in " +
              options[0].r.offer +
              " before attributing the effect."
            : "Compare " +
              options[0].r.offer +
              " with baseline in a blinded survey."}{" "}
          Keep simulated interest separate from sales.
        </p>
      )}
    </>
  );
}
const panels = {
  MarketUniverse: Population,
  ResponseBreakdown: Scorecard,
  ObjectionClusters: Themes,
  InterventionExplorer: Strategy,
};
const titles = {
  MarketUniverse: "Population",
  ResponseBreakdown: "Indicators",
  ObjectionClusters: "Objections",
  InterventionExplorer: "Strategy",
};
type Panel = keyof typeof panels;
const names = Object.keys(panels) as Panel[];
const blocks = names.map((name) => {
  const Component = panels[name];
  return defineComponent({
    name,
    description: titles[name],
    props: z.object({ source: z.literal("run") }),
    component: () => (
      <article>
        <h3>{titles[name]}</h3>
        <Component />
      </article>
    ),
  });
});
const root = defineComponent({
  name: "Report",
  description: "Explore the selected market",
  props: z.object({
    children: z
      .array(z.union(blocks.map((b) => b.ref)))
      .min(1)
      .max(3),
  }),
  component: ({ props, renderNode }) => <div>{renderNode(props.children)}</div>,
});
const library = createLibrary({
  root: "Report",
  components: [root, ...blocks],
});
function SegmentPlan({ run, advice }: { run: Run; advice: Advice }) {
  const actions = [...advice.actions].sort((a, b) => a.group - b.group);
  const [selected, select] = useState(0);
  const current = actions[selected];
  if (!current) return null;
  const segment = run.data.design.groups[current.group];
  return (
    <section className="fd-plan" aria-label="Segment recommendations">
      <div className="between">
        <h4>Segment strategy</h4>
        <span>
          {selected + 1} / {actions.length}
        </span>
      </div>
      <div className="fd-stepper">
        <button
          type="button"
          onClick={() =>
            select((selected + actions.length - 1) % actions.length)
          }
          aria-label="Previous segment"
        >
          ←
        </button>
        <select
          aria-label="Strategy by segment"
          value={selected}
          onChange={(e) => select(Number(e.target.value))}
        >
          {actions.map((x, i) => (
            <option key={x.group} value={i}>
              {run.data.design.groups[x.group].name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => select((selected + 1) % actions.length)}
          aria-label="Next segment"
        >
          →
        </button>
      </div>
      <article aria-live="polite">
        <small>
          {segment.weight}% assumed share · {segment.size} profiles
        </small>
        <p>
          <b>Action</b> · {current.action}
        </p>
        <p>
          <b>Risk</b> · {current.risk}
        </p>
        {current.economics && (
          <p>
            <b>Economics</b> · {current.economics}
          </p>
        )}
      </article>
    </section>
  );
}
type PriceScreen = {
  arm: number;
  offer: string;
  current: string;
  currency: string;
  price?: string;
  reason?: string;
  known?: number;
  total?: number;
  candidates?: number;
  gains?: string[];
  required?: number;
  capacity?: number;
  segments?: { group: number; price: string; gain: string }[];
};

function PriceExperiments({ run, path, busy, iterate }: Props) {
  const [screens, setScreens] = useState<PriceScreen[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    request<PriceScreen[]>(path + "/" + run.id + "/pricing")
      .then((x) => {
        if (current) setScreens(x);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [path, run.id]);
  return (
    <article className="researchBox">
      <h3>Price experiments</h3>
      <p>
        Each offer is screened against simulated willingness to pay. We select
        the shared price with the largest minimum contribution gain across
        trials, weighted by audience share. Candidates must be able to match
        baseline contribution within capacity and meet any selected revenue
        requirement.
      </p>
      <p className="hint">
        Gains per 100 people assume one purchase from everyone whose stated
        limit covers the price. Missing estimates count as no purchase. Capacity
        is checked separately. Actual conversion, fixed costs and profit remain
        unknown.
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !screens ? (
        <p>Comparing saved price estimates…</p>
      ) : (
        screens.map((s) => (
          <section key={s.arm}>
            <h4>
              {s.offer} · {s.currency} {s.current}
              {s.price && <> → {s.price}</>}
            </h4>
            {s.total != null && (
              <small>
                {s.known} of {s.total} valid estimates · {s.candidates ?? 0}{" "}
                feasible prices
              </small>
            )}
            {s.reason && <p>{s.reason}</p>}
            {s.gains && (
              <p>
                Contribution gain per 100 by trial ·{" "}
                {s.gains.map((g) => s.currency + " " + g).join(" / ")}
                <br />
                Units needed to match baseline contribution · {
                  s.required
                } of {s.capacity} capacity
              </p>
            )}
            {!!s.segments?.length && (
              <details>
                <summary>Segment estimates</summary>
                <p>
                  These are separate sensitivity estimates. The experiment uses
                  one shared price.
                </p>
                {s.segments.map((g) => (
                  <p key={g.group}>
                    <b>{run.data.design.groups[g.group].name}</b> · {s.currency}{" "}
                    {g.price} · Minimum gain per 100 of {s.currency} {g.gain}
                  </p>
                ))}
              </details>
            )}
            {s.price && (
              <>
                <p className="hint">
                  Check that the terms contain no conflicting prices. Keep the
                  same customers, terms, costs and capacity. This sends{" "}
                  {run.analysis.profiles * run.data.design.repeats} new
                  decisions plus embeddings, diagnosis and strategy to the
                  configured provider. A saved revision reopens without new
                  calls.
                </p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (s.price) iterate({ arm: s.arm, price: s.price });
                  }}
                >
                  Test {s.offer} at {s.currency} {s.price}
                </button>
              </>
            )}
          </section>
        ))
      )}
    </article>
  );
}

export default function Observatory(props: Props) {
  const { run, path } = props;
  const [advice, record] = useState<Advice | undefined>(run.data.advice),
    [pending, setPending] = useState(false),
    [warning, message] = useState("");
  async function advise() {
    setPending(true);
    message("");
    try {
      record(
        await request<Advice>(
          path + "/" + run.id + "/playbook" + (advice ? "?refresh=true" : ""),
          "POST",
          {},
        ),
      );
    } catch (e) {
      message((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  const brief = advice && (
    <article className="researchBox">
      <h3>
        {advice.recommendation || "Decision playbook"}
        {advice.recommendation === "Proceed" && " to a real-world test"}
      </h3>
      <p>
        {run.analysis.verdict}{" "}
        {run.analysis.winner !== null &&
          "Leading option · " +
            run.data.snapshot.rows[run.analysis.winner].name}
      </p>
      <small>
        {advice.model} · {date(advice.created)}
      </small>
      <p>{advice.diagnosis}</p>
      {advice.rationale && (
        <p>
          <b>Strategic rationale</b> · {advice.rationale}
        </p>
      )}
      {advice.positioning && (
        <p>
          <b>Positioning</b> · {advice.positioning}
        </p>
      )}
      <p>
        <b>Counterargument</b> · {advice.counterargument}
      </p>
      {!!advice.segment_tradeoffs?.length && (
        <section>
          <h4>Contribution by segment</h4>
          <p>
            Highest simulated contribution per 100 people among offers meeting
            the contribution threshold within capacity. Assumes one sale per
            positive choice. Excludes fixed costs and shared capacity across
            groups.
          </p>
          {advice.segment_tradeoffs.map((x) => (
            <p key={x.group}>
              <b>{run.data.design.groups[x.group].name}</b> · {x.offer} ·{" "}
              {x.currency} {x.contribution_per_100}
            </p>
          ))}
        </section>
      )}
      <SegmentPlan run={run} advice={advice} />
      <div className="fd-print-actions">
        {advice.actions.map((a) => (
          <p key={a.group}>
            <b>{run.data.design.groups[a.group].name}</b> · {a.action}
            <br />
            Risk · {a.risk}
            {a.economics && (
              <>
                <br />
                Economics · {a.economics}
              </>
            )}
          </p>
        ))}
      </div>
      <p>
        <b>Next experiment</b> · {advice.next_test}
      </p>
      <p>
        <b>Stopping rule</b> · {advice.stop_rule}
      </p>
      {advice.recommendation === "Pivot" && advice.revision_terms && (
        <section className="fd-pivot">
          <h4>Revised proposal</h4>
          <blockquote>{advice.revision_terms}</blockquote>
          <p>
            Same audience and baseline. Only the proposed offer is
            re-simulated.
            {run.data.snapshot.version > 0 && " Price and cost stay fixed."}
          </p>
          <button
            className="primary"
            disabled={props.busy}
            onClick={() => props.iterate()}
          >
            Re-simulate revised strategy
          </button>
        </section>
      )}
      {advice.references.map((s) => {
        const cited = (run.data.audience_sources ?? [])
          .flatMap((source) => source.sources)
          .find((row) => row.url === s.url);
        const title =
          s.title ||
          cited?.excerpt ||
          (() => {
            try {
              return new URL(s.url).hostname.replace(/^www\./, "");
            } catch {
              return "Source";
            }
          })();
        return (
          <p key={s.id}>
            <a href={s.url} target="_blank" rel="noreferrer">
              [{s.id}] {title}
            </a>
          </p>
        );
      })}
    </article>
  );
  const [question, ask] = useState(""),
    [choosing, wait] = useState(false),
    [issue, warn] = useState("");
  const [layout, showPanels] = useState<Panel[]>(
    Object.keys(run.data.design.levers ?? {}).length
      ? ["InterventionExplorer", "MarketUniverse"]
      : ["MarketUniverse"],
  );
  async function compose() {
    wait(true);
    warn("");
    try {
      const result = await request<unknown>(
        path + "/" + run.id + "/report/layout",
        "POST",
        { question },
      );
      const selected = z.array(z.enum(names)).min(1).max(3).parse(result);
      showPanels(selected);
      manual(false);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const [arm, pick] = useState(1),
    [rows, set] = useState<Metric[]>([]),
    [error, fail] = useState(""),
    [fallback, manual] = useState(false);
  useEffect(() => {
    let active = true;
    request<Metric[]>(path + "/" + run.id + "/indicators")
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, run.id]);
  if (!props.compact && error) return <p role="alert">{error}</p>;
  if (!props.compact && !rows.length)
    return <p>Calculating matched indicators…</p>;
  const checks = diagnostics(run);
  const data = { ...props, rows, arm },
    metric = rows[arm] ?? rows[0];
  const program = [
    "root = Report([" + layout.map((_, i) => "p" + i).join(", ") + "])",
    ...layout.map((name, i) => "p" + i + " = " + name + '("run")'),
  ].join("\n");
  return (
    <section className="observatory">
      {run.state === "complete" &&
        (brief || (
          <div className="researchBox">
            <p>
              Send the objective, offer details, simulated results, audience
              assumptions and public excerpts to the analysis model. One model
              call, saved with this run.
            </p>
            <button className="secondary" disabled={pending} onClick={advise}>
              {pending ? "Preparing playbook…" : "Generate decision playbook"}
            </button>
            {warning && <p role="alert">{warning}</p>}
          </div>
        ))}
      {run.state === "complete" && brief && (
        <button className="secondary" disabled={pending} onClick={advise}>
          {pending ? "Refreshing playbook…" : "Refresh playbook"}
        </button>
      )}

      {props.compact ? null : (
        <>
      {run.state === "complete" && run.data.snapshot.version > 0 && (
        <PriceExperiments {...props} />
      )}
      <div className="between">
        <h2>Market analysis · {run.data.design.behavior ?? "purchase"}</h2>
        <Executive
          id={run.id.slice(0, 12)}
          title={run.data.snapshot.objective}
          summary={
            (run.analysis.winner === null
              ? ""
              : rows[run.analysis.winner].offer + " · ") + run.analysis.verdict
          }
          table={[
            ["Offer", "Intent", "Net shift", "Rival", "Coverage"],
            ...rows.map((r) => [
              r.offer,
              show("weighted", r.weighted),
              show("net", r.net),
              show("competitor", r.competitor),
              show("coverage", r.coverage),
            ]),
          ]}
          sections={[
            [
              "Decision",
              [
                run.data.design.public_offer,
                [
                  rows[0].offer,
                  run.data.snapshot.inputs.currency,
                  run.data.snapshot.inputs.baseline.price,
                ]
                  .filter(Boolean)
                  .join(" · "),
                "Constraint · " + run.data.design.constraint,
                ...rows.map(
                  (r, i) => r.offer + " · " + run.analysis.feasibility[i],
                ),
                ...run.data.snapshot.inputs.variants.map((v, i) =>
                  [
                    rows[i + 1].offer,
                    run.data.snapshot.inputs.currency,
                    v.price,
                    v.terms,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ),
              ],
            ],
            [
              "Audience",
              [
                run.data.design.industry || "",
                run.data.design.competitor
                  ? "Current customers of " + run.data.design.competitor
                  : "",
                ...run.data.design.groups.map(
                  (g) =>
                    g.name +
                    " · " +
                    g.size +
                    " profiles · " +
                    g.weight +
                    "% assumed · " +
                    g.brief,
                ),
              ],
            ],
            [
              "Method",
              [
                (run.data.design.behavior ?? "purchase") +
                  " intent · " +
                  run.data.model.name +
                  " · " +
                  run.data.design.repeats +
                  " trial(s) · " +
                  date(run.created),
                "Intent uses assumed group weights. Net shift and rival choice use matched responses without weights. Simulated decisions require validation with real customers.",
              ],
            ],
            ["Simulation quality", checks],
            [
              "Audience evidence",
              run.data.design.evidence
                ? [
                    run.data.design.evidence.source +
                      " · " +
                      run.data.design.evidence.period +
                      " · " +
                      run.data.design.evidence.currency,
                    ...observedSummary(run.data.design.evidence),
                    ...rows.map(
                      (r) =>
                        r.offer +
                        " · Income correlation " +
                        show("incomeCorrelation", r.incomeCorrelation) +
                        " · Revenue-weighted sentiment " +
                        show("revenueSentiment", r.revenueSentiment),
                    ),
                  ]
                : [],
            ],
            [
              "Diagnostic report",
              run.data.diagnostic
                ? [
                    run.data.diagnostic.summary,
                    ...run.data.diagnostic.risks.map((x) => "Risk · " + x),
                    ...run.data.diagnostic.opportunities.map(
                      (x) => "Opportunity · " + x,
                    ),
                    run.data.diagnostic.uncertainty,
                  ]
                : [],
            ],
            [
              "Playbook",
              advice
                ? [
                    advice.recommendation || "",
                    advice.rationale || "",
                    advice.positioning || "",
                    advice.diagnosis,
                    advice.revision_terms || "",
                    ...advice.actions.map(
                      (x) =>
                        run.data.design.groups[x.group].name +
                        " · " +
                        x.action +
                        " · Risk · " +
                        x.risk +
                        " · " +
                        (x.economics || ""),
                    ),
                    advice.counterargument,
                    advice.next_test,
                    advice.stop_rule,
                  ]
                : [],
            ],
            [
              "Research sources",
              Array.from(
                new Set([
                  ...(run.data.audience_sources ?? []).flatMap((s) =>
                    s.sources.map((x) => x.url),
                  ),
                  ...(advice?.references ?? []).map((x) => x.url),
                ]),
              ),
            ],
          ]}
        />
        <button onClick={() => download(data)}>
          <Download /> CSV
        </button>
        <button onClick={() => printReport("printMarket")}>
          <Printer /> Print / PDF
        </button>
      </div>
      <details className="explain">
        <summary>
          Simulation quality · Sensitivity, repeatability and costs
        </summary>
        {checks.map((v, i) => (
          <p key={i}>{v}</p>
        ))}
      </details>
      <div className="reportHead">
        <label>
          Inspect offer
          <select value={arm} onChange={(e) => pick(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={i} value={i}>
                {r.offer}
              </option>
            ))}
          </select>
        </label>
        {(["weighted", "net", "competitor", "coverage"] as const).map((k) => (
          <div key={k}>
            <small>{labels[k]}</small>
            <b>{show(k, metric[k])}</b>
          </div>
        ))}
      </div>
      <div className="askLine">
        <input
          aria-label="Ask about this market"
          value={question}
          maxLength={400}
          placeholder="Which customers switched, and why?"
          onChange={(e) => ask(e.target.value)}
        />
        <button
          className="secondary"
          disabled={choosing || !question.trim()}
          onClick={compose}
        >
          {choosing ? "Selecting…" : "Build AI view"}
        </button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      <nav aria-label="Market report">
        {names.map((n) => (
          <button
            key={n}
            disabled={choosing}
            aria-pressed={layout.includes(n)}
            onClick={() => showPanels([n])}
          >
            {titles[n]}
          </button>
        ))}
      </nav>
      <Context.Provider value={data}>
        {fallback ? (
          layout.map((name) => {
            const View = panels[name];
            return <View key={name + arm} />;
          })
        ) : (
          <Renderer
            key={
              layout.join(".") +
              (layout.includes("ObjectionClusters") ? arm : "")
            }
            library={library}
            isStreaming={false}
            response={program}
            onError={(errors) => {
              if (errors.length) manual(true);
            }}
          />
        )}
      </Context.Provider>
      <div className="printedMarket">
        {brief}
        <h1>Foresight · Simulated market</h1>
        <p>{run.data.snapshot.objective}</p>
        <p>{run.data.design.public_offer}</p>
        <p>
          {date(run.created)} · {run.data.model.name} · {run.analysis.profiles}{" "}
          simulated profiles · {run.data.design.repeats} trials
        </p>
        <p>{run.analysis.verdict}</p>
        {run.data.design.groups.map((g) => (
          <p key={g.name}>
            {g.name} · {g.weight}% assumed weight · {g.size} profiles
          </p>
        ))}
        {rows.map((r, i) => (
          <article key={i}>
            <h2>{r.offer}</h2>
            <p>
              {run.data.snapshot.inputs.currency}{" "}
              {
                (i
                  ? run.data.snapshot.inputs.variants[i - 1]
                  : run.data.snapshot.inputs.baseline
                ).price
              }{" "}
              · {r.feasibility} ·{" "}
              {run.data.snapshot.inputs.variants[i - 1]?.terms}
            </p>
            <p>
              {fields.map((k) => labels[k] + " " + show(k, r[k])).join(" · ")}
            </p>
          </article>
        ))}
        <p>
          These hypothetical choices are not a sales forecast. Confirm with
          independent evidence.
        </p>
      </div>
        </>
      )}
    </section>
  );
}
