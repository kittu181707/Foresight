import Focus from "./lab-focus";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, Play, Radar } from "lucide-react";
import { date, request } from "./model";
import type { Snapshot } from "./compare";

type Settings = {
  citation?: { study: string; source: number; mention: string } | null;
  query: string;
  urls: string[];
  country: string;
  indicator: string;
  news: boolean;
  store: boolean;
  brave: boolean;
  trial: number;
  rounds: number;
  peers: number;
  rival: {
    name: string;
    price: string;
    reaction: string;
    reduction: number;
  } | null;
  grid: {
    low: string;
    high: string;
    step: string;
    fixed: string;
    target: string;
    volumes: number[];
  } | null;
};
type Source = {
  id: number;
  kind: string;
  url: string;
  excerpt: string;
  captured: string;
  published: string | null;
  prices: string[];
};
type Report = {
  focus?: string[];
  finding: string;
  limitation: string;
  references: number[];
  segment?: string;
  brief?: string;
};
type EventData = {
  choice: string;
  reason: string;
  evidence: string;
  initial?: string;
  carried?: boolean;
  visible?: Record<string, string>;
};
type Summary = { id: string; state: string; created: string };
type Point = {
  path: string;
  round: number;
  leader: number | null;
  arms: {
    share: number | null;
    counts: Record<string, number>;
    missing: number;
    rival: string | null;
  }[];
};
type Lab = Summary & {
  revision: number;
  timeline: Point[];
  data: {
    price_source?: { url: string; captured: string; mention: string };
    settings: Settings;
    run: string;
    stage: string;
    version: string;
    model: { name: string; digest: string; remote?: string };
    currency: string;
    seed: number;
    limit: number;
    steps: number;
    progress: number;
    attempts: number;
    errors: Record<string, string>;
    sources?: Source[];
    gaps?: string[];
    reports: Record<string, Report | null>;
    validation?: {
      created: string;
      verdict: string;
      answers: number;
      observations: number;
    } | null;
    simulation: {
      order: string[];
      arms: {
        offer: Snapshot["inputs"]["baseline"];
        initial: Record<string, EventData>;
      }[];
      profiles: Record<string, { goal: string }>;
    };
    events: Record<string, EventData | null>;
    search: {
      count: number;
      rows: {
        arm: number;
        units: number;
        status: string;
        minimum: string | null;
        evaluated: { price: string; net: string }[];
      }[];
    } | null;
  };
};
export type Study = Lab;
type Props = {
  path: string;
  snapshot: Snapshot;
  trials: number;
  profiles: number;
  useGroup: (name: string, brief: string) => void;
};
const active = (state?: string) => state === "running" || state === "queued";
const pct = (value: number | null) => (value === null ? "—" : value + "%");

function Timeline({ lab, names }: { lab: Lab; names: string[] }) {
  const [pid, select] = useState(lab.data.simulation.order[0]);
  const [arm, pick] = useState(0);
  const { simulation, events, settings, currency } = lab.data;
  const points = lab.timeline.filter((t) =>
    t.round === 1 ? t.path === "control" : true,
  );
  const control = lab.timeline.find(
    (t) => t.path === "control" && t.round === settings.rounds,
  );
  return (
    <section>
      <h3>Matched scenario paths</h3>
      <p className="hint">
        Round one uses the same saved trial for every path. A purchase counts
        once. Repeat exposure lets nonbuyers switch or defer. Weighted fulfilled
        purchase shares reflect the assumed mix. Missing decisions suppress the
        affected share and lead.
      </p>
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Path · round</th>
              {names.map((name) => (
                <th key={name}>{name}</th>
              ))}
              <th>Highest share</th>
            </tr>
          </thead>
          <tbody>
            {points.map((t) => (
              <tr key={t.path + t.round}>
                <th>
                  {t.round === 1 ? "Starting state" : t.path} · {t.round}
                </th>
                {t.arms.map((a, i) => (
                  <td key={i}>
                    {pct(a.share)}
                    <small>
                      {a.missing
                        ? a.missing + " missing"
                        : Object.entries(a.counts)
                            .map(([k, v]) => v + " " + k)
                            .join(" · ")}
                    </small>
                    {a.rival && (
                      <small>
                        Rival · {currency} {a.rival}
                      </small>
                    )}
                  </td>
                ))}
                <td>
                  {t.leader === null ? "No clear lead" : names[t.leader]}
                  {t.round === settings.rounds &&
                    control &&
                    t.leader !== null &&
                    control.leader !== null &&
                    t.leader !== control.leader && (
                      <small className="caution">
                        Lead reversed vs control
                      </small>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        This compares simulated interest after capacity limits. Check the
        financial constraints separately.
      </p>
      <details className="explain">
        <summary>Inspect individual transitions</summary>
        <div className="marketFields">
          <label>
            Profile
            <select value={pid} onChange={(e) => select(e.target.value)}>
              {simulation.order.map((x) => (
                <option key={x} value={x}>
                  {x} · {simulation.profiles[x].goal}
                </option>
              ))}
            </select>
          </label>
          <label>
            Assigned offer
            <select value={arm} onChange={(e) => pick(Number(e.target.value))}>
              {names.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        {points.map((t) => {
          const event =
            t.round === 1
              ? simulation.arms[arm].initial[pid]
              : events[[t.path, t.round, arm, pid].join(":")];
          return (
            <article className="labNote" key={t.path + t.round}>
              <strong>
                {t.path} · Round {t.round} · {event?.choice || "Missing"}
              </strong>
              {event?.carried ? (
                <p>Prior outcome retained without another exposure.</p>
              ) : (
                event && (
                  <>
                    <p>{event.reason}</p>
                    <small>Referenced · {event.evidence}</small>
                    {event.initial && event.initial !== event.choice && (
                      <p>Original choice · {event.initial}</p>
                    )}
                    {event.visible &&
                      Object.entries(event.visible).map(([k, v]) => (
                        <div key={k}>
                          {k} · {v}
                        </div>
                      ))}
                  </>
                )
              )}
            </article>
          );
        })}
      </details>
    </section>
  );
}

function Economics({ lab, names }: { lab: Lab; names: string[] }) {
  const { search, currency } = lab.data;
  if (!search) return null;
  return (
    <details className="explain">
      <summary>
        Price search · {search.count.toLocaleString()} prices per cost and
        volume combination
      </summary>
      <p className="hint">
        Net = (price − variable cost) × assumed sales − fixed costs. Each row
        uses the offer’s unit cost and capacity. Large ranges evaluate endpoints
        and the prices around the profit threshold. Sales volumes are
        assumptions.
      </p>
      {search.rows.map((r, i) => (
        <details className="labNote" key={i}>
          <summary>
            {names[r.arm]} · {r.units} sales ·{" "}
            {r.minimum ? "Minimum " + currency + " " + r.minimum : r.status}
          </summary>
          {r.evaluated.map((e) => (
            <p key={e.price}>
              {currency} {e.price} → net {currency} {e.net}
            </p>
          ))}
        </details>
      ))}
    </details>
  );
}

function Sources({
  lab,
  useGroup,
  compare,
}: {
  lab: Lab;
  useGroup: Props["useGroup"];
  compare: (source: Source, price: string) => void;
}) {
  const d = lab.data;
  if (!d.sources) return null;
  return (
    <section>
      <h3>Research record · {d.sources.length} sources</h3>
      {d.gaps?.map((x, i) => (
        <p key={i} className="caution">
          {x}
        </p>
      ))}
      {d.validation && (
        <p>
          Reality check · {date(d.validation.created)} · {d.validation.answers}{" "}
          answers · {d.validation.observations} observation sets ·{" "}
          {d.validation.verdict}
        </p>
      )}
      <p className="hint">
        Review each referenced passage. Citations identify source material and
        do not guarantee the model’s interpretation. Headlines and list prices
        have different scopes.
      </p>
      {d.sources.map((s) => (
        <details id={"source-" + lab.id + s.id} className="labNote" key={s.id}>
          <summary>
            #{s.id} · {s.kind} · {new URL(s.url).hostname}
          </summary>
          <p>{s.excerpt}</p>
          {s.prices.length > 0 && (
            <p>
              Price mentions ·{" "}
              {s.prices.map((price) => (
                <button
                  key={price}
                  className="secondary"
                  onClick={() => compare(s, price)}
                >
                  Review {price} <ArrowRight />
                </button>
              ))}
            </p>
          )}
          <p className="hint">
            Retrieved {date(s.captured)}
            {s.published ? " · Source date " + s.published : ""}
          </p>
          <a href={s.url} target="_blank" rel="noreferrer">
            View source <ExternalLink size={14} />
          </a>
        </details>
      ))}
      <div className="agentFindings">
        {Object.entries(d.reports).map(([name, r]) => (
          <article className="labNote" key={name}>
            <strong>{name}</strong>
            {!r ? (
              <p className="hint">No supported finding available.</p>
            ) : (
              <>
                <p>{r.finding}</p>
                <p className="hint">{r.limitation}</p>
                <div className="labRefs">
                  {r.references.map((id, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        const node = document.getElementById(
                          "source-" + lab.id + id,
                        ) as HTMLDetailsElement | null;
                        if (node) {
                          node.open = true;
                          node.scrollIntoView({ block: "center" });
                        }
                      }}
                    >
                      Source {id}
                    </button>
                  ))}
                </div>
                {r.segment && r.brief && (
                  <>
                    <p>
                      {r.segment} · {r.brief}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => useGroup(r.segment!, r.brief!)}
                    >
                      Use in a new experiment <ArrowRight />
                    </button>
                  </>
                )}
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export default function Lab({
  path,
  snapshot,
  trials,
  profiles,
  useGroup,
}: Props) {
  const [items, list] = useState<Summary[]>([]);
  const [lab, show] = useState<Lab>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(true);
  const [rounds, round] = useState(1);
  const [rival, enable] = useState(false);
  const [reaction, respond] = useState("fixed");
  const [peers, influence] = useState(0);
  const [grid, search] = useState(false);
  const nonce = useRef("");
  const names = snapshot.rows.map((r) => r.name);
  const count =
    profiles * names.length * (rounds - 1) * (rival ? 2 : 1) * (peers ? 2 : 1);
  const form = useRef<HTMLFormElement>(null);
  const [editing, edit] = useState(false);
  const [draft, prefill] = useState<Settings>();
  const d = lab?.data;
  const running = active(lab?.state);

  function display(x: Lab) {
    show(x);
    list((prev) =>
      [
        { id: x.id, state: x.state, created: x.created },
        ...prev.filter((h) => h.id !== x.id),
      ].sort((a, b) => b.created.localeCompare(a.created)),
    );
  }
  useEffect(() => {
    let ok = true;
    request<Summary[]>(path)
      .then(async (h) => {
        if (!ok) return;
        list(h);
        if (h.length) {
          const result = await request<Lab>(path + "/" + h[0].id);
          if (ok) show(result);
        } else edit(true);
      })
      .catch((e) => {
        if (ok) fail(e.message);
      })
      .finally(() => {
        if (ok) wait(false);
      });
    return () => {
      ok = false;
    };
  }, [path]);
  useEffect(() => {
    if (!lab || !running || busy || editing) return;
    let ok = true;
    const t = setTimeout(async () => {
      try {
        const latest = await request<Lab>(path + "/" + lab.id);
        if (ok) display(latest);
      } catch {
        if (ok)
          fail("Connection interrupted. Refresh to resume viewing progress.");
      }
    }, 4000);
    return () => {
      ok = false;
      clearTimeout(t);
    };
  }, [lab, running, busy, editing, path]);
  async function open(url: string, body?: object) {
    wait(true);
    fail("");
    try {
      const x = await request<Lab>(url, body ? "POST" : "GET", body);
      display(x);
      edit(false);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function action(a: string) {
    if (lab)
      void open(
        path + "/" + lab.id + "/" + a + "?revision=" + lab.revision,
        {},
      );
  }
  function fresh(s?: Settings) {
    nonce.current = "";
    fail("");
    prefill(s);
    round(s?.rounds || 1);
    enable(!!s?.rival);
    respond(s?.rival?.reaction || "fixed");
    influence(s?.peers || 0);
    search(!!s?.grid);
    edit(true);
  }
  function submit() {
    if (!form.current) return;
    const f = new FormData(form.current);
    const v = (key: string) => String(f.get(key) ?? "").trim();
    const urls = v("urls")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (
      !urls.length &&
      !v("news") &&
      !v("store") &&
      !v("brave") &&
      !v("indicator")
    ) {
      fail("Choose a feed or supply public URLs.");
      return;
    }
    nonce.current ||= crypto.randomUUID().replaceAll("-", "");
    void open(path, {
      nonce: nonce.current,
      citation: rival && rounds > 1 ? draft?.citation : null,
      query: v("query"),
      urls,
      news: !!v("news"),
      store: !!v("store"),
      brave: !!v("brave"),
      indicator: v("indicator").toUpperCase(),
      country: v("country").toUpperCase(),
      trial: Number(v("trial")),
      rounds,
      peers: rounds > 1 ? peers : 0,
      rival:
        rival && rounds > 1
          ? {
              name: v("name"),
              price: v("price"),
              reaction,
              reduction: Number(v("reduction")),
            }
          : null,
      grid: grid
        ? {
            low: v("low"),
            high: v("high"),
            step: v("step"),
            fixed: v("fixed"),
            target: v("target"),
            volumes: v("volumes").split(",").map(Number),
          }
        : null,
    });
  }
  return (
    <section id="research" className="reality lab">
      <div className="between">
        <div>
          <small>RESEARCH & SCENARIOS</small>
          <h2>
            <Radar size={21} /> Market lab
          </h2>
        </div>
        <select
          aria-label="Research history"
          value={editing ? "" : lab?.id || ""}
          disabled={busy}
          onChange={(e) =>
            e.target.value ? open(path + "/" + e.target.value) : fresh()
          }
        >
          <option value="">New research</option>
          {items.map((h) => (
            <option key={h.id} value={h.id}>
              {date(h.created)} · {h.state} · {h.id.slice(0, 5)}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="caution">
          {error}
        </p>
      )}
      {busy && <p role="status">Updating research…</p>}
      <fieldset disabled={busy}>
        {editing ? (
          <form
            ref={form}
            onChange={() => {
              nonce.current = "";
            }}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <p>
              Research a public market, then compare alternative paths from this
              completed run. Each approved study fetches new evidence.
            </p>
            <label>
              Public research query
              <input
                name="query"
                required
                maxLength={400}
                defaultValue={draft?.query}
                placeholder="Product category, competitors or buying decision"
              />
            </label>
            <label>
              Public market or competitor pages · up to four
              <textarea
                name="urls"
                defaultValue={draft?.urls.join("\n")}
                placeholder="One public URL per line. Omit private links and credentials."
              />
            </label>
            <div className="labRefs">
              <label className="attest">
                <input
                  type="checkbox"
                  name="news"
                  defaultChecked={draft?.news}
                />
                Google News
              </label>
              <label className="attest">
                <input
                  type="checkbox"
                  name="store"
                  defaultChecked={draft?.store}
                />
                Apple App Store
              </label>
              <label className="attest">
                <input
                  type="checkbox"
                  name="brave"
                  defaultChecked={draft?.brave}
                />
                Brave Search · server key required
              </label>
            </div>
            <div className="marketFields">
              <label>
                Two-letter country code
                <input
                  name="country"
                  maxLength={2}
                  minLength={2}
                  defaultValue={draft?.country}
                />
              </label>
              <label>
                World Bank indicator code, optional
                <input
                  name="indicator"
                  defaultValue={draft?.indicator}
                  maxLength={61}
                />
              </label>
            </div>
            <p className="hint">
              Country is required for App Store and World Bank requests. A news
              search returns headlines. Use original pricing pages for direct
              price evidence.
            </p>
            <h3>Experiment settings</h3>
            <div className="marketFields">
              <label>
                Starting trial
                <select name="trial" defaultValue={draft?.trial}>
                  {Array.from({ length: trials }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
              <label>
                Total rounds
                <select
                  value={rounds}
                  onChange={(e) => round(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
            {rounds > 1 && (
              <>
                <label className="attest">
                  <input
                    type="checkbox"
                    checked={rival}
                    onChange={(e) => enable(e.target.checked)}
                  />
                  Introduce a hypothetical competitor from round two
                </label>
                {rival && (
                  <div className="marketFields">
                    <label>
                      Competing offer
                      <input
                        name="name"
                        required
                        maxLength={400}
                        defaultValue={draft?.rival?.name}
                      />
                    </label>
                    <label>
                      Comparable price · {snapshot.inputs.currency}
                      <input
                        type="number"
                        step=".01"
                        min="0"
                        name="price"
                        required
                        defaultValue={draft?.rival?.price}
                      />
                    </label>
                    <label>
                      If our offer is cheaper
                      <select
                        value={reaction}
                        onChange={(e) => respond(e.target.value)}
                      >
                        <option value="fixed">Keep price</option>
                        <option value="match">Match our price</option>
                        <option value="undercut">Undercut our price</option>
                      </select>
                    </label>
                    {reaction === "undercut" && (
                      <label>
                        Reduction %
                        <input
                          type="number"
                          required
                          name="reduction"
                          min={1}
                          max={100}
                          defaultValue={draft?.rival?.reduction || undefined}
                        />
                      </label>
                    )}
                  </div>
                )}
                <label>
                  Peer exposure · {peers === 0 ? "Off" : peers + "%"}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={peers}
                    onChange={(e) => influence(Number(e.target.value))}
                  />
                </label>
                <p className="hint">
                  Each profile sees the prior purchase count from a reproducible
                  random subset of its own group. The slider controls the chance
                  of each connection per round. The model decides whether to
                  switch. Control and individual effects run separately.
                </p>
              </>
            )}
            <label className="attest">
              <input
                type="checkbox"
                checked={grid}
                onChange={(e) => search(e.target.checked)}
              />
              Search for prices that cover costs and a profit target
            </label>
            {grid && (
              <div className="marketFields">
                {(["low", "high", "step", "fixed", "target"] as const).map(
                  (k, i) => (
                    <label key={k}>
                      {
                        [
                          "Lowest price",
                          "Highest price",
                          "Price increment",
                          "Fixed costs",
                          "Target profit",
                        ][i]
                      }
                      <input
                        name={k}
                        type="number"
                        required
                        min={k === "step" ? 0.01 : 0}
                        step=".01"
                        defaultValue={draft?.grid?.[k]}
                      />
                    </label>
                  ),
                )}
                <label>
                  Sales volumes, comma separated
                  <input
                    name="volumes"
                    required
                    defaultValue={draft?.grid?.volumes.join(",")}
                  />
                </label>
              </div>
            )}
            <div className="controls between">
              <span className={count > 1000 ? "caution" : "hint"}>
                {count} of 1,000 follow-up decisions · 5 agent roles
              </span>
              <button className="primary" disabled={count > 1000}>
                Review study
              </button>
            </div>
          </form>
        ) : (
          lab &&
          d && (
            <>
              <div className="marketGroup">
                <div className="between">
                  <strong>{d.settings.query}</strong>
                  <span>
                    {lab.state} · {d.model.name}
                  </span>
                </div>
                <p>
                  Trial {d.settings.trial} · {d.settings.rounds} round(s) · Peer
                  exposure {d.settings.peers}%
                </p>
                {d.settings.rival && (
                  <p>
                    Hypothetical rival · {d.settings.rival.name} · {d.currency}{" "}
                    {d.settings.rival.price} · {d.settings.rival.reaction}{" "}
                    {d.settings.rival.reduction || ""}
                  </p>
                )}
                <p>
                  {d.stage} · {d.attempts} of {d.limit} maximum model calls
                </p>
                <progress value={d.progress} max={d.steps} />
                <details>
                  <summary>Review inputs and disclosure</summary>
                  <p>
                    External services receive only the selected query, region or
                    indicator. Selected sites receive page requests. Brave
                    requests can consume provider credits. The configured model
                    receives public excerpts, prior findings, simulation context
                    and aggregate validation when available. No action publishes
                    a price.
                  </p>
                  <pre>{JSON.stringify(d.settings, null, 2)}</pre>
                  <p>
                    Model digest · {d.model.digest} · {d.version}
                  </p>
                </details>
              </div>
              {lab.state === "ready" && (
                <p>
                  Approval sends the query to selected providers and fetches the
                  listed URLs. Brave Search may use paid credits.{" "}
                  {d.model.remote
                    ? "Inference via " +
                      d.model.remote +
                      " may incur charges. No automatic retries."
                    : "Each local decision can retry once."}
                </p>
              )}
              <div className="between">
                <button onClick={() => fresh(d.settings)}>
                  Edit as new study
                </button>
                {lab.state === "ready" && (
                  <button className="primary" onClick={() => action("approve")}>
                    <Play /> Approve research
                  </button>
                )}
                {running && (
                  <button
                    className="secondary"
                    onClick={() => action("cancel")}
                  >
                    Cancel
                  </button>
                )}
                {["cancelled", "paused"].includes(lab.state) && (
                  <button className="primary" onClick={() => action("resume")}>
                    Resume
                  </button>
                )}
                <button onClick={() => open(path + "/" + lab.id)}>
                  Refresh
                </button>
              </div>
              {Object.keys(d.errors).length > 0 && (
                <p className="caution">
                  {Object.keys(d.errors).length} model steps failed. Missing
                  evidence remains unavailable.
                </p>
              )}
              {d.price_source && (
                <p>
                  Original price mention ·{" "}
                  <a target="_blank" rel="noreferrer" href={d.price_source.url}>
                    {d.price_source.mention}
                  </a>{" "}
                  · {date(d.price_source.captured)}. Scenario terms are editable
                  assumptions.
                </p>
              )}
              {lab.timeline.length > 0 && (
                <Focus key={lab.id} lab={lab} names={names} />
              )}
              <Sources
                lab={lab}
                useGroup={useGroup}
                compare={(source, price) => {
                  const value = price
                    .match(/[0-9][0-9,]*(?:[.][0-9]+)?/)?.[0]
                    .replaceAll(",", "");
                  if (
                    !value ||
                    !window.confirm(
                      "Use " +
                        price +
                        " from " +
                        new URL(source.url).hostname +
                        " as an assumption in " +
                        d.currency +
                        "? Check currency, billing period and terms. No conversion is applied.",
                    )
                  )
                    return;
                  fresh({
                    ...d.settings,
                    citation: {
                      study: lab.id,
                      source: source.id,
                      mention: price,
                    },
                    rounds: Math.max(2, d.settings.rounds),
                    rival: {
                      name: new URL(source.url).hostname,
                      price: value,
                      reaction: "fixed",
                      reduction: 0,
                    },
                  });
                }}
              />
              <Economics lab={lab} names={names} />
              {lab.timeline.length > 0 && (
                <Timeline key={lab.id} lab={lab} names={names} />
              )}
            </>
          )
        )}
      </fieldset>
    </section>
  );
}
