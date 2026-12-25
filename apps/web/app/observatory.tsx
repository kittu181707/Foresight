import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import {
  ArrowRight,
  Download,
  Info,
  Printer,
  RefreshCw,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import { observedSummary } from "./cohorts";
import { diagnostics } from "./diagnostics";
import Executive from "./executive";
import { date, printReport, request } from "./model";
import type { Advice, Run } from "./market";
import {
  AvatarInitials,
  BaselineLeverBar,
  DeltaBadge,
  LiftCard,
  MiniMeter,
  MotionShell,
  NumberTicker,
  ShimmerBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
  type Tone,
} from "./motion-ui";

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

const CHOICE_TONE: Record<string, Tone> = {
  buy: "positive",
  accept: "positive",
  defer: "amber",
  uncertain: "amber",
  decline: "rose",
  competitor: "rose",
  missing: "neutral",
};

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

function recTone(rec?: string | null): Tone {
  if (!rec) return "cobalt";
  if (/proceed|go|scale|launch/i.test(rec) && !/conditional/i.test(rec))
    return "positive";
  if (/stop|abort|reject|cancel|no-go/i.test(rec)) return "rose";
  if (/pivot/i.test(rec)) return "violet";
  return "amber";
}

function resolveRefTitle(
  run: Run,
  s: { id: number; url: string; title?: string },
) {
  if (s.title) return s.title;
  const cited = (run.data.audience_sources ?? [])
    .flatMap((source) => source.sources)
    .find((row) => row.url === s.url);
  if (cited && "excerpt" in cited && typeof cited.excerpt === "string" && cited.excerpt)
    return cited.excerpt;
  try {
    return new URL(s.url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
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

function computeEffects(run: Run, rows: Metric[]) {
  const { snapshot, design } = run.data;
  return Object.keys(design.levers ?? {}).map((key) => {
    const deltas: number[] = [];
    snapshot.rows.forEach(({ changes }, i) => {
      if (!changes.includes(key)) return;
      const j = snapshot.rows.findIndex(
        (x) =>
          x.changes.length === changes.length - 1 &&
          x.changes.every((k) => k !== key && changes.includes(k)),
      );
      const on = rows[i]?.weighted,
        off = rows[j]?.weighted;
      if (on != null && off != null) deltas.push(on - off);
    });
    const complete = rows.length > 0 && deltas.length === rows.length / 2;
    const avg =
      complete && deltas.length
        ? deltas.reduce((a, b) => a + b, 0) / deltas.length
        : null;
    return { key, deltas, complete, avg };
  });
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
    <div className="people fs-stack">
      <div className="fs-row fs-wrap" style={{ gap: 10 }}>
        <select
          aria-label="Trial"
          value={trial}
          onChange={(e) => set(Number(e.target.value))}
          style={{ margin: 0, width: "auto", minHeight: 34 }}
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
          style={{ margin: 0, width: "auto", minWidth: 160, minHeight: 34 }}
        >
          <option value="">All groups</option>
          {design.groups.map((g, i) => (
            <option key={i} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={
            changed
              ? "fs-btn fs-btn-primary fs-btn-sm"
              : "fs-btn fs-btn-secondary fs-btn-sm"
          }
          aria-pressed={changed}
          onClick={() => toggle(!changed)}
        >
          {changed ? "Show everyone" : "Changed choices only"}
        </button>
      </div>
      <p className="hint" style={{ margin: 0 }}>
        Each dot represents one simulated profile. Rings indicate a different
        choice from baseline.
      </p>
      <div className="personGrid">
        <div className="fs-stack" style={{ gap: 12 }}>
          {choices.map((c) => {
            const members = people.filter((x) => x.choice === c);
            return (
              members.length > 0 && (
                <div className="personLane" key={c}>
                  <span className="fs-row" style={{ gap: 6 }}>
                    <StatusPill tone={CHOICE_TONE[c] ?? "neutral"}>
                      {c} · {members.length}
                    </StatusPill>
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
          <aside
            className="fs-card-flat"
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div className="fs-row">
              <AvatarInitials name={person.name} size="sm" />
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", color: "var(--ink)" }}>
                  {person.name}
                </strong>
                <div className="fs-row" style={{ gap: 6, marginTop: 2 }}>
                  <StatusPill
                    tone={CHOICE_TONE[person.base?.choice ?? "missing"] ?? "neutral"}
                  >
                    {person.base?.choice || "Missing"}
                  </StatusPill>
                  <ArrowRight size={12} aria-hidden="true" />
                  <StatusPill tone={CHOICE_TONE[person.choice] ?? "neutral"}>
                    {person.choice}
                  </StatusPill>
                </div>
              </div>
            </div>
            {records[person.id]?.goal && (
              <p style={{ fontSize: 13 }}>{records[person.id]?.goal}</p>
            )}
            <p style={{ fontSize: 13.5, color: "var(--ink-2)" }}>
              {person.answer?.reason || "No recorded answer"}
            </p>
            {person.answer?.passage && (
              <small className="fd-note">{person.answer.passage}</small>
            )}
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
    <div className="fs-stack" style={{ gap: 12 }}>
      <p className="fd-note">
        Group objections across trials using the configured embedding provider.
        A response joins a representative at cosine similarity of 0.78 or
        higher.
      </p>
      <div>
        <button
          type="button"
          className="secondary fs-btn fs-btn-secondary fs-btn-sm"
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
          <ScanSearch size={15} aria-hidden="true" />
          {busy ? "Grouping…" : "Group objections"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div className="fs-stack" style={{ gap: 10 }}>
          <StatusPill tone="neutral">
            {result.model} · {result.groups.length} themes
          </StatusPill>
          {result.groups.map((g) => (
            <details key={g.keys[0]} className="fs-card-flat">
              <summary style={{ fontWeight: 600, color: "var(--ink)" }}>
                <StatusPill tone="rose">{g.keys.length}</StatusPill>{" "}
                <span style={{ marginLeft: 8 }}>{g.quote}</span>
              </summary>
              <div className="fs-stack" style={{ gap: 6, marginTop: 10 }}>
                {g.keys.map((k) => (
                  <p key={k} style={{ fontSize: 13 }}>
                    <strong className="fs-tabular">{k}</strong> ·{" "}
                    {run.data.records[k]?.reason}
                  </p>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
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
    <div className="fs-stack" style={{ gap: 12 }}>
      <label
        className="fs-row fs-wrap"
        style={{ gap: 10, fontSize: 13, fontWeight: 580, color: "var(--ink-2)" }}
      >
        Compare with a saved run
        <select
          value={prior}
          onChange={(e) => pick(e.target.value)}
          style={{ margin: 0, width: "auto", minWidth: 240, minHeight: 34 }}
        >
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
                {h.competitor?.slice(0, 50) || "Focal"} · {h.id.slice(0, 8)}
              </option>
            ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {prior && (
        <div className="fs-callout" data-tone="amber">
          <Info
            size={15}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>
            Runs may use different offers, models and audiences. Compare
            descriptively.
          </span>
        </div>
      )}
      <div className="fs-table-wrap" tabIndex={0}>
        <table className="fs-table">
          <thead>
            <tr>
              <th>Simulated metric</th>
              {[...rows, ...previous].map((r, i) => (
                <th className="num" key={i}>
                  {i >= rows.length ? "Comparison · " : ""}
                  {r.offer}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map((k) => (
              <tr key={k}>
                <td style={{ fontWeight: 580, color: "var(--ink)" }}>
                  {labels[k]}
                </td>
                {[...rows, ...previous].map((r, i) => (
                  <td className="num" key={i}>
                    {show(k, r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ margin: 0 }}>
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
    </div>
  );
}

function Strategy() {
  const { run, rows } = useContext(Context)!;
  const [goal, set] = useState(""),
    [cap, limit] = useState("");
  const { snapshot, design } = run.data;
  const best = run.analysis.winner;
  const effects = computeEffects(run, rows);
  const baseWeighted = rows[0]?.weighted;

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
    <div className="fs-stack" style={{ gap: 14 }}>
      {effects.length > 0 && baseWeighted != null && (
        <div className="fs-stack" style={{ gap: 10 }}>
          <div>
            <h4>Isolated change in weighted intent</h4>
            <p className="fd-note">
              Each comparison toggles one dimension and holds the others fixed.
              Average across combinations, in percentage points.
            </p>
          </div>
          {effects.map(({ key, complete, avg }) =>
            complete && avg != null ? (
              <BaselineLeverBar
                key={key}
                label={key}
                baseline={baseWeighted}
                value={baseWeighted + avg}
                valueLabel={`${(baseWeighted + avg).toFixed(1)}%`}
                deltaLabel={`${avg >= 0 ? "+" : ""}${avg.toFixed(1)} pp`}
              />
            ) : (
              <div key={key} className="fs-between fs-card-flat">
                <b>{key}</b>
                <StatusPill tone="neutral">Awaiting complete trials</StatusPill>
              </div>
            ),
          )}
        </div>
      )}

      <div className="fs-callout" data-tone="cobalt">
        <span>
          <strong>
            {best === null ? "No stable recommendation" : rows[best].offer}
          </strong>{" "}
          · {run.analysis.verdict}
        </span>
      </div>

      <div className="fs-grid fs-grid-2" data-gap="sm">
        <label style={{ margin: 0 }}>
          Minimum simulated intent share (%)
          <input
            type="number"
            min={0}
            max={100}
            value={goal}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label style={{ margin: 0 }}>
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

      {frontier.length > 0 && (
        <div className="fs-row fs-wrap" style={{ gap: 6 }}>
          <span className="fd-note">Best trade-offs:</span>
          {frontier.map((o) => (
            <StatusPill key={o.i} tone="positive">
              {o.r.offer}
            </StatusPill>
          ))}
        </div>
      )}

      {options.length > 0 ? (
        <div className="fs-stack" style={{ gap: 10 }}>
          {options.map(({ r, i, changes }) => (
            <div className="strategyLine" key={i}>
              <span>
                <strong style={{ color: "var(--ink)" }}>{r.offer}</strong>
                {changes.length > 0 && (
                  <span className="fd-note"> · {changes.join(", ")}</span>
                )}
                {snapshot.inputs.variants[i - 1]?.terms && (
                  <small>{snapshot.inputs.variants[i - 1].terms}</small>
                )}
              </span>
              <MiniMeter
                value={r.weighted ?? 0}
                max={100}
                tone="cobalt"
                height={9}
                ariaLabel={`${r.offer} weighted intent ${r.weighted}%`}
              />
              <b className="fs-tabular">{r.weighted}%</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="fs-callout" data-tone="neutral">
          <span>
            No fully measured alternative meets those conditions. Revise the
            comparison or collect missing responses.
          </span>
        </div>
      )}

      {options.length > 0 && (
        <p className="fd-note">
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
    </div>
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
      <article className="fs-card-flat">
        <h3 style={{ marginBottom: 12 }}>{titles[name]}</h3>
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
  component: ({ props, renderNode }) => (
    <div className="fs-stack">{renderNode(props.children)}</div>
  ),
});
const library = createLibrary({
  root: "Report",
  components: [root, ...blocks],
});

function PriceExperimentsCard({
  run,
  screens,
  error,
  busy,
  iterate,
}: {
  run: Run;
  screens?: PriceScreen[];
  error: string;
  busy: boolean;
  iterate: Props["iterate"];
}) {
  const hasFinancialVersion =
    run.state === "complete" && run.data.snapshot.version > 0;
  const maxCoverage = Math.max(
    1,
    ...(screens ?? []).map((s) => s.total ?? 1),
  );
  const leaderArm = useMemo(() => {
    if (!screens?.length) return null;
    const candidates = screens.filter((s) => Boolean(s.price));
    if (!candidates.length) return null;
    const score = (s: PriceScreen) =>
      Math.min(...(s.gains ?? []).map((g) => Number(g) || 0));
    return candidates.reduce((best, cur) =>
      score(cur) > score(best) ? cur : best,
    ).arm;
  }, [screens]);

  return (
    <LiftCard padding="md">
      <div className="fs-card-head">
        <div>
          <h3>Price experiments</h3>
          <p className="fd-note">
            Saved responses screened against stated willingness to pay
          </p>
        </div>
        <StatusPill tone="neutral">No new model calls</StatusPill>
      </div>

      {!hasFinancialVersion ? (
        <div className="fs-callout" data-tone="neutral">
          <Info
            size={15}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>
            Price screening requires a completed run with a locked financial
            version (unit economics and capacity).
          </span>
        </div>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !screens ? (
        <div className="fs-stack" style={{ gap: 10 }}>
          <ShimmerBar height={22} />
          <ShimmerBar height={22} width="86%" />
          <ShimmerBar height={22} width="92%" />
        </div>
      ) : !screens.length ? (
        <div className="fs-callout" data-tone="neutral">
          <span>No price screening candidates were returned for this run.</span>
        </div>
      ) : (
        <div className="fs-stack" style={{ gap: 12 }}>
          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Offer & price</th>
                  <th>WTP coverage</th>
                  <th className="num">Min gain / 100</th>
                  <th className="num">Units / Cap</th>
                </tr>
              </thead>
              <tbody>
                {screens.map((s) => {
                  const minGain = s.gains?.length
                    ? Math.min(...s.gains.map((g) => Number(g)))
                    : null;
                  return (
                    <tr key={s.arm}>
                      <td>
                        <div
                          className="fs-row"
                          style={{ gap: 6, flexWrap: "wrap" }}
                        >
                          <strong style={{ color: "var(--ink)" }}>
                            {s.offer}
                          </strong>
                          {leaderArm === s.arm && (
                            <StatusPill tone="cobalt">Leader</StatusPill>
                          )}
                        </div>
                        <div
                          className="fd-note fs-tabular"
                          style={{ fontSize: 12 }}
                        >
                          {s.currency} {s.current}
                          {s.price ? ` → ${s.currency} ${s.price}` : ""}
                        </div>
                      </td>
                      <td>
                        {s.total != null ? (
                          <div className="fs-row" style={{ gap: 8 }}>
                            <MiniMeter
                              value={s.known ?? 0}
                              max={s.total || maxCoverage}
                              tone={leaderArm === s.arm ? "cobalt" : "neutral"}
                              height={7}
                              width={68}
                              ariaLabel={`${s.offer} valid estimates`}
                            />
                            <span
                              className="fd-note fs-tabular"
                              style={{ fontSize: 12 }}
                            >
                              {s.known}/{s.total}
                            </span>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="num">
                        {minGain != null && Number.isFinite(minGain)
                          ? `${s.currency} ${minGain.toFixed(0)}`
                          : "—"}
                      </td>
                      <td className="num">
                        {s.required != null && s.capacity != null
                          ? `${s.required} / ${s.capacity}`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {screens.map((s) =>
            s.price || s.reason || s.segments?.length ? (
              <div
                key={s.arm}
                className="fs-card-flat"
                style={{ fontSize: 12.5 }}
              >
                <div className="fs-between fs-wrap" style={{ gap: 8 }}>
                  <div>
                    <strong style={{ color: "var(--ink)" }}>
                      {s.offer} · {s.currency} {s.current}
                      {s.price ? ` → ${s.price}` : ""}
                    </strong>
                    {s.candidates != null && (
                      <span className="fd-note">
                        {" "}
                        · {s.candidates} feasible prices
                      </span>
                    )}
                  </div>
                  {s.price && (
                    <button
                      type="button"
                      className="secondary fs-btn fs-btn-secondary fs-btn-sm"
                      disabled={busy}
                      onClick={() => {
                        if (s.price) iterate({ arm: s.arm, price: s.price });
                      }}
                    >
                      Test {s.offer} at {s.currency} {s.price}
                    </button>
                  )}
                </div>
                {s.reason && <p style={{ marginTop: 6 }}>{s.reason}</p>}
                {s.gains && (
                  <p className="fd-note" style={{ marginTop: 4 }}>
                    Contribution gain / 100 by trial:{" "}
                    {s.gains.map((g) => `${s.currency} ${g}`).join(" / ")}
                  </p>
                )}
                {!!s.segments?.length && (
                  <details style={{ marginTop: 6 }}>
                    <summary>Segment estimates</summary>
                    <p className="fd-note" style={{ marginTop: 4 }}>
                      Separate sensitivity estimates; the experiment uses one
                      shared price.
                    </p>
                    <div className="fs-stack" style={{ gap: 4, marginTop: 6 }}>
                      {s.segments.map((g) => (
                        <p key={g.group}>
                          <b>{run.data.design.groups[g.group]?.name}</b> ·{" "}
                          {s.currency} {g.price} · Min gain / 100:{" "}
                          {s.currency} {g.gain}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ) : null,
          )}

          <div
            className="fs-callout"
            data-tone="cobalt"
            style={{ marginTop: "auto" }}
          >
            <Info
              size={15}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>
              <strong>Not a demand curve.</strong> Gains per 100 assume one
              purchase from everyone whose stated limit covers the price;
              missing estimates count as no purchase. Validate the chosen price
              with real customers before launch.
            </span>
          </div>
        </div>
      )}
    </LiftCard>
  );
}

export default function Observatory(props: Props) {
  const { run, path } = props;
  const [advice, record] = useState<Advice | undefined>(run.data.advice),
    [pending, setPending] = useState(false),
    [warning, message] = useState("");
  const [screens, setScreens] = useState<PriceScreen[]>();
  const [screenError, setScreenError] = useState("");
  const [question, ask] = useState(""),
    [choosing, wait] = useState(false),
    [issue, warn] = useState("");
  const [layout, showPanels] = useState<Panel[]>(
    Object.keys(run.data.design.levers ?? {}).length
      ? ["InterventionExplorer", "MarketUniverse"]
      : ["MarketUniverse"],
  );
  const [arm, pick] = useState(1),
    [rows, set] = useState<Metric[]>([]),
    [error, fail] = useState(""),
    [fallback, manual] = useState(false);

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

  useEffect(() => {
    if (
      props.compact ||
      run.state !== "complete" ||
      run.data.snapshot.version <= 0
    )
      return;
    let active = true;
    request<PriceScreen[]>(path + "/" + run.id + "/pricing")
      .then((x) => {
        if (active) setScreens(x);
      })
      .catch((e) => {
        if (active) setScreenError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, run.id, run.state, run.data.snapshot.version, props.compact]);

  const mostAtRiskSegment = useMemo(() => {
    const inspectArm =
      run.analysis.winner ?? Math.min(1, run.data.snapshot.rows.length - 1);
    const evaluated = run.data.design.groups
      .map((g, idx) => {
        const members = Array.from({ length: g.size }, (_, j) => {
          const rec = run.data.records[`${idx}.${j}.0.${inspectArm}`] as
            | (Run["data"]["records"][string] & {
                sentiment_score?: number | null;
                engagement?: string;
                relationship?: string;
              })
            | undefined;
          const prof = run.data.records[`${idx}.${j}`];
          return { rec, prof };
        }).filter((x) => x.rec);
        const existing = members.filter(
          (x) => x.prof?.relationship === "existing",
        );
        const churnCount = existing.filter((x) =>
          ["leave", "reduce"].includes(x.rec?.engagement ?? ""),
        ).length;
        const churnPct =
          existing.length &&
          existing.every(
            (x) => x.rec?.engagement && x.rec.engagement !== "unknown",
          )
            ? (100 * churnCount) / existing.length
            : null;
        const scores = members.flatMap((x) =>
          typeof x.rec?.sentiment_score === "number"
            ? [x.rec.sentiment_score]
            : [],
        );
        const avgSent = scores.length
          ? scores.reduce((a, b) => a + b, 0) / scores.length
          : null;
        return { g, idx, churnPct, avgSent, count: members.length };
      });
    const withRisk = evaluated.filter(
      (x) => x.churnPct != null || x.avgSent != null,
    );
    if (!withRisk.length) return null;
    withRisk.sort((a, b) => {
      const cd = (b.churnPct ?? -1) - (a.churnPct ?? -1);
      if (cd !== 0) return cd;
      return (a.avgSent ?? 1) - (b.avgSent ?? 1);
    });
    return withRisk[0];
  }, [run]);

  const segmentWtpCeilings = useMemo(() => {
    const inspectArm =
      run.analysis.winner ?? Math.min(1, run.data.snapshot.rows.length - 1);
    return run.data.design.groups.map((_, idx) => {
      const vals = Array.from(
        { length: run.data.design.groups[idx].size },
        (_, j) => {
          const rec = run.data.records[`${idx}.${j}.0.${inspectArm}`] as
            | (Run["data"]["records"][string] & {
                willingness_to_pay?: number | null;
                wtp_currency?: string | null;
              })
            | undefined;
          return rec?.willingness_to_pay != null && rec.wtp_currency
            ? { v: rec.willingness_to_pay, c: rec.wtp_currency }
            : null;
        },
      ).filter((x): x is { v: number; c: string } => Boolean(x));
      if (!vals.length || new Set(vals.map((x) => x.c)).size > 1) return "—";
      const avg = vals.reduce((s, x) => s + x.v, 0) / vals.length;
      return `${vals[0].c} ${avg.toLocaleString(undefined, { maximumFractionDigits: 1 })}`;
    });
  }, [run]);

  const proposalTargetIdx =
    advice?.revision_arm ||
    run.analysis.winner ||
    Math.min(1, run.data.snapshot.rows.length - 1);
  const proposalTargetOffer = run.data.snapshot.rows[proposalTargetIdx];

  const proposalCard = (
    <section
      className="fs-proposal-card"
      aria-label="Proposal and playbook"
    >
      <div className="fs-between fs-wrap" style={{ gap: 10 }}>
        <div className="fs-row" style={{ gap: 8 }}>
          <Sparkles
            size={17}
            aria-hidden="true"
            style={{ color: "var(--violet)" }}
          />
          <h3 style={{ fontSize: 16 }}>
            {advice?.recommendation === "Pivot" && advice.revision_terms
              ? "Revised proposal"
              : advice
                ? `${advice.recommendation || "Decision"} playbook`
                : "Revised proposal"}
          </h3>
        </div>
        <div className="fs-row" style={{ gap: 8 }}>
          {run.state === "complete" && advice && (
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              disabled={pending}
              onClick={advise}
            >
              <RefreshCw size={13} aria-hidden="true" />
              {pending ? "Refreshing…" : "Refresh playbook"}
            </button>
          )}
          <StatusPill tone={recTone(advice?.recommendation)}>
            {advice?.recommendation || "Draft"}
          </StatusPill>
        </div>
      </div>

      {!advice ? (
        <div className="fs-stack" style={{ gap: 12, flex: 1 }}>
          <div className="fs-proposal-tier">
            <p className="fd-note">
              Generate the decision playbook to inspect strategic rationale,
              counterarguments, next experiments, and any recommended revised
              offer terms.
            </p>
          </div>
          {run.state === "complete" && (
            <div className="fs-proposal-total">
              <span className="fd-note">One model call, saved with run</span>
              <button
                type="button"
                className="primary fs-btn fs-btn-primary"
                disabled={pending}
                onClick={advise}
              >
                <Sparkles size={14} aria-hidden="true" />
                {pending ? "Preparing…" : "Generate decision playbook"}
              </button>
            </div>
          )}
          {warning && <p role="alert">{warning}</p>}
        </div>
      ) : (
        <div className="fs-stack" style={{ gap: 10, flex: 1 }}>
          {advice.recommendation === "Pivot" && advice.revision_terms && (
            <div className="fs-proposal-tier fd-pivot">
              <div className="fs-between" style={{ marginBottom: 6 }}>
                <StatusPill tone="violet">Revised terms</StatusPill>
                <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                  {proposalTargetOffer?.name}
                </strong>
              </div>
              <p
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  color: "var(--ink)",
                }}
              >
                {advice.revision_terms}
              </p>
              <p className="fd-note" style={{ marginTop: 6, fontSize: 12 }}>
                Same audience and baseline. Only the proposed offer is
                re-simulated.
                {run.data.snapshot.version > 0 && " Price and cost stay fixed."}
              </p>
            </div>
          )}

          <div className="fs-proposal-tier">
            <b
              style={{
                fontSize: 12.5,
                color: "var(--ink)",
                display: "block",
                marginBottom: 4,
              }}
            >
              Diagnosis & verdict
            </b>
            <p
              style={{
                fontSize: 13,
                lineHeight: 1.5,
                color: "var(--ink-2)",
              }}
            >
              {advice.diagnosis}
            </p>
            {advice.rationale && (
              <p
                style={{
                  fontSize: 12.5,
                  marginTop: 6,
                  color: "var(--ink-2)",
                }}
              >
                <b>Rationale:</b> {advice.rationale}
              </p>
            )}
            {advice.positioning && (
              <p
                style={{
                  fontSize: 12.5,
                  marginTop: 4,
                  color: "var(--ink-2)",
                }}
              >
                <b>Positioning:</b> {advice.positioning}
              </p>
            )}
            <p style={{ fontSize: 12.5, marginTop: 6, color: "var(--muted)" }}>
              <b>Counterargument:</b> {advice.counterargument}
            </p>
          </div>

          <div className="fs-proposal-tier">
            <p style={{ fontSize: 12.5, color: "var(--ink-2)" }}>
              <b>Next experiment:</b> {advice.next_test}
            </p>
            <p
              style={{
                fontSize: 12.5,
                marginTop: 4,
                color: "var(--ink-2)",
              }}
            >
              <b>Stopping rule:</b> {advice.stop_rule}
            </p>
            {!!advice.references.length && (
              <div
                className="fs-row fs-wrap"
                style={{ marginTop: 8, gap: 8, fontSize: 12 }}
              >
                {advice.references.map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--accent)" }}
                  >
                    [{s.id}] {resolveRefTitle(run, s)}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="fs-proposal-total">
            <div>
              <div className="fd-note" style={{ fontSize: 11.5 }}>
                {advice.model} · {date(advice.created)}
              </div>
              {advice.recommendation === "Pivot" && advice.revision_terms && (
                <div className="fd-note fs-tabular" style={{ fontSize: 11.5 }}>
                  {run.analysis.profiles * run.data.design.repeats} new
                  decisions + diagnosis & playbook
                </div>
              )}
            </div>
            {advice.recommendation === "Pivot" && advice.revision_terms && (
              <button
                type="button"
                className="primary fs-btn fs-btn-primary"
                disabled={props.busy}
                onClick={() => props.iterate()}
              >
                <Sparkles size={14} aria-hidden="true" />
                Re-simulate revised strategy
              </button>
            )}
          </div>
          {warning && <p role="alert">{warning}</p>}
        </div>
      )}
    </section>
  );

  if (props.compact) {
    return (
      <MotionShell>
        <section
          className="observatory fs-stack"
          style={{ padding: 0, border: 0, background: "transparent" }}
        >
          {run.state === "complete" ? proposalCard : null}
        </section>
      </MotionShell>
    );
  }

  if (error) return <p role="alert">{error}</p>;
  if (!rows.length) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Calculating matched indicators…</p>
          <ShimmerBar height={20} />
          <ShimmerBar height={20} width="78%" />
          <ShimmerBar height={90} />
        </div>
      </LiftCard>
    );
  }

  const checks = diagnostics(run);
  const safeArm = Math.min(arm, rows.length - 1);
  const data = { ...props, rows, arm: safeArm },
    metric = rows[safeArm] ?? rows[0];
  const baseRow = rows[0];
  const baseWeighted = baseRow?.weighted;
  const effects = computeEffects(run, rows);
  const completedEffects = effects
    .filter((e): e is typeof e & { avg: number } => e.complete && e.avg != null)
    .sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg));
  const strongestLever = completedEffects[0];
  const winnerIdx = run.analysis.winner;
  const winnerRow = winnerIdx != null ? rows[winnerIdx] : null;
  const tradeoffByGroup = new Map(
    (advice?.segment_tradeoffs ?? []).map((t) => [t.group, t]),
  );

  const program = [
    "root = Report([" + layout.map((_, i) => "p" + i).join(", ") + "])",
    ...layout.map((name, i) => "p" + i + " = " + name + '("run")'),
  ].join("\n");

  const briefForPrint = advice && (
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
        <blockquote>{advice.revision_terms}</blockquote>
      )}
      {advice.references.map((s) => (
        <p key={s.id}>
          <a href={s.url} target="_blank" rel="noreferrer">
            [{s.id}] {resolveRefTitle(run, s)}
          </a>
        </p>
      ))}
    </article>
  );

  return (
    <MotionShell>
      <section
        className="observatory fs-stack"
        style={{ padding: 0, border: 0, background: "transparent" }}
      >
        <div className="fs-section-head" style={{ marginBottom: 4 }}>
          <div>
            <span className="fs-kicker">Simulate · Deep dive</span>
            <h2 style={{ fontSize: 22, marginTop: 2 }}>
              Market analysis · {run.data.design.behavior ?? "purchase"}
            </h2>
            <p className="fd-note">
              Isolated levers, price experiments, segment strategy, and revised
              proposals from the current run.
            </p>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <Executive
              id={run.id.slice(0, 12)}
              title={run.data.snapshot.objective}
              summary={
                (run.analysis.winner === null
                  ? ""
                  : rows[run.analysis.winner].offer + " · ") +
                run.analysis.verdict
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
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              onClick={() => download(data)}
            >
              <Download size={14} aria-hidden="true" /> CSV
            </button>
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              onClick={() => printReport("printMarket")}
            >
              <Printer size={14} aria-hidden="true" /> Print / PDF
            </button>
          </div>
        </div>

        <StaggerGrid cols={4} gap="md">
          <StaggerItem index={0}>
            <LiftCard accent="cobalt" padding="md">
              <span className="fs-kpi-label">Baseline weighted intent</span>
              <div className="fs-kpi-value" style={{ marginTop: 8 }}>
                {baseWeighted != null ? (
                  <NumberTicker value={baseWeighted} suffix="%" decimals={1} />
                ) : (
                  "—"
                )}
              </div>
              <span className="fs-kpi-sub" style={{ marginTop: 6 }}>
                {[
                  baseRow?.offer,
                  run.data.snapshot.inputs.baseline.price
                    ? `${run.data.snapshot.inputs.currency} ${run.data.snapshot.inputs.baseline.price}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </LiftCard>
          </StaggerItem>

          <StaggerItem index={1}>
            <LiftCard accent="emerald" padding="md">
              <span className="fs-kpi-label">
                {strongestLever ? "Strongest isolated lever" : "Leading offer"}
              </span>
              <div
                className="fs-kpi-value"
                style={{
                  marginTop: 8,
                  fontSize: strongestLever ? undefined : 20,
                }}
              >
                {strongestLever ? (
                  <NumberTicker
                    value={strongestLever.avg}
                    sign
                    decimals={1}
                    suffix=" pts"
                  />
                ) : winnerRow ? (
                  winnerRow.offer
                ) : (
                  "No clear leader"
                )}
              </div>
              <span className="fs-kpi-sub" style={{ marginTop: 6 }}>
                {strongestLever && baseWeighted != null
                  ? `${strongestLever.key} → ${(baseWeighted + strongestLever.avg).toFixed(1)}% intent`
                  : winnerRow?.net != null
                    ? `${winnerRow.net > 0 ? "+" : ""}${winnerRow.net} pp vs baseline`
                    : run.analysis.verdict}
              </span>
            </LiftCard>
          </StaggerItem>

          <StaggerItem index={2}>
            <LiftCard accent="rose" padding="md">
              <span className="fs-kpi-label">Most at-risk segment</span>
              <div
                className="fs-kpi-value"
                style={{ marginTop: 8, fontSize: 19 }}
              >
                {mostAtRiskSegment
                  ? mostAtRiskSegment.g.name
                  : "Insufficient data"}
              </div>
              <span className="fs-kpi-sub" style={{ marginTop: 6 }}>
                {mostAtRiskSegment
                  ? [
                      `${mostAtRiskSegment.g.weight}% of base`,
                      mostAtRiskSegment.churnPct != null
                        ? `${Math.round(mostAtRiskSegment.churnPct)}% churn risk`
                        : mostAtRiskSegment.avgSent != null
                          ? `sentiment ${mostAtRiskSegment.avgSent > 0 ? "+" : ""}${mostAtRiskSegment.avgSent.toFixed(2)}`
                          : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "No segment risk data"}
              </span>
            </LiftCard>
          </StaggerItem>

          <StaggerItem index={3}>
            <LiftCard accent="violet" padding="md">
              <span className="fs-kpi-label">
                {advice?.recommendation === "Pivot"
                  ? "Revised proposal"
                  : "Strategic verdict"}
              </span>
              <div
                className="fs-kpi-value"
                style={{ marginTop: 8, fontSize: 20 }}
              >
                {advice?.recommendation || "Pending playbook"}
              </div>
              <div className="fs-row fs-wrap" style={{ marginTop: 6, gap: 6 }}>
                {advice ? (
                  <StatusPill tone={recTone(advice.recommendation)}>
                    {proposalTargetOffer?.name || "Draft"}
                  </StatusPill>
                ) : run.state === "complete" ? (
                  <button
                    type="button"
                    className="fs-btn fs-btn-secondary fs-btn-sm"
                    disabled={pending}
                    onClick={advise}
                  >
                    {pending ? "Preparing…" : "Generate playbook"}
                  </button>
                ) : (
                  <span className="fs-kpi-sub">Run incomplete</span>
                )}
              </div>
            </LiftCard>
          </StaggerItem>
        </StaggerGrid>

        <div className="fs-grid fs-grid-2">
          <LiftCard padding="md">
            <div className="fs-card-head">
              <div>
                <h3>
                  {effects.length > 0
                    ? "Isolated change in weighted intent"
                    : "Variant intent vs baseline"}
                </h3>
                <p className="fd-note">
                  {effects.length > 0
                    ? "Each lever applied alone against the baseline"
                    : "No factorial lever matrix in this run — showing tested offers vs baseline"}
                </p>
              </div>
              {baseWeighted != null && (
                <StatusPill tone="cobalt">Base {baseWeighted}%</StatusPill>
              )}
            </div>

            {baseWeighted == null ? (
              <div className="fs-callout" data-tone="neutral">
                <span>
                  Baseline weighted intent is unavailable for this run.
                </span>
              </div>
            ) : effects.length > 0 ? (
              <div className="fs-stack" style={{ gap: 16 }}>
                {effects
                  .slice()
                  .sort((a, b) => Math.abs(b.avg ?? 0) - Math.abs(a.avg ?? 0))
                  .map(({ key, complete, avg }) =>
                    complete && avg != null ? (
                      <BaselineLeverBar
                        key={key}
                        label={key}
                        baseline={baseWeighted}
                        value={baseWeighted + avg}
                        valueLabel={`${(baseWeighted + avg).toFixed(1)}%`}
                        deltaLabel={`${avg >= 0 ? "+" : ""}${avg.toFixed(1)} pts`}
                      />
                    ) : (
                      <div key={key} className="fs-between fs-card-flat">
                        <strong style={{ fontSize: 13 }}>{key}</strong>
                        <StatusPill tone="neutral">
                          Awaiting complete trials
                        </StatusPill>
                      </div>
                    ),
                  )}
                <p
                  className="fd-note"
                  style={{ marginTop: "auto", paddingTop: 6 }}
                >
                  Vertical marker indicates baseline {baseWeighted}%. Bars show
                  weighted intent averaged across matched combinations.
                </p>
              </div>
            ) : rows.length > 1 ? (
              <div className="fs-stack" style={{ gap: 16 }}>
                {rows.slice(1).map((r, idx) => {
                  const val = r.weighted;
                  if (val == null) {
                    return (
                      <div key={idx} className="fs-between fs-card-flat">
                        <strong style={{ fontSize: 13 }}>{r.offer}</strong>
                        <StatusPill tone="neutral">Incomplete</StatusPill>
                      </div>
                    );
                  }
                  const delta = val - baseWeighted;
                  return (
                    <BaselineLeverBar
                      key={idx}
                      label={r.offer}
                      baseline={baseWeighted}
                      value={val}
                      valueLabel={`${val.toFixed(1)}%`}
                      deltaLabel={`${delta >= 0 ? "+" : ""}${delta.toFixed(1)} pts`}
                    />
                  );
                })}
                <p
                  className="fd-note"
                  style={{ marginTop: "auto", paddingTop: 6 }}
                >
                  Vertical marker indicates baseline {baseWeighted}%.
                  Multi-change variants are not isolated causal effects.
                </p>
              </div>
            ) : (
              <div className="fs-callout" data-tone="neutral">
                <span>Add variant offers to compare intent shifts.</span>
              </div>
            )}
          </LiftCard>

          <PriceExperimentsCard
            run={run}
            screens={screens}
            error={screenError}
            busy={props.busy}
            iterate={props.iterate}
          />
        </div>

        <div className="fs-grid fs-grid-2">
          <LiftCard padding="md">
            <div className="fs-card-head">
              <div>
                <h3>Segment strategy</h3>
                <p className="fd-note">
                  Price ceiling, best-fit offer and message per archetype
                </p>
              </div>
              <StatusPill tone="neutral">
                {run.data.design.groups.length} segments
              </StatusPill>
            </div>

            {advice ? (
              <div className="fs-stack" style={{ gap: 12 }}>
                <div className="fs-table-wrap">
                  <table className="fs-table">
                    <thead>
                      <tr>
                        <th>Segment</th>
                        <th className="num">Avg WTP</th>
                        <th>Best fit</th>
                        <th>Action to lead with</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...advice.actions]
                        .sort((a, b) => a.group - b.group)
                        .map((act) => {
                          const seg = run.data.design.groups[act.group];
                          const trade = tradeoffByGroup.get(act.group);
                          return (
                            <tr key={act.group}>
                              <td>
                                <strong
                                  style={{
                                    color: "var(--ink)",
                                    display: "block",
                                  }}
                                >
                                  {seg?.name}
                                </strong>
                                <span
                                  className="fd-note fs-tabular"
                                  style={{ fontSize: 12 }}
                                >
                                  {seg?.size} profiles · {seg?.weight}%
                                </span>
                              </td>
                              <td className="num">
                                {segmentWtpCeilings[act.group] ?? "—"}
                              </td>
                              <td>
                                {trade ? (
                                  <StatusPill tone="positive">
                                    {trade.offer}
                                  </StatusPill>
                                ) : (
                                  <StatusPill tone="neutral">
                                    Core mix
                                  </StatusPill>
                                )}
                              </td>
                              <td>
                                <div
                                  style={{
                                    fontSize: 13,
                                    color: "var(--ink-2)",
                                  }}
                                >
                                  {act.action}
                                </div>
                                <div
                                  className="fd-note"
                                  style={{ fontSize: 11.5, marginTop: 3 }}
                                >
                                  Risk: {act.risk}
                                  {act.economics ? ` · ${act.economics}` : ""}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
                <p className="fd-note" style={{ marginTop: "auto" }}>
                  Average WTP reflects stated switching thresholds, not observed
                  purchases.
                </p>
              </div>
            ) : (
              <div className="fs-stack" style={{ gap: 12 }}>
                <p className="fd-note">
                  Send the objective, offer details, simulated results, audience
                  assumptions and public excerpts to the analysis model to build
                  segment-level recommendations.
                </p>
                {run.state === "complete" && (
                  <div>
                    <button
                      type="button"
                      className="secondary fs-btn fs-btn-secondary"
                      disabled={pending}
                      onClick={advise}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      {pending
                        ? "Preparing playbook…"
                        : "Generate decision playbook"}
                    </button>
                  </div>
                )}
                {warning && <p role="alert">{warning}</p>}
              </div>
            )}
          </LiftCard>

          {proposalCard}
        </div>

        <LiftCard padding="md">
          <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
            <div>
              <h3>Interactive report explorer</h3>
              <p className="fd-note">
                Inspect individual profiles, cross-run scorecards, objection
                clusters, and frontier filters.
              </p>
            </div>
            <label
              className="fs-row"
              style={{
                margin: 0,
                gap: 8,
                fontSize: 13,
                fontWeight: 560,
                color: "var(--muted)",
              }}
            >
              Inspect offer
              <select
                value={safeArm}
                onChange={(e) => pick(Number(e.target.value))}
                style={{
                  margin: 0,
                  width: "auto",
                  minWidth: 160,
                  minHeight: 34,
                }}
              >
                {rows.map((r, i) => (
                  <option key={i} value={i}>
                    {r.offer}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <StaggerGrid cols={4} gap="sm" style={{ marginBottom: 14 }}>
            {(["weighted", "net", "competitor", "coverage"] as const).map(
              (k) => (
                <div key={k} className="fs-card-flat">
                  <span className="fs-kpi-label">{labels[k]}</span>
                  <div
                    className="fs-row"
                    style={{ marginTop: 4, alignItems: "baseline" }}
                  >
                    <strong className="fs-kpi-value" style={{ fontSize: 20 }}>
                      {show(k, metric[k])}
                    </strong>
                    {k === "net" && metric.net != null && (
                      <DeltaBadge value={metric.net} unit=" pp" />
                    )}
                  </div>
                </div>
              ),
            )}
          </StaggerGrid>

          <div
            className="fs-row fs-wrap"
            style={{ gap: 10, marginBottom: 12 }}
          >
            <input
              aria-label="Ask about this market"
              value={question}
              maxLength={400}
              placeholder="Which customers switched, and why?"
              onChange={(e) => ask(e.target.value)}
              style={{ margin: 0, flex: "1 1 240px", minHeight: 36 }}
            />
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary"
              disabled={choosing || !question.trim()}
              onClick={compose}
            >
              {choosing ? "Selecting…" : "Build AI view"}
            </button>
          </div>
          {issue && <p role="alert">{issue}</p>}

          <nav
            aria-label="Market report"
            className="fs-row fs-wrap"
            style={{ gap: 6, marginBottom: 14 }}
          >
            {names.map((n) => (
              <button
                key={n}
                type="button"
                className={
                  layout.includes(n)
                    ? "fs-btn fs-btn-primary fs-btn-sm"
                    : "fs-btn fs-btn-secondary fs-btn-sm"
                }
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
              <div className="fs-stack" style={{ gap: 14 }}>
                {layout.map((name) => {
                  const View = panels[name];
                  return (
                    <div key={name + safeArm} className="fs-card-flat">
                      <h3 style={{ marginBottom: 12 }}>{titles[name]}</h3>
                      <View />
                    </div>
                  );
                })}
              </div>
            ) : (
              <Renderer
                key={
                  layout.join(".") +
                  (layout.includes("ObjectionClusters") ? safeArm : "")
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
        </LiftCard>

        <details className="explain">
          <summary>
            Simulation quality · Sensitivity, repeatability and costs
          </summary>
          <div className="fs-stack" style={{ gap: 6, marginTop: 8 }}>
            {checks.map((v, i) => (
              <p key={i} style={{ fontSize: 13 }}>
                {v}
              </p>
            ))}
          </div>
        </details>

        <div className="printedMarket">
          {briefForPrint}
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
      </section>
    </MotionShell>
  );
}
