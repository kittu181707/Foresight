import Focus from "./lab-focus";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Newspaper,
  Play,
  Radar,
  RefreshCw,
  Smartphone,
  Sparkles,
  Square,
  Swords,
} from "lucide-react";
import { date, request } from "./model";
import type { Snapshot } from "./compare";
import {
  DeltaBadge,
  LiftCard,
  MiniMeter,
  NumberTicker,
  ShimmerBar,
  StaggerGrid,
  StatusPill,
  type Tone,
} from "./motion-ui";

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
const stateTone = (state?: string): Tone =>
  state === "complete"
    ? "positive"
    : state === "running" || state === "queued"
      ? "cobalt"
      : state === "ready"
        ? "violet"
        : state === "failed"
          ? "rose"
          : state === "cancelled" || state === "paused"
            ? "amber"
            : "neutral";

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
    <LiftCard accent="cobalt" padding="md">
      <div className="fs-card-head fs-wrap">
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Matched scenario paths</h3>
          <p className="hint" style={{ margin: "3px 0 0" }}>
            Round one uses the same saved trial for every path. Repeat exposure
            lets nonbuyers switch or defer. Weighted fulfilled purchase shares
            reflect the assumed mix.
          </p>
        </div>
        <StatusPill tone="cobalt">
          {points.length} state{points.length === 1 ? "" : "s"}
        </StatusPill>
      </div>

      <div className="fs-stack" style={{ gap: 14 }}>
        <div className="fs-table-wrap" tabIndex={0}>
          <table className="fs-table">
            <thead>
              <tr>
                <th>Path · Round</th>
                {names.map((name) => (
                  <th key={name}>{name}</th>
                ))}
                <th>Highest share</th>
              </tr>
            </thead>
            <tbody>
              {points.map((t) => {
                const reversed =
                  t.round === settings.rounds &&
                  control &&
                  t.leader !== null &&
                  control.leader !== null &&
                  t.leader !== control.leader;
                return (
                  <tr key={t.path + t.round}>
                    <td>
                      <strong style={{ color: "var(--ink)" }}>
                        {t.round === 1 ? "Starting state" : t.path}
                      </strong>
                      <span
                        className="hint"
                        style={{ display: "block", margin: "2px 0 0", fontSize: 11.5 }}
                      >
                        Round {t.round}
                      </span>
                    </td>
                    {t.arms.map((a, i) => (
                      <td key={i}>
                        <div className="fs-stack" style={{ gap: 5, minWidth: 120 }}>
                          <div className="fs-between" style={{ gap: 8 }}>
                            <strong className="fs-tabular" style={{ color: "var(--ink)" }}>
                              {pct(a.share)}
                            </strong>
                            {t.leader === i ? (
                              <StatusPill tone="positive">Leader</StatusPill>
                            ) : null}
                          </div>
                          {a.share !== null ? (
                            <MiniMeter
                              value={a.share}
                              max={100}
                              tone={t.leader === i ? "positive" : "cobalt"}
                              height={6}
                            />
                          ) : null}
                          <span
                            className="hint"
                            style={{ margin: 0, fontSize: 11.5 }}
                          >
                            {a.missing
                              ? a.missing + " missing"
                              : Object.entries(a.counts)
                                  .map(([k, v]) => v + " " + k)
                                  .join(" · ")}
                          </span>
                          {a.rival && (
                            <StatusPill tone="violet">
                              Rival · {currency} {a.rival}
                            </StatusPill>
                          )}
                        </div>
                      </td>
                    ))}
                    <td>
                      <div className="fs-stack" style={{ gap: 4, alignItems: "flex-start" }}>
                        <StatusPill tone={t.leader === null ? "neutral" : "positive"}>
                          {t.leader === null ? "No clear lead" : names[t.leader]}
                        </StatusPill>
                        {reversed && (
                          <DeltaBadge label="Lead reversed vs control" tone="amber" />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="hint" style={{ margin: 0 }}>
          This compares simulated interest after capacity limits. Check
          financial constraints separately.
        </p>

        <details className="fs-card-flat" style={{ padding: "12px 14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Inspect individual transitions
          </summary>
          <div className="fs-stack" style={{ gap: 12, marginTop: 12 }}>
            <div className="fs-grid fs-grid-2">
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
                <select
                  value={arm}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {names.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="fs-grid fs-grid-auto" style={{ gap: 10 }}>
              {points.map((t) => {
                const event =
                  t.round === 1
                    ? simulation.arms[arm].initial[pid]
                    : events[[t.path, t.round, arm, pid].join(":")];
                return (
                  <article
                    key={t.path + t.round}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: "1px solid var(--line)",
                      background: "var(--surface)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                      <strong style={{ fontSize: 13, color: "var(--ink)" }}>
                        {t.path} · Round {t.round}
                      </strong>
                      <StatusPill
                        tone={event?.choice ? "cobalt" : "neutral"}
                      >
                        {event?.choice || "Missing"}
                      </StatusPill>
                    </div>
                    {event?.carried ? (
                      <p className="hint" style={{ margin: 0 }}>
                        Prior outcome retained without another exposure.
                      </p>
                    ) : (
                      event && (
                        <>
                          <p style={{ fontSize: 13, margin: 0 }}>
                            {event.reason}
                          </p>
                          <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                            Referenced · {event.evidence}
                          </span>
                          {event.initial && event.initial !== event.choice && (
                            <DeltaBadge
                              label={`Original choice: ${event.initial}`}
                              tone="amber"
                            />
                          )}
                          {event.visible &&
                            Object.entries(event.visible).map(([k, v]) => (
                              <span
                                key={k}
                                className="hint"
                                style={{ margin: 0, fontSize: 11.5 }}
                              >
                                {k} · {v}
                              </span>
                            ))}
                        </>
                      )
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </details>
      </div>
    </LiftCard>
  );
}

function Economics({ lab, names }: { lab: Lab; names: string[] }) {
  const { search, currency } = lab.data;
  if (!search) return null;
  return (
    <LiftCard accent="emerald" padding="md">
      <details open>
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
          <span>
            Price search · {search.count.toLocaleString()} prices per cost and
            volume combination
          </span>
          <StatusPill tone="positive">
            {search.rows.length} scenario{search.rows.length === 1 ? "" : "s"}
          </StatusPill>
        </summary>
        <div className="fs-stack" style={{ gap: 12, marginTop: 12 }}>
          <p className="hint" style={{ margin: 0 }}>
            Net = (price − variable cost) × assumed sales − fixed costs. Each
            row uses the offer’s unit cost and capacity. Sales volumes are
            assumptions.
          </p>
          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Offer</th>
                  <th className="num">Assumed sales</th>
                  <th>Minimum price / Status</th>
                  <th>Evaluated grid</th>
                </tr>
              </thead>
              <tbody>
                {search.rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      <strong style={{ color: "var(--ink)" }}>
                        {names[r.arm]}
                      </strong>
                    </td>
                    <td className="num">{r.units.toLocaleString()}</td>
                    <td>
                      {r.minimum ? (
                        <StatusPill tone="positive">
                          {currency} {r.minimum} min
                        </StatusPill>
                      ) : (
                        <StatusPill tone="amber">{r.status}</StatusPill>
                      )}
                    </td>
                    <td>
                      <details>
                        <summary
                          style={{
                            cursor: "pointer",
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: "var(--accent)",
                          }}
                        >
                          {r.evaluated.length} price points
                        </summary>
                        <div
                          className="fs-row fs-wrap"
                          style={{ gap: 6, marginTop: 6 }}
                        >
                          {r.evaluated.map((e) => (
                            <span
                              key={e.price}
                              className="fs-pill fs-tabular"
                              data-tone={
                                Number(e.net) >= 0 ? "positive" : "rose"
                              }
                            >
                              {currency} {e.price} → {currency} {e.net}
                            </span>
                          ))}
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </LiftCard>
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
  const reportEntries = Object.entries(d.reports);
  const reportCols =
    reportEntries.length === 3 || reportEntries.length === 6 ? 3 : 2;
  return (
    <LiftCard accent="sky" padding="md">
      <div className="fs-card-head fs-wrap">
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            Research record · {d.sources.length} sources
          </h3>
          <p className="hint" style={{ margin: "3px 0 0" }}>
            Citations identify source material and do not guarantee the model’s
            interpretation.
          </p>
        </div>
        <StatusPill tone="sky">{d.sources.length} retrieved</StatusPill>
      </div>

      <div className="fs-stack" style={{ gap: 14 }}>
        {d.gaps?.map((x, i) => (
          <div key={i} className="fs-callout" data-tone="amber">
            <span>{x}</span>
          </div>
        ))}

        {d.validation && (
          <div className="fs-callout" data-tone="emerald">
            <span>
              <strong>Reality check</strong> · {date(d.validation.created)} ·{" "}
              {d.validation.answers} answers · {d.validation.observations}{" "}
              observation sets · {d.validation.verdict}
            </span>
          </div>
        )}

        <div className="fs-stack" style={{ gap: 8 }}>
          {d.sources.map((s) => (
            <details
              id={"source-" + lab.id + s.id}
              className="fs-card-flat"
              key={s.id}
              style={{ padding: "11px 14px" }}
            >
              <summary
                style={{
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  fontWeight: 600,
                  fontSize: 13.5,
                }}
              >
                <span className="fs-row" style={{ gap: 8 }}>
                  <StatusPill tone="sky">#{s.id}</StatusPill>
                  <span>{new URL(s.url).hostname}</span>
                </span>
                <StatusPill tone="neutral">{s.kind}</StatusPill>
              </summary>
              <div className="fs-stack" style={{ gap: 8, marginTop: 10 }}>
                <p style={{ margin: 0, fontSize: 13 }}>{s.excerpt}</p>
                {s.prices.length > 0 && (
                  <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                    <span className="fs-kpi-label">Price mentions:</span>
                    {s.prices.map((price) => (
                      <button
                        key={price}
                        className="secondary fs-btn-sm"
                        onClick={() => compare(s, price)}
                      >
                        Review {price} <ArrowRight size={13} />
                      </button>
                    ))}
                  </div>
                )}
                <div className="fs-between fs-wrap" style={{ gap: 8 }}>
                  <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                    Retrieved {date(s.captured)}
                    {s.published ? " · Source date " + s.published : ""}
                  </span>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="fs-row"
                    style={{ gap: 4, fontSize: 12.5, fontWeight: 600 }}
                  >
                    View source <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            </details>
          ))}
        </div>

        {reportEntries.length > 0 && (
          <div className="fs-stack" style={{ gap: 10 }}>
            <div className="fs-between fs-wrap">
              <h4 style={{ margin: 0, fontSize: 14, color: "var(--ink)" }}>
                Agent synthesis roles
              </h4>
              <StatusPill tone="violet">{reportEntries.length} roles</StatusPill>
            </div>
            <StaggerGrid cols={reportCols} gap="sm">
              {reportEntries.map(([name, r]) => (
                <article
                  key={name}
                  className="fs-card-flat"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    background: "var(--surface)",
                    borderColor: "var(--line)",
                  }}
                >
                  <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                    <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                      {name}
                    </strong>
                    <StatusPill tone={r ? "cobalt" : "neutral"}>
                      {r ? "Cited" : "No finding"}
                    </StatusPill>
                  </div>
                  {!r ? (
                    <p className="hint" style={{ margin: 0 }}>
                      No supported finding available.
                    </p>
                  ) : (
                    <>
                      <p style={{ margin: 0, fontSize: 13, flex: 1 }}>
                        {r.finding}
                      </p>
                      <p className="hint" style={{ margin: 0, fontSize: 12 }}>
                        {r.limitation}
                      </p>
                      <div className="labRefs">
                        {r.references.map((id, i) => (
                          <button
                            key={i}
                            className="fs-chip"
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
                        <div
                          className="fs-card-flat"
                          style={{
                            padding: "10px 12px",
                            background: "var(--emerald-wash)",
                            borderColor: "var(--emerald-line)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <p style={{ margin: 0, fontSize: 12.5 }}>
                            <strong>{r.segment}</strong> · {r.brief}
                          </p>
                          <button
                            className="secondary fs-btn-sm"
                            style={{ alignSelf: "flex-start" }}
                            onClick={() => useGroup(r.segment!, r.brief!)}
                          >
                            Use in a new experiment <ArrowRight size={13} />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </article>
              ))}
            </StaggerGrid>
          </div>
        )}
      </div>
    </LiftCard>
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
    <section id="researchLab" className="reality lab fs-stack" style={{ gap: 18 }}>
      <div className="fs-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="fs-kicker">RESEARCH & SCENARIOS</span>
          <h2 className="fs-row" style={{ gap: 9, margin: "4px 0 0" }}>
            <span
              className="fs-pill"
              data-tone="violet"
              style={{ padding: 7, borderRadius: 10 }}
              aria-hidden="true"
            >
              <Radar size={18} />
            </span>
            <span>Market lab</span>
            {lab && !editing ? (
              <StatusPill tone={stateTone(lab.state)} dot>
                {lab.state}
              </StatusPill>
            ) : (
              <StatusPill tone="violet">New study</StatusPill>
            )}
          </h2>
          <p className="fs-page-sub">
            Test multi-round competitor responses, peer exposure, and price
            thresholds against live public evidence.
          </p>
        </div>
        <select
          aria-label="Research history"
          value={editing ? "" : lab?.id || ""}
          disabled={busy}
          onChange={(e) =>
            e.target.value ? open(path + "/" + e.target.value) : fresh()
          }
          style={{ width: "auto", minWidth: 220, margin: 0 }}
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
        <div role="alert" className="fs-callout" data-tone="rose">
          <span>{error}</span>
        </div>
      )}
      {busy && (
        <div role="status" className="fs-stack" style={{ gap: 6 }}>
          <ShimmerBar height={6} label="Updating research…" />
          <span className="hint" style={{ margin: 0 }}>
            Updating research…
          </span>
        </div>
      )}

      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
        {editing ? (
          <LiftCard accent="violet" padding="md">
            <form
              ref={form}
              className="fs-stack"
              style={{ gap: 16 }}
              onChange={() => {
                nonce.current = "";
              }}
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <p className="hint" style={{ margin: 0 }}>
                Research a public market, then compare alternative paths from
                this completed run. Each approved study fetches new evidence.
              </p>

              <div className="fs-grid fs-grid-2">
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
                    style={{ minHeight: 74 }}
                  />
                </label>
              </div>

              <div className="fs-stack" style={{ gap: 8 }}>
                <span className="fs-kpi-label">Evidence sources</span>
                <div className="fs-grid fs-grid-3" style={{ gap: 12 }}>
                  <label
                    className="fs-card-flat attest"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      margin: 0,
                      cursor: "pointer",
                      borderColor: "var(--emerald-line)",
                      background: "var(--emerald-wash)",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="news"
                      defaultChecked={draft?.news}
                      style={{ width: 17, height: 17, flex: "none", margin: "2px 0 0", accentColor: "var(--emerald)" }}
                    />
                    <span className="fs-stack" style={{ gap: 2 }}>
                      <span className="fs-row" style={{ gap: 6, fontWeight: 650, color: "var(--ink)" }}>
                        <Newspaper size={15} color="var(--emerald-ink)" />
                        Google News
                      </span>
                      <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                        Recent category headlines
                      </span>
                    </span>
                  </label>
                  <label
                    className="fs-card-flat attest"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      margin: 0,
                      cursor: "pointer",
                      borderColor: "var(--sky-line)",
                      background: "var(--sky-wash)",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="store"
                      defaultChecked={draft?.store}
                      style={{ width: 17, height: 17, flex: "none", margin: "2px 0 0", accentColor: "var(--sky)" }}
                    />
                    <span className="fs-stack" style={{ gap: 2 }}>
                      <span className="fs-row" style={{ gap: 6, fontWeight: 650, color: "var(--ink)" }}>
                        <Smartphone size={15} color="var(--sky-ink)" />
                        Apple App Store
                      </span>
                      <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                        Needs 2-letter country code
                      </span>
                    </span>
                  </label>
                  <label
                    className="fs-card-flat attest"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      margin: 0,
                      cursor: "pointer",
                      borderColor: "var(--amber-line)",
                      background: "var(--amber-wash)",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="brave"
                      defaultChecked={draft?.brave}
                      style={{ width: 17, height: 17, flex: "none", margin: "2px 0 0", accentColor: "var(--amber)" }}
                    />
                    <span className="fs-stack" style={{ gap: 2 }}>
                      <span className="fs-row" style={{ gap: 6, fontWeight: 650, color: "var(--ink)" }}>
                        <Globe size={15} color="var(--amber-ink)" />
                        Brave Search · server key required
                      </span>
                      <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                        Live pricing & market pages
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="fs-grid fs-grid-2">
                <label>
                  Two-letter country code
                  <input
                    name="country"
                    maxLength={2}
                    minLength={2}
                    placeholder="US"
                    defaultValue={draft?.country}
                  />
                </label>
                <label>
                  World Bank indicator code, optional
                  <input
                    name="indicator"
                    defaultValue={draft?.indicator}
                    placeholder="e.g., NY.GDP.PCAP.CD"
                    maxLength={61}
                  />
                </label>
              </div>
              <p className="hint" style={{ margin: 0 }}>
                Country is required for App Store and World Bank requests. A
                news search returns headlines. Use original pricing pages for
                direct price evidence.
              </p>

              <div className="fs-card-flat fs-stack" style={{ gap: 12 }}>
                <div className="fs-between fs-wrap">
                  <strong style={{ fontSize: 14.5, color: "var(--ink)" }}>
                    Experiment settings
                  </strong>
                  <StatusPill tone="cobalt">
                    {rounds} round{rounds === 1 ? "" : "s"}
                  </StatusPill>
                </div>

                <div className="fs-grid fs-grid-2">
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
                  <div className="fs-stack" style={{ gap: 12 }}>
                    <label
                      className="attest"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        margin: 0,
                        fontWeight: 600,
                        color: "var(--ink)",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={rival}
                        style={{ width: 17, height: 17, flex: "none", margin: 0, accentColor: "var(--violet)" }}
                        onChange={(e) => enable(e.target.checked)}
                      />
                      <Swords size={15} color="var(--violet)" />
                      Introduce a hypothetical competitor from round two
                    </label>
                    {rival && (
                      <div className="fs-grid fs-grid-2">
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
                    <div className="fs-stack" style={{ gap: 6 }}>
                      <div className="fs-between">
                        <label htmlFor="lab-peer-slider" style={{ margin: 0 }}>
                          Peer exposure
                        </label>
                        <StatusPill tone={peers === 0 ? "neutral" : "violet"}>
                          {peers === 0 ? "Off" : peers + "%"}
                        </StatusPill>
                      </div>
                      <input
                        id="lab-peer-slider"
                        type="range"
                        min={0}
                        max={100}
                        value={peers}
                        onChange={(e) => influence(Number(e.target.value))}
                      />
                      <p className="hint" style={{ margin: 0 }}>
                        Each profile sees the prior purchase count from a
                        reproducible random subset of its own group. Control and
                        individual effects run separately.
                      </p>
                    </div>
                  </div>
                )}

                <label
                  className="attest"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    margin: 0,
                    fontWeight: 600,
                    color: "var(--ink)",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={grid}
                    style={{ width: 17, height: 17, flex: "none", margin: 0, accentColor: "var(--emerald)" }}
                    onChange={(e) => search(e.target.checked)}
                  />
                  <Sparkles size={15} color="var(--emerald-ink)" />
                  Search for prices that cover costs and a profit target
                </label>
                {grid && (
                  <div className="fs-grid fs-grid-3">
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
              </div>

              <div className="controls fs-between fs-wrap">
                <StatusPill tone={count > 1000 ? "rose" : "neutral"}>
                  {count.toLocaleString()} of 1,000 follow-up decisions · 5
                  agent roles
                </StatusPill>
                <button className="primary" disabled={count > 1000}>
                  Review study
                </button>
              </div>
            </form>
          </LiftCard>
        ) : (
          lab &&
          d && (
            <div className="fs-stack" style={{ gap: 16 }}>
              <LiftCard accent={running ? "cobalt" : "violet"} padding="md">
                <div className="fs-card-head fs-wrap">
                  <div>
                    <strong style={{ fontSize: 16.5, color: "var(--ink)" }}>
                      {d.settings.query}
                    </strong>
                    <p className="hint" style={{ margin: "3px 0 0" }}>
                      Trial {d.settings.trial} · {d.settings.rounds} round(s) ·
                      Peer exposure {d.settings.peers}% · {d.model.name}
                    </p>
                  </div>
                  <StatusPill tone={stateTone(lab.state)} dot>
                    {lab.state}
                  </StatusPill>
                </div>

                <div className="fs-stack" style={{ gap: 12 }}>
                  {d.settings.rival && (
                    <div className="fs-callout" data-tone="violet">
                      <Swords size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>
                        <strong>Hypothetical rival:</strong>{" "}
                        {d.settings.rival.name} · {d.currency}{" "}
                        {d.settings.rival.price} · {d.settings.rival.reaction}{" "}
                        {d.settings.rival.reduction
                          ? `${d.settings.rival.reduction}%`
                          : ""}
                      </span>
                    </div>
                  )}

                  {running && <ShimmerBar height={6} label={d.stage} />}

                  <div className="fs-stack" style={{ gap: 6 }}>
                    <div className="fs-between fs-wrap" style={{ fontSize: 13 }}>
                      <strong style={{ color: "var(--ink)" }}>
                        Stage: {d.stage}
                      </strong>
                      <span className="fs-tabular" style={{ color: "var(--muted)" }}>
                        <NumberTicker value={d.attempts} /> of {d.limit} maximum
                        model calls
                      </span>
                    </div>
                    <MiniMeter
                      value={d.progress}
                      max={Math.max(1, d.steps)}
                      tone={running ? "cobalt" : "positive"}
                      height={8}
                    />
                  </div>

                  <details className="fs-card-flat" style={{ padding: "10px 14px" }}>
                    <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
                      Review inputs and disclosure
                    </summary>
                    <p className="hint" style={{ marginTop: 8 }}>
                      External services receive only the selected query, region
                      or indicator. Brave requests can consume provider credits.
                      No action publishes a price.
                    </p>
                    <pre
                      style={{
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        borderRadius: 8,
                        padding: 12,
                        fontSize: 12,
                        overflowX: "auto",
                      }}
                    >
                      {JSON.stringify(d.settings, null, 2)}
                    </pre>
                    <p className="hint" style={{ margin: 0 }}>
                      Model digest · {d.model.digest} · {d.version}
                    </p>
                  </details>

                  {lab.state === "ready" && (
                    <div className="fs-callout" data-tone="cobalt">
                      <span>
                        Approval sends the query to selected providers and
                        fetches the listed URLs.{" "}
                        {d.model.remote
                          ? "Runs via " +
                            d.model.remote +
                            ". No automatic retries."
                          : "Each local decision can retry once."}
                      </span>
                    </div>
                  )}

                  <div className="fs-between fs-wrap" style={{ gap: 10 }}>
                    <button
                      className="secondary fs-btn-sm"
                      onClick={() => fresh(d.settings)}
                    >
                      Edit as new study
                    </button>
                    <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                      {lab.state === "ready" && (
                        <button
                          className="primary fs-btn-sm"
                          onClick={() => action("approve")}
                        >
                          <Play size={14} /> Approve research
                        </button>
                      )}
                      {running && (
                        <button
                          className="secondary fs-btn-sm"
                          onClick={() => action("cancel")}
                        >
                          <Square size={13} /> Cancel
                        </button>
                      )}
                      {["cancelled", "paused"].includes(lab.state) && (
                        <button
                          className="primary fs-btn-sm"
                          onClick={() => action("resume")}
                        >
                          Resume
                        </button>
                      )}
                      <button
                        className="secondary fs-btn-sm"
                        onClick={() => open(path + "/" + lab.id)}
                      >
                        <RefreshCw size={14} /> Refresh
                      </button>
                    </div>
                  </div>
                </div>
              </LiftCard>

              {Object.keys(d.errors).length > 0 && (
                <div className="fs-callout" data-tone="amber">
                  <span>
                    {Object.keys(d.errors).length} model steps failed. Missing
                    evidence remains unavailable.
                  </span>
                </div>
              )}
              {d.price_source && (
                <div className="fs-callout" data-tone="cobalt">
                  <span>
                    Original price mention ·{" "}
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={d.price_source.url}
                      style={{ fontWeight: 600 }}
                    >
                      {d.price_source.mention}
                    </a>{" "}
                    · {date(d.price_source.captured)}. Scenario terms are
                    editable assumptions.
                  </span>
                </div>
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
            </div>
          )
        )}
      </fieldset>
    </section>
  );
}
