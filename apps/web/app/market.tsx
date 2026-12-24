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
import { UsersRound, Plus, Play, RotateCcw } from "lucide-react";
import { request, date, type Project } from "./model";
import type { Snapshot } from "./compare";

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
  const row = (name: string, x: Timing) => (
    <tr key={name}>
      <th>{name}</th>
      <td>{x.seconds.toFixed(1)}s</td>
      <td>{x.calls}</td>
      <td>{x.cost_count ? "$" + x.cost_usd.toFixed(6) : "—"}</td>
      <td>
        {x.cost_count} / {x.calls}
      </td>
    </tr>
  );
  return (
    <details className="researchBox">
      <summary>
        Execution details · {sums.seconds.toFixed(1)}s recorded · {sums.calls}{" "}
        remote requests
      </summary>
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Stage</th>
              <th>Time</th>
              <th>Remote calls</th>
              <th>Reported USD</th>
              <th>Cost coverage</th>
            </tr>
          </thead>
          <tbody>
            {phases.map(([key, v]) => row(key, v))}
            {row("Run subtotal", sums)}
            {prior.map((s, i) =>
              row("Source " + (i + 1) + " · " + s.query, s.execution!),
            )}
          </tbody>
        </table>
      </div>
      <p>
        Run subtotal excludes previously captured research, queue time, manual
        analysis and unreported costs. Source rows are separate. Missing charges
        stay unknown.
      </p>
    </details>
  );
}
const running = (s?: string) => s === "queued" || s === "running";
const offers = (s: Snapshot) => [s.inputs.baseline, ...s.inputs.variants];

function Results({ a, s }: { a: Analysis; s: Snapshot }) {
  return (
    <>
      <div className="marketVerdict">
        {a.winner !== null && <strong>{s.rows[a.winner].name} · </strong>}
        {a.verdict}
      </div>
      {a.rounds.map((trial, r) => (
        <section key={r}>
          <h3>
            Trial {r + 1} · {trial.matched} of {a.profiles} profiles matched
          </h3>
          <div className="resultTable" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Offer</th>
                  <th>Missing</th>
                  <th>Positive choices</th>
                  <th>Weighted share</th>
                  <th>Capped units</th>
                  <th>Constraint</th>
                </tr>
              </thead>
              <tbody>
                {s.rows.map((row, i) => (
                  <tr key={i}>
                    <th>{row.name}</th>
                    <td>{a.profiles - trial.valid[i]}</td>
                    <td>
                      {trial.buys[i]} / {trial.matched}
                    </td>
                    <td>
                      {trial.shares ? (
                        <>
                          {trial.shares[i]}%
                          <meter max={100} value={trial.shares[i]} />
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {trial.matched ? (trial.sales[i] ?? "Unknown") : "—"}
                    </td>
                    <td>{a.feasibility[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {trial.segments.map((group, g) => (
            <p className="hint" key={g}>
              <b>{group.name}</b> ·{" "}
              {s.rows
                .map(
                  (row, i) =>
                    row.name + " " + group.buys[i] + "/" + group.matched,
                )
                .join(" · ")}
            </p>
          ))}
        </section>
      ))}
      <p className="hint">
        Each trial uses profiles with a valid choice for every offer. Weighted
        share sums each group’s positive rate times its assumed weight. Capped
        units count matched positive choices up to capacity. These hypothetical
        choices do not estimate population demand.
      </p>
    </>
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
    <details className="explain">
      <summary>Test a different audience mix or unit cost</summary>
      <p className="hint">
        Recalculate saved responses without calling the model. Costs affect
        eligibility only with the contribution constraint. Weights must total
        100%.
      </p>
      <fieldset disabled={busy}>
        <div className="marketFields">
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
          <div className="marketFields">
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
        <button className="secondary" onClick={check}>
          Recalculate
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <h3>
            {result.winner !== run.analysis.winner
              ? "Recommendation changed"
              : "Recommendation unchanged"}
          </h3>
          <Results a={result} s={s} />
        </>
      )}
    </details>
  );
}

function Responses({ run }: { run: Run }) {
  const { records, design, snapshot: s, errors } = run.data;
  const [segment, filter] = useState("");
  const [changed, only] = useState(false);
  return (
    <details className="explain">
      <summary>Inspect customers and their choices</summary>
      <div className="between">
        <select
          aria-label="Filter customers"
          value={segment}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All groups</option>
          {design.groups.map((g, i) => (
            <option key={i} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        <button aria-pressed={changed} onClick={() => only(!changed)}>
          {changed ? "Show all choices" : "Only changed choices"}
        </button>
      </div>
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
                    new Set(t.map((x) => x?.choice).filter(Boolean)).size > 1,
                )
              )
                return null;
              return (
                <details key={id} className="marketProfile">
                  <summary>
                    {g.name} · Profile {j + 1} ·{" "}
                    {p?.goal || errors[id] || "Unavailable"}
                  </summary>
                  {p && (
                    <p>
                      {p.relationship}{" "}
                      {p.current_provider &&
                        " · Current provider " + p.current_provider}{" "}
                      · {p.constraint} · Alternative {p.alternative} · Maximum{" "}
                      {p.maximum == null
                        ? "unspecified"
                        : s.inputs.currency + " " + p.maximum}
                    </p>
                  )}
                  {trials.map((t, r) => (
                    <div key={r}>
                      {t.map((x, a) => (
                        <article key={a}>
                          <b>
                            Trial {r + 1} · {s.rows[a].name} ·{" "}
                            {x?.choice || "Missing"}
                          </b>
                          {x ? (
                            <>
                              <p>{x.reason}</p>
                              <p>Understood · {x.understood}</p>
                              <p>Unclear · {x.unclear}</p>
                              <small>
                                Referenced {x.evidence} · {x.passage}
                              </small>
                            </>
                          ) : (
                            <p>
                              {errors[id + "." + r + "." + a] ||
                                "No response recorded"}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  ))}
                </details>
              );
            }),
      )}
    </details>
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

  return (
    <section
      id="market"
      className={guided && !advanced ? "market marketReport" : "card panel market"}
    >
      {(advanced || !guided) && (
      <div className="between">
        <div>
          <small>SIMULATION · HYPOTHETICAL AUDIENCE</small>
          <h2>Virtual market</h2>
        </div>
        <select
          disabled={busy}
          aria-label="Run history"
          value={run?.id || ""}
          onChange={(e) =>
            e.target.value ? open(path + "/" + e.target.value) : fresh()
          }
        >
          <option value="">New experiment</option>
          {history.map((h) => (
            <option key={h.id} value={h.id}>
              {date(h.created)} · {h.behavior ?? "purchase"} ·{" "}
              {h.competitor?.slice(0, 40) || "Focal"} · {h.state} ·{" "}
              {h.id.slice(0, 5)}
            </option>
          ))}
        </select>
      </div>
      )}
      {error && (
        <p role="alert" className="caution">
          {error}
        </p>
      )}
      {live && run && (
        <>
          <Theater
            stage={d?.stage}
            completed={
              d?.progress?.completed ?? Object.keys(d?.records ?? {}).length
            }
            total={d?.steps ?? 1}
            profiles={run.analysis.profiles}
            company={d?.audience_sources?.at(-1)?.query}
          />
          {guided && !advanced && (
            <button className="secondary" onClick={() => control("cancel")}>
              Cancel after current batch
            </button>
          )}
        </>
      )}
      <fieldset disabled={busy}>
        {!run && (advanced || !guided) && (
          <Concept
            project={p}
            submit={(body) => void open(path, body)}
            expanded={!snap}
          />
        )}
        {!run && guided && !advanced && (
          <p className="hint">Preparing the matched simulation…</p>
        )}
        {!run && snap && (advanced || !guided) && (
          <div
            onChange={() => {
              nonce.current = "";
            }}
          >
            <p>
              Compare purchase choices for the same profiles across saved
              offers. Only the shared description, assigned terms and price
              reach each viewer.
            </p>
            <div className="marketFields">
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
            {groups.map((g, i) => {
              function change(field: string, value: string) {
                edit(
                  groups.map((a, j) =>
                    i === j ? { ...a, [field]: value } : a,
                  ),
                );
              }
              return (
                <div key={i} className="marketGroup">
                  <div className="marketFields">
                    <label>
                      Group name
                      <input
                        maxLength={60}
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
                  {groups.length > 1 && (
                    <button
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
                      Remove group
                    </button>
                  )}
                </div>
              );
            })}
            <div className="between">
              <button
                disabled={groups.length >= 12}
                onClick={() => edit([...groups, blank()])}
              >
                <Plus /> Add group
              </button>
              <span>
                {total}% of 100% · {repeat ? steps : "—"} of 1,000 steps · 100
                profiles maximum
              </span>
            </div>
            <div className="sourceChecks">
              <label>
                <input
                  type="checkbox"
                  checked={automate}
                  onChange={(e) => {
                    auto(e.target.checked);
                    nonce.current = "";
                  }}
                />{" "}
                Include reaction themes, diagnosis and playbook
              </label>
            </div>
            <AudienceForm
              project={p}
              groups={groups}
              value={audience}
              update={(v) => {
                nonce.current = "";
                updateAudience(v);
              }}
            />
            <div className="controls between">
              <span className="hint">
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
        )}
        {!run && !snap && (advanced || !guided) && (
          <p>
            For financial constraints or competitor price scenarios, save a
            priced comparison.
          </p>
        )}
        {run && d && current && (
          <div key={run.id}>
            {(advanced ||
              (!live && !["complete", "partial"].includes(run.state))) && (
            <>
            <div className="marketGroup">
              <div className="between">
                <b>
                  {current.version
                    ? "Version " + current.version
                    : "Concept comparison"}{" "}
                  · {run.state}
                </b>
                <span>
                  {d.model.name} · {d.design.repeats} trial(s)
                </span>
              </div>
              <details open={run.state === "ready"}>
                <summary>
                  Experiment design · {run.analysis.profiles} customers in{" "}
                  {d.design.groups.length} groups
                </summary>
                <p>{d.design.public_offer}</p>
                <AudienceSummary design={d.design} />
                {current.rows.map((row, i) => (
                  <p key={i}>
                    <b>{row.name}</b> · {current.inputs.currency}{" "}
                    {offers(current)[i].price} · {offers(current)[i].terms}{" "}
                    {row.changes.join(", ") || "Reference"} ·{" "}
                    {run.analysis.feasibility[i]}
                  </p>
                ))}
                <p>
                  Primary outcome · Weighted {d.design.behavior ?? "purchase"}{" "}
                  intent · Constraint {d.design.constraint}
                </p>
                {d.design.groups.map((g, i) => (
                  <p key={i}>
                    {g.name} · {g.size} profiles · {g.weight}% assumed ·{" "}
                    {g.brief}
                  </p>
                ))}
                <details>
                  <summary>Frozen inputs and model</summary>
                  <p>
                    Confirmed offer · {current.offer} ·{" "}
                    {date(current.confirmed)}
                  </p>
                  <p>Objective · {current.objective}</p>
                  <p>
                    {d.model.digest} · {d.model.prompt} · Random seed {d.seed}
                  </p>
                  {d.audience_sources?.map((s) => (
                    <details key={s.id}>
                      <summary>
                        Available research · {s.query} · {date(s.captured)}
                      </summary>
                      {s.sources.map((x) => (
                        <p key={x.id}>
                          <a href={x.url} rel="noreferrer" target="_blank">
                            [{x.id}] {x.url}
                          </a>
                        </p>
                      ))}
                    </details>
                  ))}
                  {Object.entries(d.facts).map(([k, v]) => (
                    <p key={k}>
                      {k} · {v.value} ·{" "}
                      {v.source
                        ? "Source " + v.source + " / " + v.part
                        : "User input"}
                    </p>
                  ))}
                </details>
              </details>
            </div>
            {run.state === "ready" && (
              <>
                <p>
                  Check that the description matches the confirmed offer and has
                  no conflicting terms. Only price and public terms vary for
                  customers.
                </p>
                <p className="hint">
                  {"External provider " + (d.model.remote || "configured") + " receives"}{" "}
                  the audience brief, public company excerpts, currency and
                  optional aggregate income, then one profile and assigned terms
                  and price per decision.{" "}
                  {d.model.remote
                    ? "Invalid profiles can be regenerated individually within the approved limit."
                    : "Up to one retry per step."}{" "}
                  Maximum {d.limit} simulation calls.
                  {d.model.remote && !!d.profile_batches && (
                    <>
                      {" "}
                      Initial profile generation uses {d.profile_batches}{" "}
                      requests.{" "}
                      {d.diversity_model &&
                        "Behavior descriptions go to the embedding provider for similarity screening. "}
                      Duplicate replacements stay within the limit.
                    </>
                  )}
                  {d.design.automate &&
                    " Additional provider calls for embeddings, diagnosis and the playbook will use simulated feedback, financial inputs and public research."}
                </p>
              </>
            )}
            {d.previous && (
              <article className="researchBox">
                <h3>
                  Revision {d.previous.iteration} · {d.previous.offer}
                </h3>
                {d.previous.price && (
                  <p>
                    Price · {current.inputs.currency} {d.previous.price} →{" "}
                    {current.inputs.variants[d.previous.arm - 1].price}
                  </p>
                )}
                <p>Earlier terms · {d.previous.terms}</p>
                <p>
                  Revised terms ·{" "}
                  {current.inputs.variants[d.previous.arm - 1].terms}
                </p>
                {run.analysis.rounds.map((trial, i) => {
                  const prev = d.previous!;
                  const next = trial.shares?.[prev.arm];
                  return (
                    <p key={i}>
                      Trial {i + 1} · {prev.shares[i]}% →{" "}
                      {next == null
                        ? "Pending"
                        : next +
                          "% (" +
                          (next - prev.shares[i]).toFixed(2) +
                          " pp)"}
                    </p>
                  );
                })}
                <details>
                  <summary>Whose choice changed?</summary>
                  {Object.entries(d.previous.choices)
                    .filter(([key, choice]) => {
                      const response = d.records[key + "." + d.previous!.arm];
                      return response && response.choice !== choice;
                    })
                    .map(([key, choice]) => {
                      const [group, person, trial] = key.split(".").map(Number),
                        response = d.records[key + "." + d.previous!.arm];
                      return (
                        <p key={key}>
                          <b>
                            {d.design.groups[group].name} · Profile {person + 1}{" "}
                            · Trial {trial + 1}
                          </b>{" "}
                          · {choice} → {response.choice}
                          <br />
                          {response.reason}
                        </p>
                      );
                    })}
                  {run.state === "complete" &&
                    Object.entries(d.previous.choices).every(
                      ([key, choice]) =>
                        d.records[key + "." + d.previous!.arm]?.choice ===
                        choice,
                    ) && <p>No choices changed.</p>}
                </details>
                <button onClick={() => open(path + "/" + d.previous!.id)}>
                  View preceding run
                </button>
              </article>
            )}
            {live && (
              <strong role="status">
                {d.stage === "diversity"
                  ? "Checking profile diversity"
                  : d.stage === "themes"
                    ? "Clustering reactions"
                    : d.stage === "diagnostic"
                      ? "Interpreting risks and opportunities"
                      : d.stage === "playbook"
                        ? "Preparing decision playbook"
                        : (d.progress?.completed ??
                              Object.keys(d.records).length) <
                            run.analysis.profiles
                          ? "Building customer profiles"
                          : "Evaluating offers in matched trials"}
              </strong>
            )}
            <progress
              value={d.progress?.completed ?? Object.keys(d.records).length}
              max={d.steps}
            />
            <p aria-live="polite">
              {d.progress?.completed ?? Object.keys(d.records).length} /{" "}
              {d.steps} valid steps ·{" "}
              {d.inference_seconds !== undefined && (
                <span>{d.inference_seconds.toFixed(1)}s inference · </span>
              )}
              {d.attempts} / {d.limit} maximum model calls ·{" "}
              {d.progress?.failed ?? Object.keys(d.errors).length} errors
            </p>
            {d.cost_count !== undefined && (
              <p>
                Provider-reported simulation cost · USD {d.cost_usd?.toFixed(6)}{" "}
                across {d.cost_count} of {d.attempts} attempts. Excludes other
                services and unreported charges.
              </p>
            )}
            {d.diversity && (
              <details className="researchBox">
                <summary>
                  {d.previous ? "Inherited audience" : "Profile diversity"} ·{" "}
                  {d.diversity.evaluated - d.diversity.excluded} of{" "}
                  {d.diversity.evaluated} retained
                </summary>
                <p>
                  {d.diversity.flagged} initially flagged ·{" "}
                  {d.diversity.replaced} replaced · {d.diversity.excluded}{" "}
                  excluded
                </p>
                <p>
                  {d.diversity.semantic
                    ? "Compared meaning with " +
                      d.diversity.model +
                      " and checked wording."
                    : "Wording checks only. Semantic screening was unavailable."}{" "}
                  Similar goals, constraints, alternatives, routines and pain
                  points may indicate duplicate profiles. Names do not count
                  toward diversity.
                </p>
              </details>
            )}
            {d.notice && <p>{d.notice}</p>}
            {d.recovery && (
              <p>
                Recovery study · {d.recovery.missing} missing steps at start.
                Valid responses are preserved. Costs below cover this attempt
                only.{" "}
                <button onClick={() => open(path + "/" + d.recovery!.parent)}>
                  View original study
                </button>
              </p>
            )}
            <Execution run={run} />
            {["partial", "failed"].includes(run.state) && (
              <button
                className="primary"
                disabled={busy || p.revision !== d.design.revision}
                onClick={() => open(path + "/" + run.id + "/recover", {})}
              >
                Review recovery for missing responses
              </button>
            )}
            <div className="between">
              <button onClick={fresh}>New experiment</button>
              {run.state === "ready" && (
                <button
                  className="primary"
                  disabled={p.revision !== d.design.revision}
                  onClick={() => control("approve")}
                >
                  <Play /> Approve and run
                </button>
              )}
              {live && (
                <button className="secondary" onClick={() => control("cancel")}>
                  Cancel after current batch
                </button>
              )}
              {["paused", "cancelled"].includes(run.state) && (
                <button className="primary" onClick={() => control("resume")}>
                  Resume
                </button>
              )}
              {!live && run.state !== "ready" && (
                <button onClick={() => open(path + "/" + run.id)}>
                  <RotateCcw /> Replay saved results
                </button>
              )}
            </div>
            </>
            )}
            {run.state === "ready" && p.revision !== d.design.revision && (
              <p>Project changed. Create a new preview.</p>
            )}
            {run.state === "ready" && guided && !advanced && (
              <button
                className="primary"
                disabled={p.revision !== d.design.revision}
                onClick={() => control("approve")}
              >
                <Play /> Approve and run
              </button>
            )}
            {run.state !== "ready" && (
              <>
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
                        void open(path + "/" + run.id + "/iterate" + query, {});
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
                <details className="researchBox">
                  <summary>Matched trial tables and recorded responses</summary>
                <Results a={run.analysis} s={current} />
                <Responses run={run} />
                </details>
                )}
                {run && advanced && (
                  <details id="validation" className="researchBox">
                    <summary>Validation, stress tests and market lab</summary>
                    {run.state !== "complete" && (
                      <p className="hint">
                        Finish the market run to open validation, stress tests
                        and the market lab.
                      </p>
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
                  </details>
                )}
              </>
            )}
          </div>
        )}
      </fieldset>
    </section>
  );
}
