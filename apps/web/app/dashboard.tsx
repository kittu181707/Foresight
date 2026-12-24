"use client";
import { useState, useEffect, useId } from "react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import type { Run } from "./market";
import type { Research } from "./research";
import { request, date } from "./model";
import "./dashboard.css";

type RecordEntry = Run["data"]["records"][string] & {
  name?: string | null;
  age_band?: string | null;
  annual_income?: number | null;
  income_currency?: string | null;
  location?: string | null;
  habits?: string | null;
  pain_point?: string | null;
  sentiment?: string | null;
  sentiment_score?: number | null;
  recommendation?: number | null;
  willingness_to_pay?: number | null;
  wtp_currency?: string | null;
  engagement?: string;
};
type Dossier = NonNullable<Run["data"]["audience_sources"]>[number] &
  Partial<Research> & {
    company_profile?: Record<string, Research["claims"]> | null;
    sources: Array<{ id: number; url: string; excerpt?: string }>;
  };
type Baseline = {
  nps: number | null;
  note: string;
  candidates: {
    nps: number;
    quote: string;
    source: string;
    url: string | null;
    period: string | null;
  }[];
};
type Clusters = {
  model: string;
  groups: { keys: string[]; quote: string; label?: string }[];
};
type Person = {
  id: string;
  group: number;
  profile?: RecordEntry;
  response?: RecordEntry;
};
const sections = [
  "Company Intel",
  "Market Landscape",
  "Focus Group",
  "Simulation Results",
  "Deep Analysis",
  "Strategic Playbook",
];
const moods = ["positive", "mixed", "neutral", "negative", "unrated"];
const engagement: Record<string, string> = {
  increase: "Growing",
  join: "Growing",
  return: "Growing",
  reduce: "At risk",
  leave: "At risk",
  maintain: "Steady",
};
const format = (n?: number | null, places = 1) =>
  n == null
    ? "—"
    : n.toLocaleString(undefined, { maximumFractionDigits: places });
const money = (n?: number | null, c?: string | null) =>
  n == null ? "—" : [c, format(n, 2)].filter(Boolean).join(" ");
const pct = (n: number, d: number) => (d ? format((100 * n) / d) + "%" : "—");
function responses(people: Person[]) {
  return people.flatMap((x) => (x.response ? [x.response] : []));
}
function nps(replies: RecordEntry[]) {
  if (!replies.length || replies.some((r) => r.recommendation == null))
    return null;
  return (
    (100 *
      replies.reduce(
        (s, r) =>
          s + Number(r.recommendation! >= 9) - Number(r.recommendation! <= 6),
        0,
      )) /
    replies.length
  );
}
function averageWtp(replies: RecordEntry[]) {
  const valid = replies.filter(
    (r) => r.willingness_to_pay != null && r.wtp_currency,
  );
  if (!valid.length || new Set(valid.map((r) => r.wtp_currency)).size > 1)
    return "—";
  return (
    money(
      valid.reduce((s, r) => s + r.willingness_to_pay!, 0) / valid.length,
      valid[0].wtp_currency,
    ) +
    " (" +
    valid.length +
    ")"
  );
}
function Ref({
  url,
  children,
}: {
  url?: string | null;
  children: React.ReactNode;
}) {
  return url && /^https?:\/\//i.test(url) ? (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight aria-hidden />
    </a>
  ) : (
    <span>{children}</span>
  );
}
function Company({ run, sources }: { run: Run; sources: Dossier[] }) {
  const { facts, design } = run.data;
  return (
    <>
      <h3>Offer under study</h3>
      <p>{design.public_offer}</p>
      <div className="fd-grid">
        {[
          ["Audience", facts.audience?.value],
          ["Alternatives", facts.alternatives?.value],
          [
            "Pricing",
            [facts.currency?.value, facts.price?.value]
              .filter(Boolean)
              .join(" "),
          ],
          ["Industry", design.industry],
        ].map(([key, v]) =>
          v ? (
            <article key={key}>
              <b>{key}</b>
              <p>{v}</p>
            </article>
          ) : null,
        )}
      </div>
      {!sources.length && (
        <p className="fd-note">No company research was attached to this run.</p>
      )}
      {sources.map((s) => {
        const entries = Object.entries<Research["claims"]>(
          s.company_profile ?? {},
        ).filter(([, v]) => v?.length);
        return (
          <section key={s.id}>
            <h3>
              {s.query} · {date(s.captured)}
            </h3>
            <div className="fd-grid">
              {(entries.length
                ? entries
                : [["Research extracts", s.claims ?? []] as const]
              ).map(([k, claims]) =>
                claims.length > 0 ? (
                  <article key={k}>
                    <b>{k.replaceAll("_", " ")}</b>
                    {claims.map((c, i) => (
                      <p key={i}>
                        {c.quote}{" "}
                        <Ref
                          url={s.sources.find((x) => x.id === c.source)?.url}
                        >
                          [{c.source}]
                        </Ref>
                      </p>
                    ))}
                  </article>
                ) : null,
              )}
            </div>
            <details>
              <summary>Review {s.sources.length} original sources</summary>
              {s.sources.map(
                (e: { id: number; url: string; excerpt?: string }) => (
                  <p key={e.id}>
                    <Ref url={e.url}>
                      [{e.id}] {e.url}
                    </Ref>
                    <br />
                    {e.excerpt}
                  </p>
                ),
              )}
            </details>
            {s.gaps?.map((gap, i) => (
              <p key={i} className="fd-note">
                {gap}
              </p>
            ))}
          </section>
        );
      })}
    </>
  );
}
function Benchmarks({
  baseline,
  score,
  failed,
}: {
  baseline?: Baseline;
  score: number | null;
  failed: boolean;
}) {
  return (
    <>
      <h3>Recommendation benchmark</h3>
      <div className="fd-stats">
        <div>
          Reported NPS<strong>{format(baseline?.nps)}</strong>
        </div>
        <div>
          Simulated NPS<strong>{format(score)}</strong>
        </div>
        {baseline?.nps != null && score != null && (
          <div>
            Difference in points<strong>{format(score - baseline.nps)}</strong>
          </div>
        )}
      </div>
      <p className="fd-note">
        {failed
          ? "Benchmark unavailable."
          : (baseline?.note ?? "Reading saved evidence…")}{" "}
        Company and offer audiences may differ. A score difference cannot
        establish the impact of the change.
      </p>
      {baseline?.candidates.map((candidate, i) => (
        <p key={i}>
          <Ref url={candidate.url}>{candidate.source}</Ref> ·{" "}
          {candidate.period ?? "Period unknown"} · {candidate.quote}
        </p>
      ))}
    </>
  );
}

function People({
  people,
  run,
  results,
}: {
  people: Person[];
  run: Run;
  results: boolean;
}) {
  const [query, search] = useState(""),
    [group, filter] = useState(""),
    [mood, pick] = useState("");
  const groups = run.data.design.groups;
  const replies = responses(people);
  const votes = moods.map((s) => ({
    s,
    n: replies.filter((r) => (r.sentiment ?? "unrated") === s).length,
  }));
  const visible = people.filter(
    (p) =>
      p.profile &&
      (!group || String(p.group) === group) &&
      (!results || !mood || (p.response?.sentiment ?? "unrated") === mood) &&
      [
        p.id,
        p.profile.name,
        p.profile.goal,
        p.profile.pain_point,
        p.profile.location,
        results ? p.response?.reason : null,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const [limit, more] = useState(12);
  return (
    <>
      {results ? (
        <>
          <h3>Market sentiment</h3>
          <div className="fd-band" aria-hidden>
            {votes.map((v) => (
              <span data-mood={v.s} key={v.s} style={{ flex: v.n }} />
            ))}
          </div>
          <div className="fd-legend">
            {votes.map((v) => (
              <button
                key={v.s}
                aria-pressed={mood === v.s}
                onClick={() => pick(mood === v.s ? "" : v.s)}
              >
                <i data-mood={v.s} />
                {v.s} · {pct(v.n, replies.length)}
              </button>
            ))}
          </div>
          <div className="fd-stats">
            {["Growing", "Steady", "At risk", "Unknown"].map((s) => (
              <div key={s}>
                {s}
                <strong>
                  {
                    replies.filter(
                      (r) =>
                        (engagement[r.engagement ?? ""] ?? "Unknown") === s,
                    ).length
                  }
                </strong>
              </div>
            ))}
          </div>
          <p className="fd-note">
            {replies.length} of {people.length} simulated responses. Growth
            includes joining, returning or increasing use. Risk includes leaving
            or reducing use.
          </p>
        </>
      ) : (
        <>
          <h3>Audience composition</h3>
          <p className="fd-note">
            Profiles are fictional. Bars show assumed group weights. Counts show
            generated profiles.
          </p>
          {groups.map((g, i) => (
            <button
              key={i}
              className="fd-allocation"
              aria-pressed={group === String(i)}
              onClick={() => filter(group === String(i) ? "" : String(i))}
            >
              <span>{g.name}</span>
              <span>
                <i style={{ width: g.weight + "%" }} />
              </span>
              <b>{g.weight}%</b>
              <span>
                {people.filter((p) => p.group === i && p.profile).length} /{" "}
                {g.size}
              </span>
            </button>
          ))}
        </>
      )}
      <h3>
        {results ? "Customer reactions" : "Simulated profiles"} ·{" "}
        {visible.length}
      </h3>
      <div className="fd-filters">
        <input
          aria-label="Find profiles"
          type="search"
          placeholder="Search profiles"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Audience group"
          value={group}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All groups</option>
          {groups.map((g, i) => (
            <option key={i} value={i}>
              {g.name}
            </option>
          ))}
        </select>
        {results && (
          <select
            aria-label="Sentiment"
            value={mood}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">All sentiments</option>
            {moods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        )}
      </div>
      {!visible.length && <p>No generated profiles match these filters.</p>}
      {visible
        .slice(0, limit)
        .map(({ profile: p, group: g, id, response: r }) => (
          <details key={id} className="fd-person">
            <summary>
              <span>
                <strong>{p?.name || "Profile " + id}</strong> · {groups[g].name}
              </span>{" "}
              {results ? (
                <span>
                  <i data-mood={r?.sentiment ?? "unrated"} />
                  {r?.sentiment ?? "unrated"} · {r?.choice ?? "No response"}
                </span>
              ) : (
                <span>{p?.relationship}</span>
              )}
            </summary>
            {results && r && (
              <>
                <blockquote>{r.reason}</blockquote>
                <p>
                  Willing to pay · {money(r.willingness_to_pay, r.wtp_currency)}{" "}
                  · Recommendation · {r.recommendation ?? "—"} / 10 · Engagement
                  · {r.engagement ?? "Unknown"}
                </p>
                <p>Interpretation · {r.understood}</p>
                <p>Unclear · {r.unclear}</p>
              </>
            )}
            <p className="fd-note">
              Profile {id} · Market {p?.location || "unknown"} · Age band{" "}
              {p?.age_band || "unknown"} · Group typical annual income{" "}
              {money(p?.annual_income, p?.income_currency)}
            </p>
            <p>
              {p?.goal} · {p?.constraint}
            </p>
            <p>
              {p?.habits} {p?.pain_point}
            </p>
            <p>Alternative · {p?.alternative}</p>
          </details>
        ))}
      {visible.length > limit && (
        <button onClick={() => more(limit + 12)}>
          Show more profiles <ChevronRight />
        </button>
      )}
    </>
  );
}
function Risks({ run, people }: { run: Run; people: Person[] }) {
  return (
    <>
      <h3>Segment risk matrix</h3>
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {[
                "Segment",
                "Answered",
                "Intent",
                "Sentiment",
                "NPS",
                "Churn risk",
                "Mean WTP (n)",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {run.data.design.groups.map((group, g) => {
              const members = people.filter((p) => p.group === g);
              const pool = responses(members);
              const existing = responses(
                members.filter((p) => p.profile?.relationship === "existing"),
              );
              const score =
                pool.length && pool.every((x) => x.sentiment_score != null)
                  ? pool.reduce((s, x) => s + x.sentiment_score!, 0) /
                    pool.length
                  : null;
              const lost = existing.filter((x) =>
                ["leave", "reduce"].includes(x.engagement ?? ""),
              ).length;
              return (
                <tr key={g}>
                  <th>{group.name}</th>
                  <td>
                    {pool.length}/{members.length}
                  </td>
                  <td>
                    {pct(
                      pool.filter((r) => ["accept", "buy"].includes(r.choice))
                        .length,
                      pool.length,
                    )}
                  </td>
                  <td>
                    <i
                      data-mood={
                        score == null
                          ? "unrated"
                          : score > 0
                            ? "positive"
                            : score < 0
                              ? "negative"
                              : "neutral"
                      }
                    />
                    {format(score, 2)}
                  </td>
                  <td>{format(nps(pool))}</td>
                  <td>
                    {existing.some(
                      (x) => !x.engagement || x.engagement === "unknown",
                    )
                      ? "—"
                      : pct(lost, existing.length)}
                  </td>
                  <td>{averageWtp(pool)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="fd-note">
        Selected trial, unweighted responses for this offer. Churn risk covers
        current customers who would leave or reduce use. Willingness to pay
        averages available estimates in one currency. A dash means insufficient
        data.
      </p>
    </>
  );
}

export default function Dashboard({
  run,
  path,
  children,
}: {
  run: Run;
  path: string;
  children: React.ReactNode;
}) {
  const data = run.data as Run["data"] & {
    baseline?: Baseline;
    themes?: Record<string, Clusters>;
    design: { automate?: boolean };
  };
  const { design, snapshot, records } = data;
  const sources = (data.audience_sources ?? []) as Dossier[];
  const [tab, choose] = useState(design.automate ? 5 : 0),
    [trial, repeat] = useState(0),
    [arm, pick] = useState(data.previous?.arm || run.analysis.winner || 1);
  const [saved, setBaseline] = useState<Baseline>(),
    [failed, fail] = useState(false);
  const baseline = data.baseline ?? saved;
  const [themes, save] = useState<Record<string, Clusters>>({}),
    [pending, wait] = useState(false),
    [issue, report] = useState("");
  const clusters = data.themes?.[arm] ?? themes[arm];
  const base = path + "/" + run.id;
  const id = useId();
  useEffect(() => {
    function play() {
      choose(5);
    }
    function results() {
      choose(3);
    }
    window.addEventListener("foresight-playbook", play);
    window.addEventListener("foresight-results", results);
    return () => {
      window.removeEventListener("foresight-playbook", play);
      window.removeEventListener("foresight-results", results);
    };
  }, []);
  useEffect(() => {
    if (data.baseline) return;
    let active = true;
    request<Baseline>(base + "/baseline")
      .then((v) => {
        if (active) setBaseline(v);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [base, data.baseline]);
  async function discover() {
    wait(true);
    report("");
    try {
      const result = await request<Clusters>(
        base + "/themes?arm=" + arm,
        "POST",
        {},
      );
      save((old) => ({ ...old, [arm]: result }));
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const people = design.groups.flatMap((group, g) =>
    Array.from({ length: group.size }, (_, i) => {
      const id = g + "." + i;
      return {
        id,
        group: g,
        profile: records[id],
        response: records[id + "." + trial + "." + arm],
      };
    }),
  );
  const replies = responses(people);
  const benchmarks = (
    <Benchmarks baseline={baseline} score={nps(replies)} failed={failed} />
  );
  const items = sources
    .flatMap((s) => s.items ?? [])
    .filter((x) => x.measure && x.amount != null);
  return (
    <section className="fd" aria-label="Market report">
      <div className="fd-head">
        <div>
          <small>
            SIMULATED MARKET · {design.behavior?.toUpperCase() ?? "PURCHASE"}
          </small>
          <h2>{sources.at(-1)?.query || snapshot.objective}</h2>
        </div>
        <span>
          {people.filter((p) => p.profile).length} profiles ·{" "}
          {design.groups.length} segments · {design.repeats} trial(s)
        </span>
      </div>
      <div className="fd-tabs" role="tablist" aria-label="Report sections">
        {sections.map((s, i) => (
          <button
            key={s}
            type="button"
            role="tab"
            id={id + "-t" + i}
            aria-selected={i === tab}
            tabIndex={i === tab ? 0 : -1}
            aria-controls={id + "-p" + i}
            onClick={() => choose(i)}
            onKeyDown={(e) => {
              const target = (
                {
                  ArrowLeft: (i + sections.length - 1) % sections.length,
                  ArrowRight: (i + 1) % sections.length,
                  Home: 0,
                  End: sections.length - 1,
                } as Record<string, number>
              )[e.key];
              if (target != null) {
                e.preventDefault();
                choose(target);
                document.getElementById(id + "-t" + target)?.focus();
              }
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {[1, 3, 4].includes(tab) && (
        <div className="fd-filters">
          <label>
            Offer
            <select
              value={arm}
              onChange={(e) => {
                pick(Number(e.target.value));
                report("");
              }}
              disabled={pending}
            >
              {snapshot.rows.map((r, i) => (
                <option key={i} value={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trial
            <select
              value={trial}
              onChange={(e) => repeat(Number(e.target.value))}
            >
              {run.analysis.rounds.map((_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {[
        <Company key="company" run={run} sources={sources} />,
        <div key="landscape">
          {benchmarks}
          <h3>Reported financials</h3>
          {items.length ? (
            items.map((v, i) => (
              <p key={i}>
                <Ref url={v.url}>
                  {v.issuer} · {v.measure}
                </Ref>{" "}
                · {money(v.amount, v.unit)} · {v.start} – {v.period}
              </p>
            ))
          ) : (
            <p>
              No reported company financials were frozen with this simulation.
            </p>
          )}
          <h3>Audience assumptions</h3>
          {design.groups.map((g) => (
            <p key={g.name}>
              <b>
                {g.name} · {g.weight}%
              </b>{" "}
              {g.brief}
            </p>
          ))}
        </div>,
        <People key="profiles" people={people} run={run} results={false} />,
        <People key="reactions" people={people} run={run} results />,
        <div key="analysis">
          <Risks run={run} people={people} />
          {benchmarks}
          <h3>Reaction themes · All trials</h3>
          {clusters ? (
            <>
              <p className="fd-note">
                {clusters.model} · {clusters.groups.length} themes ·
                Representative simulated comments
              </p>
              <div className="fd-grid">
                {clusters.groups.map((x, i) => (
                  <article key={i}>
                    <b>
                      {x.label || "Theme " + (i + 1)} · {x.keys.length}{" "}
                      reactions
                    </b>
                    <p>{x.quote}</p>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="fd-note">
                Group this offer’s simulated feedback using the configured
                embedding model. This sends excerpts to the provider and may
                incur charges.
              </p>
              <button
                className="secondary"
                disabled={pending || !replies.length}
                onClick={discover}
              >
                {pending ? "Grouping feedback…" : "Find themes"}
              </button>
              {issue && <p role="alert">{issue}</p>}
            </>
          )}
        </div>,
        <div key="playbook">
          <p className="fd-note">
            {data.model.name} · {data.attempts} simulation attempts ·{" "}
            {data.inference_seconds == null
              ? "Time unavailable"
              : format(data.inference_seconds) + " s inference"}{" "}
            ·{" "}
            {data.cost_usd == null
              ? "Cost unavailable"
              : "USD " +
                format(data.cost_usd, 6) +
                " reported for " +
                data.cost_count +
                " attempts, excluding other calls"}
          </p>
          {children}
        </div>,
      ].map((content, i) => (
        <div
          key={i}
          id={id + "-p" + i}
          role="tabpanel"
          aria-labelledby={id + "-t" + i}
          hidden={i !== tab}
        >
          {content}
        </div>
      ))}
    </section>
  );
}
