import {
  AudienceForm,
  audienceIssue,
  initialAudience,
  AudienceSummary,
  type Audience,
} from "./cohorts";
import Concept from "./concept";
import { Allocation } from "./research";
import Observatory from "./observatory";
import Dashboard from "./dashboard";
import Theater from "./theater";
import Lab from "./lab";
import Reality from "./reality";
import { useEffect, useState, useRef } from "react";
import {
  Activity,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  UsersRound,
} from "lucide-react";
import { request, date, type Project } from "./model";
import type { Snapshot } from "./compare";
import {
  AvatarInitials,
  DeltaBadge,
  LiftCard,
  MiniMeter,
  NumberTicker,
  ShimmerBar,
  StatusPill,
  type Tone,
} from "./motion-ui";

type Group = { name: string; brief: string; size: number; weight: number };
type Trial = {
  matched: number;
  valid: number[];
  segments: { name: string; matched: number; buys: number[] }[];
  shares: number[] | null;
  buys: number[];
  sales: (number | null)[];
  leader: number | null;
};
type Analysis = {
  profiles: number;
  rounds: Trial[];
  winner: number | null;
  verdict: string;
  feasibility: string[];
};
type Answer = {
  goal: string;
  current_provider?: string;
  relationship?: string;
  constraint: string;
  maximum: number | null;
  alternative: string;
  choice: string;
  understood: string;
  unclear: string;
  reason: string;
  evidence: string;
  passage: string;
};
type Summary = {
  behavior?: string | null;
  competitor?: string | null;
  id: string;
  state: string;
  created: string;
};
export type Timing = {
  seconds: number;
  calls: number;
  cost_count: number;
  cost_usd: number;
};
export type Diagnostic = {
  summary: string;
  risks: string[];
  opportunities: string[];
  uncertainty: string;
  model: string;
};
export type Advice = {
  revision_arm?: number | null;
  rationale?: string | null;
  positioning?: string | null;
  model: string;
  created: string;
  segment_tradeoffs?: {
    group: number;
    offer: string;
    currency: string;
    contribution_per_100: string;
  }[];
  recommendation?: string;
  revision_terms?: string | null;
  diagnosis: string;
  counterargument: string;
  next_test: string;
  stop_rule: string;
  references: { id: number; url: string; title?: string }[];
  actions: {
    group: number;
    action: string;
    risk: string;
    economics?: string | null;
  }[];
};
export type Run = Summary & {
  revision: number;
  analysis: Analysis;
  data: {
    previous?: {
      choices: Record<string, string>;
      id: string;
      iteration: number;
      price?: string;
      terms: string;
      arm: number;
      shares: number[];
      offer: string;
    };
    stage?: string;
    progress?: { completed: number; failed: number };
    diversity_model?: string | null;
    profile_batches?: number;
    recovery?: { parent: string; missing: number };
    diversity?: {
      evaluated: number;
      flagged: number;
      excluded: number;
      replaced: number;
      semantic: boolean;
      model?: string | null;
    };
    diagnostic?: Diagnostic;
    execution?: Record<string, Timing>;
    advice?: Advice;
    snapshot: Snapshot;
    model: { remote?: string; name: string; digest: string; prompt: string };
    design: Audience & {
      automate?: boolean;
      behavior?: string;
      levers?: Record<string, string>;
      revision: number;
      groups: Group[];
      public_offer: string;
      constraint: string;
      repeats: number;
    };
    seed: number;
    cost_usd?: number;
    cost_count?: number;
    inference_seconds?: number;
    steps: number;
    limit: number;
    attempts: number;
    notice?: string;
    records: Record<string, Answer>;
    errors: Record<string, string>;
    facts: Project["facts"];
    audience_sources?: {
      id: string;
      query: string;
      execution?: Timing | null;
      captured: string;
      sources: { id: number; url: string; excerpt?: string }[];
    }[];
  };
};

const blank = () => ({ name: "", brief: "", size: "", weight: "" });
const running = (s?: string) => s === "queued" || s === "running";
const offers = (s: Snapshot) => [s.inputs.baseline, ...s.inputs.variants];

const runStateTone = (s?: string): Tone =>
  s === "complete"
    ? "positive"
    : s === "queued" || s === "running"
      ? "cobalt"
      : s === "ready"
        ? "violet"
        : s === "failed"
          ? "rose"
          : s === "partial" || s === "paused" || s === "cancelled"
            ? "amber"
            : "neutral";

const choiceTone = (choice?: string): Tone => {
  const c = (choice || "").toLowerCase();
  if (!c) return "neutral";
  if (
    c.includes("buy") ||
    c.includes("accept") ||
    c.includes("adopt") ||
    c.includes("retain") ||
    c.includes("continue") ||
    c.includes("recommend") ||
    c.includes("return")
  )
    return "positive";
  if (c.includes("decline") || c.includes("reject") || c.includes("leave"))
    return "rose";
  if (c.includes("defer") || c.includes("later") || c.includes("wait"))
    return "amber";
  if (c.includes("competitor") || c.includes("rival") || c.includes("other"))
    return "violet";
  return "neutral";
};

function Execution({ run }: { run: Run }) {
  const d = run.data;
  const phases = Object.entries(d.execution ?? {});
  if (!phases.length) return null;
  const prior = d.audience_sources?.filter((s) => s.execution) ?? [];
  const sums = phases.reduce(
    (a, [, x]) => ({
      seconds: a.seconds + x.seconds,
      calls: a.calls + x.calls,
      cost_usd: a.cost_usd + x.cost_usd,
      cost_count: a.cost_count + x.cost_count,
    }),
    { seconds: 0, calls: 0, cost_usd: 0, cost_count: 0 },
  );
  const row = (name: string, x: Timing, bold = false) => (
    <tr
      key={name}
      style={
        bold
          ? { background: "var(--accent-wash)", fontWeight: 650 }
          : undefined
      }
    >
      <td>
        <strong style={{ color: "var(--ink)" }}>{name}</strong>
      </td>
      <td className="num">{x.seconds.toFixed(1)}s</td>
      <td className="num">{x.calls}</td>
      <td className="num">
        {x.cost_count ? "$" + x.cost_usd.toFixed(6) : "—"}
      </td>
      <td className="num">
        {x.cost_count} / {x.calls}
      </td>
    </tr>
  );
  return (
    <details className="fs-card-flat" style={{ padding: "11px 14px" }}>
      <summary
        style={{
          cursor: "pointer",
          fontWeight: 600,
          fontSize: 13.5,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span>Execution details</span>
        <StatusPill tone="cobalt">
          {sums.seconds.toFixed(1)}s · {sums.calls} calls
        </StatusPill>
      </summary>
      <div className="fs-stack" style={{ gap: 10, marginTop: 12 }}>
        <div className="fs-table-wrap" tabIndex={0}>
          <table className="fs-table">
            <thead>
              <tr>
                <th>Stage</th>
                <th className="num">Time</th>
                <th className="num">Remote calls</th>
                <th className="num">Reported USD</th>
                <th className="num">Cost coverage</th>
              </tr>
            </thead>
            <tbody>
              {phases.map(([key, v]) => row(key, v))}
              {row("Run subtotal", sums, true)}
              {prior.map((s, i) =>
                row("Source " + (i + 1) + " · " + s.query, s.execution!),
              )}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Run subtotal excludes previously captured research, queue time, manual
          analysis and unreported costs. Source rows are separate. Missing
          charges stay unknown.
        </p>
      </div>
    </details>
  );
}

function Results({ a, s }: { a: Analysis; s: Snapshot }) {
  return (
    <LiftCard accent={a.winner !== null ? "emerald" : "slate"} padding="md">
      <div className="fs-card-head fs-wrap">
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Trial breakdown</h3>
          <p className="hint" style={{ margin: "3px 0 0" }}>
            Matched profiles evaluated across every offer arm
          </p>
        </div>
        <StatusPill tone={a.winner !== null ? "positive" : "neutral"} dot>
          {a.winner !== null ? `Leader: ${s.rows[a.winner].name}` : "No winner"}
        </StatusPill>
      </div>

      <div className="fs-stack" style={{ gap: 14 }}>
        <div
          className="fs-banner-verdict"
          data-tone={a.winner !== null ? "positive" : "cobalt"}
          style={{ padding: "14px 18px" }}
        >
          <div style={{ fontSize: 14, color: "var(--ink)" }}>
            {a.winner !== null && <strong>{s.rows[a.winner].name} · </strong>}
            {a.verdict}
          </div>
        </div>

        {a.rounds.map((trial, r) => (
          <section key={r} className="fs-stack" style={{ gap: 10 }}>
            <div className="fs-between fs-wrap">
              <h4 style={{ margin: 0, fontSize: 14.5, color: "var(--ink)" }}>
                Trial {r + 1}
              </h4>
              <StatusPill tone="cobalt">
                {trial.matched} of {a.profiles} matched
              </StatusPill>
            </div>
            <div className="fs-table-wrap" tabIndex={0}>
              <table className="fs-table">
                <thead>
                  <tr>
                    <th>Offer</th>
                    <th className="num">Missing</th>
                    <th className="num">Positive choices</th>
                    <th>Weighted share</th>
                    <th className="num">Capped units</th>
                    <th>Constraint</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((row, i) => {
                    const isLeader = trial.leader === i;
                    const feasible =
                      a.feasibility[i].toLowerCase().includes("pass") ||
                      a.feasibility[i].toLowerCase().includes("feasible") ||
                      a.feasibility[i].toLowerCase().includes("meet") ||
                      a.feasibility[i].toLowerCase().includes("none");
                    return (
                      <tr key={i}>
                        <td>
                          <div className="fs-row" style={{ gap: 6 }}>
                            <strong style={{ color: "var(--ink)" }}>
                              {row.name}
                            </strong>
                            {isLeader && (
                              <StatusPill tone="positive">Leader</StatusPill>
                            )}
                          </div>
                        </td>
                        <td className="num">{a.profiles - trial.valid[i]}</td>
                        <td className="num">
                          {trial.buys[i]} / {trial.matched}
                        </td>
                        <td>
                          {trial.shares ? (
                            <div
                              className="fs-row"
                              style={{ gap: 8, minWidth: 130 }}
                            >
                              <MiniMeter
                                value={trial.shares[i]}
                                max={100}
                                tone={isLeader ? "positive" : "cobalt"}
                                width={76}
                                height={7}
                              />
                              <strong className="fs-tabular">
                                {trial.shares[i]}%
                              </strong>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="num">
                          {trial.matched ? (trial.sales[i] ?? "Unknown") : "—"}
                        </td>
                        <td>
                          <StatusPill tone={feasible ? "positive" : "amber"}>
                            {a.feasibility[i]}
                          </StatusPill>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {trial.segments.length > 0 && (
              <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                {trial.segments.map((group, g) => (
                  <span
                    key={g}
                    className="fs-card-flat"
                    style={{ padding: "7px 11px", fontSize: 12.5 }}
                  >
                    <strong style={{ color: "var(--ink)" }}>
                      {group.name}
                    </strong>{" "}
                    <span className="hint" style={{ margin: 0 }}>
                      ·{" "}
                      {s.rows
                        .map(
                          (row, i) =>
                            row.name + " " + group.buys[i] + "/" + group.matched,
                        )
                        .join(" · ")}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </section>
        ))}

        <p className="hint" style={{ margin: 0 }}>
          Each trial uses profiles with a valid choice for every offer. Weighted
          share sums each group’s positive rate times its assumed weight. Capped
          units count matched positive choices up to capacity. These
          hypothetical choices do not estimate population demand.
        </p>
      </div>
    </LiftCard>
  );
}

function Stress({ run, path }: { run: Run; path: string }) {
  const s = run.data.snapshot;
  const [weights, setWeights] = useState(
    run.data.design.groups.map((g) => String(g.weight)),
  );
  const [costs, setCosts] = useState(offers(s).map((o) => o.cost ?? ""));
  const [result, setResult] = useState<Analysis>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const sumWeights = weights.reduce((acc, v) => acc + (Number(v) || 0), 0);

  async function check() {
    wait(true);
    fail("");
    setResult(undefined);
    try {
      setResult(
        await request<Analysis>(path + "/" + run.id + "/stress", "POST", {
          weights: weights.map(Number),
          costs: costs.map((c) => c || null),
        }),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

  return (
    <LiftCard accent="amber" padding="md">
      <details>
        <summary
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            fontWeight: 700,
            fontSize: 15.5,
            listStyle: "none",
          }}
        >
          <span className="fs-row" style={{ gap: 8 }}>
            <SlidersHorizontal size={16} color="var(--amber)" />
            <span>Test a different audience mix or unit cost</span>
          </span>
          <StatusPill tone={sumWeights === 100 ? "positive" : "amber"}>
            Weights: {sumWeights}%
          </StatusPill>
        </summary>
        <div className="fs-stack" style={{ gap: 14, marginTop: 14 }}>
          <p className="hint" style={{ margin: 0 }}>
            Recalculate saved responses without calling the model. Costs affect
            eligibility only with the contribution constraint. Weights must
            total 100%.
          </p>
          <fieldset
            disabled={busy}
            style={{ border: 0, padding: 0, margin: 0 }}
            className="fs-stack"
          >
            <div className="fs-grid fs-grid-auto" style={{ gap: 12 }}>
              {weights.map((v, i) => (
                <label key={i}>
                  {run.data.design.groups[i].name} %
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={v}
                    onChange={(e) => {
                      setResult(undefined);
                      setWeights(
                        weights.map((x, j) => (i === j ? e.target.value : x)),
                      );
                    }}
                  />
                </label>
              ))}
            </div>
            {run.data.design.constraint === "contribution" && (
              <div className="fs-grid fs-grid-auto" style={{ gap: 12 }}>
                {costs.map((v, i) => (
                  <label key={i}>
                    {s.rows[i].name} unit cost
                    <input
                      type="number"
                      min={0}
                      step=".01"
                      value={v}
                      onChange={(e) => {
                        setResult(undefined);
                        setCosts(
                          costs.map((x, j) => (i === j ? e.target.value : x)),
                        );
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="fs-between fs-wrap">
              <StatusPill tone={sumWeights === 100 ? "neutral" : "amber"}>
                Total {sumWeights}% of 100%
              </StatusPill>
              <button
                className="secondary"
                disabled={busy}
                onClick={check}
              >
                {busy ? "Recalculating…" : "Recalculate"}
              </button>
            </div>
          </fieldset>
          {error && (
            <div role="alert" className="fs-callout" data-tone="rose">
              <span>{error}</span>
            </div>
          )}
          {result && (
            <div className="fs-stack" style={{ gap: 12 }}>
              <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                <DeltaBadge
                  label={
                    result.winner !== run.analysis.winner
                      ? "Recommendation changed"
                      : "Recommendation unchanged"
                  }
                  tone={
                    result.winner !== run.analysis.winner ? "amber" : "positive"
                  }
                />
              </div>
              <Results a={result} s={s} />
            </div>
          )}
        </div>
      </details>
    </LiftCard>
  );
}

function Responses({ run }: { run: Run }) {
  const { records, design, snapshot: s, errors } = run.data;
  const [segment, filter] = useState("");
  const [changed, only] = useState(false);

  return (
    <LiftCard accent="cobalt" padding="md">
      <details>
        <summary
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            fontWeight: 700,
            fontSize: 15.5,
            listStyle: "none",
          }}
        >
          <span className="fs-row" style={{ gap: 8 }}>
            <UsersRound size={16} color="var(--accent)" />
            <span>Inspect customers and their choices</span>
          </span>
          <StatusPill tone="cobalt">
            {run.analysis.profiles} profiles
          </StatusPill>
        </summary>

        <div className="fs-stack" style={{ gap: 12, marginTop: 14 }}>
          <div className="fs-between fs-wrap" style={{ gap: 10 }}>
            <select
              aria-label="Filter customers"
              value={segment}
              onChange={(e) => filter(e.target.value)}
              style={{ width: "auto", minWidth: 200, margin: 0 }}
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
              className={changed ? "primary fs-btn-sm" : "secondary fs-btn-sm"}
              aria-pressed={changed}
              onClick={() => only(!changed)}
            >
              {changed ? "Show all choices" : "Only changed choices"}
            </button>
          </div>

          <div className="fs-stack" style={{ gap: 8 }}>
            {design.groups.map((g, i) =>
              segment !== "" && Number(segment) !== i
                ? null
                : Array.from({ length: g.size }, (_, j) => {
                    const id = i + "." + j,
                      p = records[id];
                    const trials = run.analysis.rounds.map((_, r) =>
                      s.rows.map((_, a) => records[id + "." + r + "." + a]),
                    );
                    if (
                      changed &&
                      !trials.some(
                        (t) =>
                          new Set(t.map((x) => x?.choice).filter(Boolean))
                            .size > 1,
                      )
                    )
                      return null;
                    const displayName = `${g.name} P${j + 1}`;
                    return (
                      <details
                        key={id}
                        className="fs-card-flat marketProfile"
                        style={{ padding: "11px 14px" }}
                      >
                        <summary
                          style={{
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            flexWrap: "wrap",
                            listStyle: "none",
                          }}
                        >
                          <AvatarInitials name={displayName} size="sm" />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong
                              style={{ fontSize: 13.5, color: "var(--ink)" }}
                            >
                              {g.name} · Profile {j + 1}
                            </strong>
                            <span
                              className="hint"
                              style={{
                                display: "block",
                                margin: "1px 0 0",
                                fontSize: 12,
                              }}
                            >
                              {p?.goal || errors[id] || "Unavailable"}
                            </span>
                          </div>
                          <div className="fs-row fs-wrap" style={{ gap: 5 }}>
                            {trials[0]?.map((x, idx) => (
                              <StatusPill
                                key={idx}
                                tone={choiceTone(x?.choice)}
                              >
                                {x?.choice || "Missing"}
                              </StatusPill>
                            ))}
                          </div>
                        </summary>

                        <div
                          className="fs-stack"
                          style={{ gap: 10, marginTop: 12 }}
                        >
                          {p && (
                            <div
                              className="fs-row fs-wrap"
                              style={{ gap: 6, fontSize: 12.5 }}
                            >
                              {p.relationship && (
                                <StatusPill tone="neutral">
                                  {p.relationship}
                                </StatusPill>
                              )}
                              {p.current_provider && (
                                <StatusPill tone="violet">
                                  Provider: {p.current_provider}
                                </StatusPill>
                              )}
                              <StatusPill tone="neutral">
                                Constraint: {p.constraint}
                              </StatusPill>
                              <StatusPill tone="neutral">
                                Alt: {p.alternative}
                              </StatusPill>
                              <StatusPill tone="cobalt">
                                Max:{" "}
                                {p.maximum == null
                                  ? "unspecified"
                                  : s.inputs.currency + " " + p.maximum}
                              </StatusPill>
                            </div>
                          )}

                          {trials.map((t, r) => (
                            <div
                              key={r}
                              className="fs-grid fs-grid-auto"
                              style={{ gap: 10 }}
                            >
                              {t.map((x, a) => (
                                <article
                                  key={a}
                                  style={{
                                    padding: 12,
                                    borderRadius: 10,
                                    background: "var(--surface)",
                                    border: "1px solid var(--line)",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 6,
                                  }}
                                >
                                  <div
                                    className="fs-between fs-wrap"
                                    style={{ gap: 6 }}
                                  >
                                    <strong
                                      style={{
                                        fontSize: 13,
                                        color: "var(--ink)",
                                      }}
                                    >
                                      Trial {r + 1} · {s.rows[a].name}
                                    </strong>
                                    <StatusPill tone={choiceTone(x?.choice)}>
                                      {x?.choice || "Missing"}
                                    </StatusPill>
                                  </div>
                                  {x ? (
                                    <>
                                      <p style={{ margin: 0, fontSize: 13 }}>
                                        {x.reason}
                                      </p>
                                      <p
                                        className="hint"
                                        style={{ margin: 0, fontSize: 12 }}
                                      >
                                        <strong>Understood:</strong>{" "}
                                        {x.understood}
                                      </p>
                                      <p
                                        className="hint"
                                        style={{ margin: 0, fontSize: 12 }}
                                      >
                                        <strong>Unclear:</strong> {x.unclear}
                                      </p>
                                      <small
                                        className="hint"
                                        style={{ margin: 0, fontSize: 11.5 }}
                                      >
                                        Referenced {x.evidence} · {x.passage}
                                      </small>
                                    </>
                                  ) : (
                                    <p
                                      className="hint"
                                      style={{ margin: 0, fontSize: 12.5 }}
                                    >
                                      {errors[id + "." + r + "." + a] ||
                                        "No response recorded"}
                                    </p>
                                  )}
                                </article>
                              ))}
                            </div>
                          ))}
                        </div>
                      </details>
                    );
                  }),
            )}
          </div>
        </div>
      </details>
    </LiftCard>
  );
}

export default function Market({
  project: p,
  guided = false,
  advanced = true,
}: {
  project: Project;
  guided?: boolean;
  advanced?: boolean;
}) {
  const path = "/" + p.id + "/market";
  const eligible = (p.comparisons || []).filter(
    (s) => s.confirmed === p.confirmed,
  );
  const [version, select] = useState(0);
  const snap = eligible.find((s) => s.version === version) || eligible.at(-1);
  const [groups, edit] = useState([blank()]);
  const [text, write] = useState("");
  const [repeat, repeatSet] = useState("");
  const [constraint, requirement] = useState("");
  const [history, list] = useState<Summary[]>([]);
  const [run, set] = useState<Run>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const seq = useRef(0);
  const [automate, auto] = useState(false);
  const [audience, updateAudience] = useState(() => initialAudience(p));
  const nonce = useRef("");
  const d = run?.data;
  const current = d?.snapshot;
  const live = running(run?.state);
  const steps =
    groups.reduce((n, g) => n + Number(g.size), 0) *
    (1 + Number(repeat) * (snap?.rows.length || 0));
  const proposal = p.sources.filter((s) => s.research).at(-1)?.research;
  const total = groups.reduce((n, g) => n + Number(g.weight), 0);
  const valid =
    snap &&
    !audienceIssue(audience, groups) &&
    text.trim() &&
    repeat &&
    constraint &&
    total === 100 &&
    steps <= 1000 &&
    groups.reduce((n, g) => n + Number(g.size), 0) <= 100 &&
    groups.every(
      (g) =>
        g.name.trim() &&
        g.brief.trim() &&
        Number.isInteger(Number(g.size)) &&
        Number.isInteger(Number(g.weight)) &&
        Number(g.size) > 0 &&
        Number(g.weight) > 0,
    );

  function display(r: Run) {
    set(r);
    list((prev) =>
      [
        {
          behavior: r.data.design.behavior,
          competitor: r.data.design.competitor,
          id: r.id,
          state: r.state,
          created: r.created,
        },
        ...prev.filter((x) => x.id !== r.id),
      ].sort((a, b) => b.created.localeCompare(a.created)),
    );
  }

  useEffect(() => {
    const id = ++seq.current;
    request<Summary[]>(path)
      .then(async (h) => {
        if (id !== seq.current) return;
        list(h);
        if (h.length) {
          const r = await request<Run>(path + "/" + h[0].id);
          if (id === seq.current) set(r);
        }
      })
      .catch((e) => {
        if (id === seq.current) fail(e.message);
      });
    return () => {
      seq.current++;
    };
  }, [path]);

  // Listen for dynamic run selection from Saved Simulations Compare modal
  useEffect(() => {
    function handleSelectRun(ev: Event) {
      const detail = (ev as CustomEvent).detail;
      const runId =
        typeof detail === "string"
          ? detail
          : detail?.id || detail?.runId || "";
      if (runId) {
        const id = ++seq.current;
        wait(true);
        fail("");
        request<Run>(path + "/" + runId)
          .then((r) => {
            if (id === seq.current) {
              display(r);
              document
                .getElementById("market")
                ?.scrollIntoView({ behavior: "smooth" });
            }
          })
          .catch((e) => {
            if (id === seq.current) fail((e as Error).message);
          })
          .finally(() => {
            if (id === seq.current) wait(false);
          });
      }
    }
    window.addEventListener("foresight-select-run", handleSelectRun);
    return () =>
      window.removeEventListener("foresight-select-run", handleSelectRun);
  }, [path]);

  useEffect(() => {
    if (!live || !run) return;
    const id = seq.current;
    let active = true,
      polling = false;
    const handle = setInterval(async () => {
      if (polling || busy) return;
      polling = true;
      try {
        const url = path + "/" + run.id;
        const tick = await request<{
          revision: number;
          state: string;
          progress?: Partial<Run["data"]> & {
            completed: number;
            failed: number;
          };
        }>(url + "/progress");
        const known =
          run.data.progress?.completed ??
          Object.keys(run.data.records ?? {}).length;
        const incoming = tick.progress?.completed;
        if (
          !active ||
          id !== seq.current ||
          tick.revision < run.revision ||
          (tick.revision === run.revision &&
            incoming !== undefined &&
            incoming <= known)
        )
          return;
        if (running(tick.state) && tick.progress) {
          const { completed, failed, ...patch } = tick.progress;
          display({
            ...run,
            state: tick.state,
            revision: tick.revision,
            data: {
              ...run.data,
              stage: undefined,
              notice: undefined,
              ...patch,
              progress: { completed, failed },
            },
          });
        } else {
          const r = await request<Run>(url);
          if (active && id === seq.current) display(r);
        }
      } catch {
        if (active && id === seq.current)
          fail("Connection interrupted. Reopen the saved run to refresh.");
      } finally {
        polling = false;
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(handle);
    };
  }, [run, live, path, busy]);

  async function open(url: string, body?: object) {
    const id = ++seq.current;
    wait(true);
    fail("");
    try {
      const r = await request<Run>(url, body ? "POST" : "GET", body);
      if (id === seq.current) display(r);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

  function control(action: string) {
    if (run)
      void open(
        path + "/" + run.id + "/" + action + "?revision=" + run.revision,
        {},
      );
  }

  function fresh() {
    seq.current++;
    nonce.current = "";
    set(undefined);
    fail("");
  }

  const completedSteps = d
    ? (d.progress?.completed ?? Object.keys(d.records).length)
    : 0;
  const failedSteps = d
    ? (d.progress?.failed ?? Object.keys(d.errors).length)
    : 0;
  const stageLabel = d
    ? d.stage === "diversity"
      ? "Checking profile diversity"
      : d.stage === "themes"
        ? "Clustering reactions"
        : d.stage === "diagnostic"
          ? "Interpreting risks and opportunities"
          : d.stage === "playbook"
            ? "Preparing decision playbook"
            : completedSteps < (run?.analysis.profiles ?? 0)
              ? "Building customer profiles"
              : "Evaluating offers in matched trials"
    : "";

  return (
    <section
      id="market"
      className={guided && !advanced ? "market marketReport fs-stack" : "market fs-stack"}
      style={{ gap: 20, background: "transparent", border: 0, padding: 0 }}
    >
      {/* Sleek Run Header Bar */}
      {(advanced || !guided) && (
      <div className="fs-run-header" style={{ marginBottom: 0 }}>
        <div className="fs-run-header-top">
          <div>
            <span className="fs-kicker">
              SIMULATION · HYPOTHETICAL AUDIENCE
            </span>
            <h2 className="fs-row" style={{ gap: 10, margin: "4px 0 0" }}>
              <span>Virtual market</span>
              <StatusPill tone={runStateTone(run?.state)} dot>
                {run ? run.state : "New draft"}
              </StatusPill>
            </h2>
            <p className="fs-page-sub">
              {run && d && current
                ? `${current.version ? "Version " + current.version : "Concept comparison"} · ${run.analysis.profiles} profiles · ${d.model.name} · ${d.design.repeats} trial(s)`
                : "Test offers against synthetic customer profiles before committing budget or launching live."}
            </p>
          </div>

          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <select
              disabled={busy}
              aria-label="Run history"
              value={run?.id || ""}
              onChange={(e) =>
                e.target.value ? open(path + "/" + e.target.value) : fresh()
              }
              style={{ width: "auto", minWidth: 220, margin: 0 }}
            >
              <option value="">New experiment</option>
              {history.map((h) => (
                <option key={h.id} value={h.id}>
                  {date(h.created)} · {h.behavior ?? "purchase"} ·{" "}
                  {h.competitor?.slice(0, 40) || "Focal"} · {h.state} ·{" "}
                  {h.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      )}

      {error && (
        <div role="alert" className="fs-callout" data-tone="rose">
          <span>{error}</span>
        </div>
      )}

      {live && run && (
        <div className="fs-stack" style={{ gap: 10 }}>
          <Theater
            stage={d?.stage}
            completed={completedSteps}
            total={d?.steps ?? 1}
            profiles={run.analysis.profiles}
            company={d?.audience_sources?.at(-1)?.query}
          />
          {guided && !advanced && (
            <button
              type="button"
              className="secondary fs-btn-sm"
              style={{ alignSelf: "flex-start" }}
              onClick={() => control("cancel")}
            >
              <Square size={13} /> Cancel after current batch
            </button>
          )}
        </div>
      )}

      <fieldset
        disabled={busy}
        style={{ border: 0, padding: 0, margin: 0 }}
        className="fs-stack"
      >
        {!run && (advanced || !guided) && (
          <Concept
            project={p}
            submit={(body) => void open(path, body)}
            expanded={!snap}
          />
        )}

        {!run && guided && !advanced && (
          <div className="fs-card-flat fs-row" style={{ gap: 10 }}>
            <ShimmerBar height={10} width={120} />
            <span className="hint" style={{ margin: 0 }}>
              Preparing the matched simulation…
            </span>
          </div>
        )}

        {!run && snap && (advanced || !guided) && (
          <LiftCard accent="cobalt" padding="md">
            <div
              className="fs-stack"
              style={{ gap: 16 }}
              onChange={() => {
                nonce.current = "";
              }}
            >
              <div className="fs-card-head fs-wrap" style={{ marginBottom: 0 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    Run priced comparison experiment
                  </h3>
                  <p className="hint" style={{ margin: "3px 0 0" }}>
                    Compare purchase choices for the same profiles across saved
                    offers. Only the shared description, assigned terms and
                    price reach each viewer.
                  </p>
                </div>
                <StatusPill tone="cobalt">Version {snap.version}</StatusPill>
              </div>

              <div className="fs-grid fs-grid-3">
                <label>
                  Saved comparison
                  <select
                    value={snap.version}
                    onChange={(e) => select(Number(e.target.value))}
                  >
                    {eligible.map((x) => (
                      <option value={x.version} key={x.version}>
                        Version {x.version} · {x.offer}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Trials
                  <select
                    value={repeat}
                    onChange={(e) => repeatSet(e.target.value)}
                  >
                    <option value="">Choose trials</option>
                    {[1, 2, 3].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Required feasibility
                  <select
                    value={constraint}
                    onChange={(e) => requirement(e.target.value)}
                  >
                    <option value="">Choose constraint</option>
                    <option value="none">Purchase interest only</option>
                    <option value="revenue">Match baseline revenue</option>
                    <option value="contribution">
                      Match baseline contribution
                    </option>
                  </select>
                </label>
              </div>

              <label>
                Shared customer-facing offer
                <textarea
                  maxLength={400}
                  value={text}
                  placeholder="Describe the terms, eligibility and period. Omit prices, private costs and personal data."
                  onChange={(e) => write(e.target.value)}
                />
              </label>

              {proposal && proposal.segments.length > 0 && (
                <Allocation
                  data={proposal}
                  apply={(next) => {
                    nonce.current = "";
                    if (
                      audience.evidence &&
                      !window.confirm(
                        "Replacing groups clears aggregate rows. Continue?",
                      )
                    )
                      return;
                    updateAudience({ ...audience, evidence: null });
                    edit(next);
                  }}
                />
              )}

              <div className="fs-stack" style={{ gap: 12 }}>
                {groups.map((g, i) => {
                  function change(field: string, value: string) {
                    edit(
                      groups.map((a, j) =>
                        i === j ? { ...a, [field]: value } : a,
                      ),
                    );
                  }
                  return (
                    <div
                      key={i}
                      className="fs-card-flat fs-stack"
                      style={{ gap: 12, borderColor: "var(--line)" }}
                    >
                      <div className="fs-between fs-wrap">
                        <StatusPill tone="cobalt">Group {i + 1}</StatusPill>
                        {groups.length > 1 && (
                          <button
                            type="button"
                            className="fs-btn fs-btn-ghost fs-btn-sm"
                            style={{ color: "var(--rose-ink)" }}
                            onClick={() => {
                              nonce.current = "";
                              const evidence = audience.evidence;
                              if (evidence) {
                                if (
                                  evidence.bands.some((b) => b.group === i) &&
                                  !window.confirm(
                                    "Remove this group and its aggregate rows?",
                                  )
                                )
                                  return;
                                updateAudience({
                                  ...audience,
                                  evidence: {
                                    ...evidence,
                                    bands: evidence.bands
                                      .filter((b) => b.group !== i)
                                      .map((b) =>
                                        b.group > i
                                          ? { ...b, group: b.group - 1 }
                                          : b,
                                      ),
                                  },
                                });
                              }
                              edit(groups.filter((_, j) => j !== i));
                            }}
                          >
                            <Trash2 size={14} /> Remove group
                          </button>
                        )}
                      </div>
                      <div className="fs-grid fs-grid-3">
                        <label>
                          Group name
                          <input
                            maxLength={60}
                            placeholder="e.g., Power users"
                            value={g.name}
                            onChange={(e) => change("name", e.target.value)}
                          />
                        </label>
                        <label>
                          Profiles · 1–100
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={g.size}
                            onChange={(e) => change("size", e.target.value)}
                          />
                        </label>
                        <label>
                          Assumed weight %
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={g.weight}
                            onChange={(e) => change("weight", e.target.value)}
                          />
                        </label>
                      </div>
                      <label>
                        Audience brief
                        <textarea
                          maxLength={400}
                          value={g.brief}
                          placeholder="Goals, experience, constraints, alternatives and price sensitivity"
                          onChange={(e) => change("brief", e.target.value)}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="fs-between fs-wrap" style={{ gap: 12 }}>
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  disabled={groups.length >= 12}
                  onClick={() => edit([...groups, blank()])}
                >
                  <Plus size={14} /> Add group
                </button>
                <div className="fs-row fs-wrap" style={{ gap: 10 }}>
                  <div className="fs-row" style={{ gap: 6 }}>
                    <MiniMeter
                      value={Math.min(100, total)}
                      max={100}
                      tone={total === 100 ? "positive" : total > 100 ? "rose" : "amber"}
                      width={72}
                      height={7}
                    />
                    <StatusPill
                      tone={
                        total === 100
                          ? "positive"
                          : total > 100
                            ? "rose"
                            : "amber"
                      }
                    >
                      {total}% of 100%
                    </StatusPill>
                  </div>
                  <StatusPill tone={steps > 1000 ? "rose" : "neutral"}>
                    {repeat ? steps : "—"} of 1,000 steps · 100 max
                  </StatusPill>
                </div>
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
                  onChange={(e) => {
                    auto(e.target.checked);
                    nonce.current = "";
                  }}
                />
                <span style={{ fontWeight: 600, fontSize: 13.5, color: "var(--ink)" }}>
                  Include reaction themes, diagnosis and playbook
                </span>
              </label>

              <AudienceForm
                project={p}
                groups={groups}
                value={audience}
                update={(v) => {
                  nonce.current = "";
                  updateAudience(v);
                }}
              />

              <div className="controls fs-between fs-wrap">
                <span className="hint" style={{ margin: 0 }}>
                  Review the run before approving any inference.
                </span>
                <button
                  className="primary"
                  disabled={!valid}
                  onClick={() => {
                    nonce.current ||= crypto.randomUUID().replaceAll("-", "");
                    void open(path, {
                      revision: p.revision,
                      version: snap.version,
                      automate,
                      ...audience,
                      nonce: nonce.current,
                      groups: groups.map((g) => ({
                        ...g,
                        size: Number(g.size),
                        weight: Number(g.weight),
                      })),
                      repeats: Number(repeat),
                      constraint,
                      public_offer: text,
                    });
                  }}
                >
                  Review experiment
                </button>
              </div>
            </div>
          </LiftCard>
        )}

        {!run && !snap && (advanced || !guided) && (
          <div className="fs-callout" data-tone="neutral">
            <span>
              For financial constraints or competitor price scenarios, save a
              priced comparison first.
            </span>
          </div>
        )}

        {run && d && current && (
          <div key={run.id} className="fs-stack" style={{ gap: 20 }}>
            {(advanced ||
              (!live && !["complete", "partial"].includes(run.state))) && (
            <>
            {/* Execution Progress & Controls Card */}
            <LiftCard
              accent={
                live
                  ? "cobalt"
                  : run.state === "complete"
                    ? "emerald"
                    : run.state === "failed"
                      ? "rose"
                      : "violet"
              }
              padding="md"
            >
              <div className="fs-stack" style={{ gap: 14 }}>
                <div className="fs-between fs-wrap" style={{ gap: 10 }}>
                  <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                    <Activity size={16} color="var(--accent)" />
                    <strong style={{ fontSize: 15, color: "var(--ink)" }}>
                      {live ? stageLabel : `Run #${run.id.slice(0, 8)}`}
                    </strong>
                    <StatusPill tone={runStateTone(run.state)} dot>
                      {run.state}
                    </StatusPill>
                  </div>
                  <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                    <StatusPill tone="neutral">{d.model.name}</StatusPill>
                    <StatusPill tone="cobalt">
                      {d.design.repeats} trial{d.design.repeats === 1 ? "" : "s"}
                    </StatusPill>
                  </div>
                </div>

                {live && (
                  <div role="status" className="fs-stack" style={{ gap: 6 }}>
                    <ShimmerBar height={6} label={stageLabel} />
                  </div>
                )}

                {/* Balanced 4-col KPI Strip */}
                <div className="fs-kpi-strip" aria-live="polite">
                  <div>
                    <span className="fs-kpi-label">Valid steps</span>
                    <strong className="fs-kpi-value" style={{ fontSize: 22 }}>
                      <NumberTicker value={completedSteps} /> / {d.steps}
                    </strong>
                    <span className="fs-kpi-sub">
                      {failedSteps} error{failedSteps === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div>
                    <span className="fs-kpi-label">Model calls</span>
                    <strong className="fs-kpi-value" style={{ fontSize: 22 }}>
                      <NumberTicker value={d.attempts} /> / {d.limit}
                    </strong>
                    <span className="fs-kpi-sub">Maximum approved limit</span>
                  </div>
                  <div>
                    <span className="fs-kpi-label">Inference time</span>
                    <strong className="fs-kpi-value" style={{ fontSize: 22 }}>
                      {d.inference_seconds !== undefined ? (
                        <NumberTicker
                          value={d.inference_seconds}
                          decimals={1}
                          suffix="s"
                        />
                      ) : (
                        "—"
                      )}
                    </strong>
                    <span className="fs-kpi-sub">Recorded model runtime</span>
                  </div>
                  <div>
                    <span className="fs-kpi-label">Reported cost</span>
                    <strong className="fs-kpi-value" style={{ fontSize: 22 }}>
                      {d.cost_count !== undefined && d.cost_usd !== undefined ? (
                        <NumberTicker
                          value={d.cost_usd}
                          prefix="$"
                          decimals={4}
                        />
                      ) : (
                        "—"
                      )}
                    </strong>
                    <span className="fs-kpi-sub">
                      {d.cost_count !== undefined
                        ? `${d.cost_count} of ${d.attempts} attempts`
                        : "Unreported charges"}
                    </span>
                  </div>
                </div>

                <MiniMeter
                  value={completedSteps}
                  max={Math.max(1, d.steps)}
                  tone={
                    live
                      ? "cobalt"
                      : failedSteps > 0 && run.state !== "complete"
                        ? "amber"
                        : "positive"
                  }
                  height={8}
                  ariaLabel="Simulation progress"
                />

                {d.cost_count !== undefined && (
                  <p className="hint" style={{ margin: 0 }}>
                    Provider-reported simulation cost · USD{" "}
                    {d.cost_usd?.toFixed(6)} across {d.cost_count} of{" "}
                    {d.attempts} attempts. Excludes other services and
                    unreported charges.
                  </p>
                )}

                <details
                  open={run.state === "ready"}
                  className="fs-card-flat"
                  style={{ padding: "11px 14px" }}
                >
                  <summary
                    style={{
                      cursor: "pointer",
                      fontWeight: 600,
                      fontSize: 13.5,
                    }}
                  >
                    Experiment design · {run.analysis.profiles} customers in{" "}
                    {d.design.groups.length} groups
                  </summary>
                  <div className="fs-stack" style={{ gap: 10, marginTop: 12 }}>
                    <p style={{ margin: 0, fontSize: 13.5 }}>
                      {d.design.public_offer}
                    </p>
                    <AudienceSummary design={d.design} />
                    <div className="fs-grid fs-grid-auto" style={{ gap: 8 }}>
                      {current.rows.map((row, i) => (
                        <div
                          key={i}
                          style={{
                            padding: "10px 12px",
                            borderRadius: 10,
                            background: "var(--surface)",
                            border: "1px solid var(--line)",
                            fontSize: 12.5,
                          }}
                        >
                          <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                            <strong style={{ color: "var(--ink)" }}>
                              {row.name}
                            </strong>
                            <StatusPill tone="cobalt">
                              {current.inputs.currency}{" "}
                              {offers(current)[i].price}
                            </StatusPill>
                          </div>
                          <p className="hint" style={{ margin: "4px 0 0" }}>
                            {offers(current)[i].terms} ·{" "}
                            {row.changes.join(", ") || "Reference"} ·{" "}
                            {run.analysis.feasibility[i]}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                      <StatusPill tone="violet">
                        Outcome: Weighted {d.design.behavior ?? "purchase"}{" "}
                        intent
                      </StatusPill>
                      <StatusPill tone="neutral">
                        Constraint: {d.design.constraint}
                      </StatusPill>
                    </div>
                    <div className="fs-grid fs-grid-auto" style={{ gap: 8 }}>
                      {d.design.groups.map((g, i) => (
                        <div
                          key={i}
                          style={{
                            padding: "10px 12px",
                            borderRadius: 10,
                            background: "var(--surface)",
                            border: "1px solid var(--line)",
                            fontSize: 12.5,
                          }}
                        >
                          <div className="fs-between" style={{ gap: 6 }}>
                            <strong style={{ color: "var(--ink)" }}>
                              {g.name}
                            </strong>
                            <StatusPill tone="positive">
                              {g.weight}% · {g.size} profiles
                            </StatusPill>
                          </div>
                          <p className="hint" style={{ margin: "4px 0 0" }}>
                            {g.brief}
                          </p>
                        </div>
                      ))}
                    </div>

                    <details style={{ fontSize: 12.5 }}>
                      <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                        Frozen inputs and model
                      </summary>
                      <div className="fs-stack" style={{ gap: 6, marginTop: 8 }}>
                        <p style={{ margin: 0 }}>
                          Confirmed offer · {current.offer} ·{" "}
                          {date(current.confirmed)}
                        </p>
                        <p style={{ margin: 0 }}>
                          Objective · {current.objective}
                        </p>
                        <p className="hint" style={{ margin: 0 }}>
                          {d.model.digest} · {d.model.prompt} · Random seed{" "}
                          {d.seed}
                        </p>
                        {d.audience_sources?.map((s) => (
                          <details key={s.id}>
                            <summary style={{ cursor: "pointer" }}>
                              Available research · {s.query} ·{" "}
                              {date(s.captured)}
                            </summary>
                            {s.sources.map((x) => (
                              <p key={x.id} style={{ margin: "4px 0" }}>
                                <a href={x.url} rel="noreferrer" target="_blank">
                                  [{x.id}] {x.url}
                                </a>
                              </p>
                            ))}
                          </details>
                        ))}
                        {Object.entries(d.facts).map(([k, v]) => (
                          <p key={k} style={{ margin: 0 }}>
                            <strong>{k}</strong> · {v.value} ·{" "}
                            {v.source
                              ? "Source " + v.source + " / " + v.part
                              : "User input"}
                          </p>
                        ))}
                      </div>
                    </details>
                  </div>
                </details>

                {run.state === "ready" && (
                  <div className="fs-callout" data-tone="cobalt">
                    <span>
                      <strong>Ready for approval:</strong> Check that the
                      description matches the confirmed offer and has no
                      conflicting terms.{" "}
                      {"External provider " + (d.model.remote || "configured") + " receives "}
                      the audience brief, public company excerpts, currency and
                      optional aggregate income, then one profile and assigned
                      terms and price per decision. Maximum {d.limit}{" "}
                      simulation calls.
                      {d.model.remote && !!d.profile_batches
                        ? ` Initial profile generation uses ${d.profile_batches} requests.${d.diversity_model ? " Behavior descriptions go to the embedding provider for similarity screening." : ""}`
                        : ""}
                      {d.design.automate
                        ? " Additional provider calls for embeddings, diagnosis and the playbook will use simulated feedback, financial inputs and public research."
                        : ""}
                    </span>
                  </div>
                )}

                {d.diversity && (
                  <details
                    className="fs-card-flat"
                    style={{ padding: "10px 14px" }}
                  >
                    <summary
                      style={{
                        cursor: "pointer",
                        fontWeight: 600,
                        fontSize: 13,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>
                        {d.previous ? "Inherited audience" : "Profile diversity"}
                      </span>
                      <StatusPill tone="positive">
                        {d.diversity.evaluated - d.diversity.excluded} of{" "}
                        {d.diversity.evaluated} retained
                      </StatusPill>
                    </summary>
                    <p className="hint" style={{ margin: "8px 0 4px" }}>
                      {d.diversity.flagged} initially flagged ·{" "}
                      {d.diversity.replaced} replaced · {d.diversity.excluded}{" "}
                      excluded
                    </p>
                    <p className="hint" style={{ margin: 0 }}>
                      {d.diversity.semantic
                        ? "Compared meaning with " +
                          d.diversity.model +
                          " and checked wording."
                        : "Wording checks only. Semantic screening was unavailable."}{" "}
                      Names do not count toward diversity.
                    </p>
                  </details>
                )}

                {d.notice && (
                  <div className="fs-callout" data-tone="neutral">
                    <span>{d.notice}</span>
                  </div>
                )}

                {d.recovery && (
                  <div className="fs-callout" data-tone="amber">
                    <div className="fs-between fs-wrap" style={{ width: "100%", gap: 10 }}>
                      <span>
                        Recovery study · {d.recovery.missing} missing steps at
                        start. Valid responses are preserved.
                      </span>
                      <button
                        type="button"
                        className="secondary fs-btn-sm"
                        onClick={() =>
                          open(path + "/" + d.recovery!.parent)
                        }
                      >
                        View original study
                      </button>
                    </div>
                  </div>
                )}

                <Execution run={run} />

                <div className="fs-between fs-wrap" style={{ gap: 10 }}>
                  <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="secondary fs-btn-sm"
                      onClick={fresh}
                    >
                      <Plus size={14} /> New experiment
                    </button>
                    {["partial", "failed"].includes(run.state) && (
                      <button
                        type="button"
                        className="primary fs-btn-sm"
                        disabled={busy || p.revision !== d.design.revision}
                        onClick={() =>
                          open(path + "/" + run.id + "/recover", {})
                        }
                      >
                        Review recovery for missing responses
                      </button>
                    )}
                  </div>
                  <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                    {run.state === "ready" && (
                      <button
                        className="primary"
                        disabled={p.revision !== d.design.revision}
                        onClick={() => control("approve")}
                      >
                        <Play size={14} /> Approve and run
                      </button>
                    )}
                    {live && (
                      <button
                        className="secondary fs-btn-sm"
                        onClick={() => control("cancel")}
                      >
                        <Square size={13} /> Cancel after current batch
                      </button>
                    )}
                    {["paused", "cancelled"].includes(run.state) && (
                      <button
                        className="primary fs-btn-sm"
                        onClick={() => control("resume")}
                      >
                        Resume
                      </button>
                    )}
                    {!live && run.state !== "ready" && (
                      <button
                        type="button"
                        className="secondary fs-btn-sm"
                        onClick={() => open(path + "/" + run.id)}
                      >
                        <RotateCcw size={14} /> Replay saved results
                      </button>
                    )}
                  </div>
                </div>

                {run.state === "ready" && p.revision !== d.design.revision && (
                  <div className="fs-callout" data-tone="amber">
                    <span>Project changed. Create a new preview.</span>
                  </div>
                )}
              </div>
            </LiftCard>
            </>
            )}

            {run.state === "ready" && guided && !advanced && (
              <button
                className="primary"
                disabled={p.revision !== d.design.revision}
                onClick={() => control("approve")}
              >
                <Play size={14} /> Approve and run
              </button>
            )}

            {/* Previous Revision Card */}
            {d.previous && (
              <LiftCard accent="violet" padding="md">
                <div className="fs-card-head fs-wrap" style={{ marginBottom: 10 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15.5 }}>
                      Revision {d.previous.iteration} · {d.previous.offer}
                    </h3>
                    {d.previous.price && (
                      <p className="hint" style={{ margin: "2px 0 0" }}>
                        Price: {current.inputs.currency} {d.previous.price} →{" "}
                        {current.inputs.variants?.[d.previous.arm - 1]?.price ??
                          "—"}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="secondary fs-btn-sm"
                    onClick={() => open(path + "/" + d.previous!.id)}
                  >
                    View preceding run
                  </button>
                </div>
                <div className="fs-stack" style={{ gap: 10, fontSize: 13 }}>
                  <div className="fs-grid fs-grid-2" style={{ gap: 10 }}>
                    <div className="fs-card-flat">
                      <span className="fs-kpi-label">Earlier terms</span>
                      <p style={{ margin: "3px 0 0" }}>{d.previous.terms}</p>
                    </div>
                    <div
                      className="fs-card-flat"
                      style={{ borderColor: "var(--violet-line)" }}
                    >
                      <span className="fs-kpi-label">Revised terms</span>
                      <p style={{ margin: "3px 0 0" }}>
                        {current.inputs.variants?.[d.previous.arm - 1]?.terms ??
                          "—"}
                      </p>
                    </div>
                  </div>
                  <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                    {run.analysis.rounds.map((trial, i) => {
                      const prev = d.previous!;
                      const next = trial.shares?.[prev.arm];
                      return (
                        <div
                          key={i}
                          className="fs-card-flat fs-row"
                          style={{ padding: "8px 12px", gap: 8 }}
                        >
                          <strong style={{ color: "var(--ink)" }}>
                            Trial {i + 1}
                          </strong>
                          <span className="fs-tabular">
                            {prev.shares[i]}% →{" "}
                            {next == null ? "Pending" : `${next}%`}
                          </span>
                          {next != null && (
                            <DeltaBadge
                              value={Number((next - prev.shares[i]).toFixed(2))}
                              unit=" pp"
                              decimals={2}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <details className="fs-card-flat" style={{ padding: "10px 12px" }}>
                    <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                      Whose choice changed?
                    </summary>
                    <div className="fs-stack" style={{ gap: 8, marginTop: 8 }}>
                      {Object.entries(d.previous.choices)
                        .filter(([key, choice]) => {
                          const response =
                            d.records[key + "." + d.previous!.arm];
                          return response && response.choice !== choice;
                        })
                        .map(([key, choice]) => {
                          const [group, person, trial] = key
                              .split(".")
                              .map(Number),
                            response = d.records[key + "." + d.previous!.arm];
                          return (
                            <div
                              key={key}
                              style={{
                                padding: "8px 10px",
                                borderRadius: 8,
                                background: "var(--surface)",
                                border: "1px solid var(--line)",
                              }}
                            >
                              <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                                <strong style={{ color: "var(--ink)" }}>
                                  {d.design.groups[group].name} · Profile{" "}
                                  {person + 1} · Trial {trial + 1}
                                </strong>
                                <span className="fs-row" style={{ gap: 4 }}>
                                  <StatusPill tone={choiceTone(choice)}>
                                    {choice}
                                  </StatusPill>
                                  <span>→</span>
                                  <StatusPill tone={choiceTone(response.choice)}>
                                    {response.choice}
                                  </StatusPill>
                                </span>
                              </div>
                              <p
                                className="hint"
                                style={{ margin: "4px 0 0", fontSize: 12.5 }}
                              >
                                {response.reason}
                              </p>
                            </div>
                          );
                        })}
                      {run.state === "complete" &&
                        Object.entries(d.previous.choices).every(
                          ([key, choice]) =>
                            d.records[key + "." + d.previous!.arm]?.choice ===
                            choice,
                        ) && (
                          <p className="hint" style={{ margin: 0 }}>
                            No choices changed.
                          </p>
                        )}
                    </div>
                  </details>
                </div>
              </LiftCard>
            )}

            {/* Open Canvas for Dashboard, Observatory, Results, Responses, Stress, Lab, Reality */}
            {run.state !== "ready" && (
              <div className="fs-stack" style={{ gap: 24 }}>
                {["complete", "partial"].includes(run.state) && (
                  <Dashboard key={run.id} run={run} path={path}>
                    <Observatory
                      iterate={(candidate) => {
                        const query = candidate
                          ? "?" +
                            new URLSearchParams({
                              price_arm: String(candidate.arm),
                              price: candidate.price,
                            })
                          : "";
                        void open(
                          path + "/" + run.id + "/iterate" + query,
                          {},
                        );
                        document.getElementById("market")?.scrollIntoView();
                      }}
                      busy={busy}
                      key={run.id}
                      run={run}
                      path={path}
                      history={history}
                      compact={!advanced}
                    />
                  </Dashboard>
                )}

                {advanced && (
                  <details className="fs-card-flat" style={{ padding: "12px 14px" }}>
                    <summary style={{ cursor: "pointer", fontWeight: 650, fontSize: 14 }}>
                      Matched trial tables and recorded responses
                    </summary>
                    <div className="fs-stack" style={{ gap: 16, marginTop: 14 }}>
                      <Results a={run.analysis} s={current} />
                      <Responses run={run} />
                    </div>
                  </details>
                )}

                {run && advanced && (
                  <details
                    id="validation"
                    className="fs-card-flat"
                    style={{ padding: "12px 14px" }}
                  >
                    <summary style={{ cursor: "pointer", fontWeight: 650, fontSize: 14 }}>
                      Validation, stress tests and market lab
                    </summary>
                    <div className="fs-stack" style={{ gap: 18, marginTop: 14 }}>
                      {run.state !== "complete" && (
                        <div className="fs-callout" data-tone="neutral">
                          <span>
                            Finish the market run to open validation, stress tests
                            and the market lab.
                          </span>
                        </div>
                      )}
                      {run.state === "complete" && current.version > 0 && (
                        <>
                          <Stress run={run} path={path} />
                          <Lab
                            key={"lab" + run.id}
                            path={path + "/" + run.id + "/lab"}
                            snapshot={current}
                            trials={d.design.repeats}
                            profiles={run.analysis.profiles}
                            useGroup={(name, brief) => {
                              if (
                                !eligible.some(
                                  (s) => s.version === current.version,
                                )
                              ) {
                                fail(
                                  "Save a comparison for the current confirmed baseline before reusing this audience.",
                                );
                                return;
                              }
                              if (
                                !window.confirm(
                                  "Start a new experiment draft with this proposed audience? This replaces any unsaved audience inputs.",
                                )
                              )
                                return;
                              updateAudience(initialAudience(p));
                              select(current.version);
                              write(d.design.public_offer);
                              edit([
                                { ...blank(), name: name.slice(0, 60), brief },
                              ]);
                              repeatSet("");
                              requirement("");
                              fresh();
                            }}
                          />
                        </>
                      )}
                      {run.state === "complete" && (
                        <Reality
                          key={run.id}
                          path={path + "/" + run.id + "/checks"}
                          arms={current.rows.length}
                        />
                      )}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        )}
      </fieldset>
    </section>
  );
}
