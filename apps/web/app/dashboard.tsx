"use client";
import { useState, useEffect, useId } from "react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import type { Run, Diagnostic } from "./market";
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
    identity?: Research["identity"];
    items?: Research["items"];
    sources: Array<{ id: number; url: string; excerpt?: string }>;
    captured: string;
  };
type Baseline = {
  economics?: {
    metric: string;
    value: number;
    currency: string;
    period: string;
    cadence: string | null;
    quote: string;
    source: string;
    url: string | null;
  }[];
  nps: number | null;
  behavior?: {
    metric: "churn" | "retention" | "conversion" | "renewal" | "acquisition";
    value: number;
    period: string;
    quote: string;
    source: string;
    url: string | null;
  }[];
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
function isWiki(item: { kind?: string; url: string }) {
  return (
    /wikipedia\.org/i.test(item.url) ||
    /company overview/i.test(item.kind || "")
  );
}
function isOfficial(item: { kind?: string; url: string }) {
  return sourceKind(item) === "Public page" && !isWiki(item);
}
function isNews(item: { kind?: string; url: string }) {
  return (
    sourceKind(item) === "News headline" || /news\.google\.com/i.test(item.url)
  );
}
function relevantNews(query: string, title: string) {
  const name = query.trim().toLocaleLowerCase();
  const text = title.toLocaleLowerCase();
  if (!name || !text.includes(name)) return false;
  const starts = text.startsWith(name);
  const near = text.slice(0, 56).includes(name);
  const business =
    /\b(revenue|profit|price|pricing|premium|subscription|churn|arpu|earnings|product|feature|plan|customer|lawsuit)\b/i.test(
      title,
    );
  const loose =
    /\b(streams?|song|album|hiring|career)\b/i.test(title) && !business;
  if (loose) return false;
  return starts || (near && business) || (near && title.length < 90);
}
function sourceKind(item: { kind?: string; url: string }) {
  if (item.kind) return item.kind;
  if (/wikipedia\.org/i.test(item.url)) return "Company overview · verify identity";
  if (/news\.google\.com/i.test(item.url)) return "News headline";
  return "Public page";
}
function intelItems(source: Dossier) {
  const rows = source.items?.length
    ? source.items
    : source.sources.map((row) => ({
        id: row.id,
        url: row.url,
        kind: sourceKind(row),
        excerpt: ("excerpt" in row ? String(row.excerpt || "") : "") as string,
        captured: source.captured,
      }));
  if (
    source.identity?.url &&
    !rows.some((item) => item.url === source.identity?.url)
  ) {
    return [
      {
        id: 0,
        url: source.identity.url,
        kind: "Company overview · verify identity",
        excerpt: source.identity.excerpt,
        captured: source.captured,
      },
      ...rows,
    ];
  }
  return rows;
}
function intelGaps(source: Dossier) {
  const items = intelItems(source);
  const wiki = !!source.identity?.url || items.some(isWiki);
  const official = items.some(isOfficial);
  const news = items.some(isNews);
  return [
    !wiki && "Wikipedia overview missing.",
    !official && "Official page missing.",
    !news && "Company news missing.",
  ].filter(Boolean) as string[];
}
function Company({ run, sources }: { run: Run; sources: Dossier[] }) {
  const { facts, design } = run.data;
  return (
    <>
      <div className="fd-intelHead">
        <div>
          <small>Offer under study</small>
          <p>{design.public_offer}</p>
        </div>
        <div className="fd-stats">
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
              <div key={key}>
                {key}
                <strong>{v}</strong>
              </div>
            ) : null,
          )}
        </div>
      </div>
      {!sources.length && (
        <p className="fd-note">No company research was attached to this run.</p>
      )}
      {sources.map((s) => {
        const items = intelItems(s);
        const wiki = items.filter(isWiki);
        const official = items.filter(isOfficial);
        const news = items.filter(
          (item) => isNews(item) && relevantNews(s.query, item.excerpt || ""),
        );
        const entries = Object.entries<Research["claims"]>(
          s.company_profile ?? {},
        ).filter(([, v]) => v?.length);
        const gaps = intelGaps(s);
        return (
          <section key={s.id} className="fd-intel">
            <div className="fd-title">
              <h3>{s.identity?.title || s.query}</h3>
              <span>{date(s.captured)}</span>
            </div>
            {(s.identity?.excerpt || wiki[0]?.excerpt) && (
              <article className="fd-sourceCard">
                <b>Wikipedia</b>
                <p>{s.identity?.excerpt || wiki[0]?.excerpt}</p>
                <Ref url={s.identity?.url || wiki[0]?.url}>Overview</Ref>
              </article>
            )}
            {official.length > 0 && (
              <div className="fd-grid">
                {official.map((item) => (
                  <article key={item.id}>
                    <b>Official page</b>
                    <p>{item.excerpt}</p>
                    <Ref url={item.url}>Source {item.id}</Ref>
                  </article>
                ))}
              </div>
            )}
            {news.length > 0 && (
              <div className="fd-news">
                <b>News</b>
                {news.map((item) => (
                  <p key={item.id}>
                    <Ref url={item.url}>{item.excerpt}</Ref>
                  </p>
                ))}
              </div>
            )}
            <div className="fd-grid">
              {(entries.length
                ? entries
                : [["Research extracts", s.claims ?? []] as const]
              ).map(([k, claims]) =>
                claims.length > 0 ? (
                  <article key={k}>
                    <b>{k.replaceAll("_", " ")}</b>
                    {claims
                      .filter(
                        (c) =>
                          k !== "nps" ||
                          /\b(nps|net promoter)\b/i.test(c.quote),
                      )
                      .map((c, i) => (
                      <p key={i}>
                        {c.quote}{" "}
                        <Ref
                          url={
                            items.find((x) => x.id === c.source)?.url ||
                            s.sources.find((x) => x.id === c.source)?.url
                          }
                        >
                          [{c.source}]
                        </Ref>
                      </p>
                    ))}
                  </article>
                ) : null,
              )}
            </div>
            {gaps.map((gap) => (
              <p key={gap} className="fd-note">
                {gap}
              </p>
            ))}
          </section>
        );
      })}
    </>
  );
}
function FilingIndicators({ items }: { items: Research["items"] }) {
  const filings = items.filter(
    (x) => x.kind === "SEC annual filing" && x.amount != null,
  );
  const [sales, prior] = filings.filter((x) => x.measure === "revenue");
  if (!sales?.amount || sales.amount <= 0) return null;
  const revenue = sales.amount;
  const matches = (x: Research["items"][number]) =>
    x.issuer === sales.issuer && x.unit === sales.unit;
  const margins = filings.filter(
    (x) =>
      matches(x) &&
      x.measure !== "revenue" &&
      x.period === sales.period &&
      x.start === sales.start,
  );
  const growth =
    prior?.amount && prior.amount > 0 && matches(prior)
      ? 100 * (revenue / prior.amount - 1)
      : null;
  return (
    <section>
      <p>
        <Ref url={sales.url}>{sales.issuer}</Ref> · Year ended {sales.period}
      </p>
      <div className="fd-stats">
        <div>
          Revenue<strong>{money(revenue, sales.unit)}</strong>
        </div>
        {growth != null && (
          <div>
            Year-over-year growth<strong>{format(growth, 2)}%</strong>
          </div>
        )}
        {margins.map((x) => (
          <div key={x.id}>
            <Ref url={x.url}>{x.measure} margin</Ref>
            <strong>{format((100 * x.amount!) / revenue, 2)}%</strong>
          </div>
        ))}
      </div>
      <p className="fd-note">
        Company-wide results. Margins divide each reported amount by revenue for
        the same fiscal period.
      </p>
    </section>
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

const groupColors = [
  "#3059dc",
  "#148677",
  "#a67315",
  "#8154b0",
  "#bd425a",
  "#397fa7",
  "#466648",
  "#9c5432",
  "#467cca",
  "#82546c",
  "#638a37",
  "#585f74",
];
function Composition({
  run,
  people,
  group,
  filter,
}: {
  run: Run;
  people: Person[];
  group: string;
  filter: (g: string) => void;
}) {
  const groups = run.data.design.groups;
  const profiled = people.filter((p) => p.profile);
  const selected = group ? groups[Number(group)] : null;
  const count = selected
    ? profiled.filter((p) => p.group === Number(group)).length
    : profiled.length;
  return (
    <div className="fd-composition">
      <div className="fd-ring">
        <svg viewBox="0 0 116 116" aria-hidden="true">
          {groups.map((g, i) => {
            const before = groups.slice(0, i).reduce((n, x) => n + x.weight, 0);
            const arc = g.weight - (groups.length > 1 ? 0.32 : 0);
            return (
              <circle
                key={g.name}
                cx={58}
                cy={58}
                r={48}
                fill="none"
                pathLength={100}
                transform="rotate(-90 58 58)"
                strokeDasharray={arc + " " + (100 - arc)}
                strokeDashoffset={-before}
                stroke={groupColors[i % groupColors.length]}
                strokeWidth={group === String(i) ? 17 : 12}
                opacity={group && group !== String(i) ? 0.23 : 1}
                onClick={() => filter(group === String(i) ? "" : String(i))}
              >
                <title>{g.name + " · " + g.weight + "%"}</title>
              </circle>
            );
          })}
        </svg>
        <span aria-live="polite">
          <strong>{count}</strong>
          {count === 1 ? "profile" : "profiles"}
        </span>
      </div>
      <div>
        {groups.map((g, i) => (
          <button
            key={g.name}
            type="button"
            className="fd-slice"
            aria-pressed={group === String(i)}
            onClick={() => filter(group === String(i) ? "" : String(i))}
          >
            <i style={{ background: groupColors[i % groupColors.length] }} />
            <span>{g.name}</span>
            <b>{g.weight}%</b>
            <span>
              {profiled.filter((p) => p.group === i).length} / {g.size}
            </span>
          </button>
        ))}
        {selected && <p className="fd-note">{selected.brief}</p>}
      </div>
    </div>
  );
}

function People({
  people,
  run,
  results,
  initialGroup = "",
  trial,
  arm,
}: {
  people: Person[];
  run: Run;
  results: boolean;
  initialGroup?: string;
  trial: number;
  arm: number;
}) {
  const [query, search] = useState(""),
    [group, filter] = useState(initialGroup),
    [mood, pick] = useState(""),
    [picked, choose] = useState("");
  const groups = run.data.design.groups;
  const selected = group
    ? people.filter((p) => String(p.group) === group)
    : people;
  const replies = responses(selected);
  const votes = moods.map((s) => ({
    s,
    n: replies.filter((r) => (r.sentiment ?? "unrated") === s).length,
  }));
  const visible = people.filter(
    (p) =>
      p.profile &&
      (!group || String(p.group) === group) &&
      (!results ||
        !mood ||
        (p.response && (p.response.sentiment ?? "unrated") === mood)) &&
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
          <div className="fd-title">
            <h3>Market pulse</h3>
            <span>
              {group ? groups[Number(group)].name : "All segments"} ·{" "}
              {replies.length} responses
            </span>
          </div>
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
            {replies.length} of {selected.length} simulated responses. Select a
            sentiment to filter the reactions below. Growth includes joining,
            returning or increasing use. Risk includes leaving or reducing use.
          </p>
        </>
      ) : (
        <>
          <h3>Audience composition</h3>
          <p className="fd-note">
            Profiles are fictional. Select a segment to explore its customers.
            The chart shows assumed market weights. Counts show generated versus
            planned profiles.
          </p>
          <Composition
            people={people}
            run={run}
            group={group}
            filter={filter}
          />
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
      {(group || query || mood) && (
        <button
          type="button"
          className="fd-link"
          onClick={() => {
            filter("");
            pick("");
            search("");
            more(12);
          }}
        >
          Clear filters
        </button>
      )}
      {!visible.length && <p>No generated profiles match these filters.</p>}
      <div className="fd-people">
        <div className="fd-roster">
          {visible.slice(0, limit).map(({ profile: p, group: g, id, response: r }) => (
            <button
              key={id}
              type="button"
              className="fd-person"
              aria-pressed={(picked || visible[0]?.id) === id}
              onClick={() => choose(id)}
            >
              <span className="fd-personCard">
                <span>
                  <strong>{p?.name || "Profile " + id}</strong> · {groups[g].name}
                </span>
                <span className="fd-note">
                  {[p?.age_band, p?.location, p?.relationship]
                    .filter(Boolean)
                    .join(" · ") || "Profile details pending"}
                </span>
                {results && r?.reason && <blockquote>{r.reason}</blockquote>}
              </span>
              {results ? (
                <span>
                  <i data-mood={r?.sentiment ?? "unrated"} />
                  {r?.sentiment ?? "unrated"} · {r?.choice ?? "No response"}
                </span>
              ) : (
                <span>{p?.relationship}</span>
              )}
            </button>
          ))}
        </div>
        {(() => {
          const current = visible.find((person) => person.id === picked) ?? visible[0];
          if (!current?.profile) return null;
          const { profile: p, id, response: r } = current;
          return (
            <aside className="fd-inspect" aria-label="Selected profile">
              <strong>{p.name || "Profile " + id}</strong>
              {results && r && (
                <>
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
                Profile {id} · Market {p.location || "unknown"} · Age band{" "}
                {p.age_band || "unknown"} · Group typical annual income{" "}
                {money(p.annual_income, p.income_currency)}
              </p>
              <p>
                {p.goal} · {p.constraint}
              </p>
              <p>
                {p.habits} {p.pain_point}
              </p>
              <p>Alternative · {p.alternative}</p>
              {p.current_provider && (
                <p>Current provider · {p.current_provider}</p>
              )}
              {results && r?.passage && (
                <p className="fd-note">Cited offer detail · {r.passage}</p>
              )}
              <div className="fd-replay">
                <b>Same profile across offers · Trial {trial + 1}</b>
              {run.data.snapshot.rows.map((offer, a) => {
                const answer: RecordEntry | undefined =
                  run.data.records[[id, trial, a].join(".")];
                return (
                  <div
                    key={a}
                    className={a === arm && results ? "fd-current" : ""}
                  >
                    <strong>{offer.name}</strong>
                    <span>
                      {answer?.choice ?? "Missing"} ·{" "}
                      {money(answer?.willingness_to_pay, answer?.wtp_currency)}{" "}
                      WTP
                    </span>
                    <span>{answer?.reason}</span>
                  </div>
                );
              })}
              </div>
            </aside>
          );
        })()}
      </div>
      {visible.length > limit && (
        <button onClick={() => more(limit + 12)}>
          Show more profiles <ChevronRight />
        </button>
      )}
    </>
  );
}
function Risks({
  run,
  people,
  inspect,
}: {
  run: Run;
  people: Person[];
  inspect: (group: number) => void;
}) {
  return (
    <>
      <h3>Segment risk matrix</h3>
      <div className="resultTable fd-risk" tabIndex={0}>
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
                  <th>
                    <button
                      type="button"
                      className="fd-link"
                      onClick={() => inspect(g)}
                    >
                      {group.name}
                      <ChevronRight size={14} />
                    </button>
                    <span className="fd-weight">{group.weight}% assumed</span>
                  </th>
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
        Select a segment to read its reactions. Selected trial, unweighted
        responses for this offer. Churn risk covers current customers who would
        leave or reduce use. Willingness to pay averages available estimates in
        one currency. A dash means insufficient data.
      </p>
    </>
  );
}

type SegmentRisk = {
  group: number;
  name: string;
  buy: number;
  nps: number | null;
  flight: number;
  risk: string;
};
type Indicator = Record<string, number | string | null> & {
  segment_risk?: SegmentRisk[];
};
const scorecard = [
  ["weighted", "Weighted intent", "%"],
  ["recommendation", "Simulated NPS", ""],
  ["sentimentMean", "Mean sentiment", ""],
  ["polarization", "Sentiment spread", ""],
  ["bimodal", "Bimodal sentiment", ""],
  ["adopt", "Adopt", "%"],
  ["increase", "Increase", "%"],
  ["maintain", "Maintain", "%"],
  ["decrease", "Decrease", "%"],
  ["abandon", "Abandon", "%"],
  ["segmentAtRisk", "High-risk segments", ""],
  ["churnRisk", "Existing customer risk", "%"],
  ["acquisition", "Prospective joins", "%"],
  ["winBack", "Former returns", "%"],
  ["loyaltyParadox", "Unhappy but staying", "%"],
  ["growth", "Growing", "%"],
  ["steady", "Steady", "%"],
  ["flight", "At risk", "%"],
  ["netGrowth", "Net growth", " pp"],
  ["incomeCorrelation", "Income correlation", ""],
  ["revenueSentiment", "Revenue-weighted sentiment", ""],
  ["meanWtp", "Mean willingness to pay", ""],
  ["wtpCoverage", "Price estimate coverage", "%"],
] as const;
function Metrics({ base, run, arm }: { base: string; run: Run; arm: number }) {
  const [rows, save] = useState<Indicator[]>(),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    request<Indicator[]>(base + "/indicators")
      .then((data) => {
        if (active) save(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [base]);
  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p>Reading matched responses…</p>;
  const current = rows[arm],
    reference = rows[0];
  const value = (row: Indicator, k: string, s: string) =>
    k === "bimodal"
      ? row[k] == null
        ? "—"
        : row[k]
          ? "Yes"
          : "No"
      : typeof row[k] !== "number"
        ? "—"
        : k === "meanWtp"
          ? money(row[k] as number, String(row.wtpCurrency ?? ""))
          : format(row[k] as number, 3) + s;
  const segments = current.segment_risk ?? [];
  return (
    <>
      <h3>Matched indicators · All trials</h3>
      <p className="fd-note">
        Every row uses profiles that responded to every offer in that trial. The
        baseline is simulated. A dash marks missing evidence. Price estimates
        use the stated currency and period.
      </p>
      <div className="fd-measures">
        {scorecard.map(([key, label, suffix]) => (
          <article key={key}>
            <span>{label}</span>
            <strong>{value(current, key, suffix)}</strong>
            {key === "recommendation" && (
              <small>
                {current.ratingResponses} of {current.matched} rated
                {typeof current.ratedSubsetNps === "number" &&
                  " · Rated subset only " + format(current.ratedSubsetNps, 2)}
              </small>
            )}
            {arm > 0 && (
              <small>Baseline · {value(reference, key, suffix)}</small>
            )}
          </article>
        ))}
      </div>
      <p className="fd-note">
        {run.data.snapshot.rows[arm].name} · {current.matched} matched responses
        · {current.coverage}% coverage. Net growth subtracts the at-risk share
        from growing engagement. Risk includes reduction and departure.
        {typeof current.segmentRisk === "string" &&
          " Segment risk · " + current.segmentRisk + "."}
      </p>
      {segments.length > 0 && (
        <div className="fd-segments">
          <h3>Segment risk</h3>
          {segments.map((segment) => (
            <p key={segment.group}>
              <b>
                {segment.name} · {segment.risk}
              </b>{" "}
              Buy {format(segment.buy)}% · NPS {format(segment.nps)} · Flight{" "}
              {format(segment.flight)}%
            </p>
          ))}
        </div>
      )}
    </>
  );
}
function Interpretation({ base, run }: { base: string; run: Run }) {
  const [report, set] = useState<Diagnostic | undefined>(run.data.diagnostic),
    [pending, wait] = useState(false),
    [message, warn] = useState("");
  async function generate() {
    wait(true);
    warn("");
    try {
      set(await request<Diagnostic>(base + "/diagnostic", "POST", {}));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (!report)
    return run.state === "complete" ? (
      <section>
        <p>
          Send aggregate results, offer terms and available simulated themes to
          the analysis provider. One model call.
        </p>
        <button type="button" disabled={pending} onClick={generate}>
          {pending ? "Preparing diagnosis…" : "Generate diagnosis"}
        </button>
        {message && <p role="alert">{message}</p>}
      </section>
    ) : null;
  return (
    <section>
      <h3>Diagnostic report · All offers</h3>
      <p>{report.summary}</p>
      <div className="fd-grid">
        {[
          ["Risks", report.risks],
          ["Opportunities", report.opportunities],
        ].map(([label, items]) => (
          <article key={String(label)}>
            <b>{String(label)}</b>
            {(items as string[]).map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </article>
        ))}
      </div>
      <p className="fd-note">
        {report.uncertainty} · {report.model}
      </p>
    </section>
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
  const [selection, showSegment] = useState({ group: "", revision: 0 });
  const [tab, choose] = useState(0),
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
  const previous = data.previous;
  const changed = previous
    ? Object.entries(previous.choices).filter(([key, choice]) => {
        const response = records[key + "." + previous.arm];
        return response && response.choice !== choice;
      }).length
    : 0;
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
      {data.advice?.recommendation && (
        <button
          type="button"
          className="fd-verdict"
          data-verdict={data.advice.recommendation}
          onClick={() => choose(5)}
        >
          <span>Strategic verdict</span>
          <strong>
            {data.advice.recommendation === "Proceed"
              ? "Proceed to validation"
              : data.advice.recommendation}
          </strong>
          <span>
            View playbook <ChevronRight size={16} />
          </span>
        </button>
      )}
      {run.analysis.rounds[0]?.shares && (
        <div className="fd-stats fd-kpis">
          {snapshot.rows.map((row, i) => (
            <div key={row.name}>
              {row.name}
              <strong>{format(run.analysis.rounds[trial]?.shares?.[i])}%</strong>
              <small>Matched intent · trial {trial + 1}</small>
            </div>
          ))}
          <div>
            Coverage
            <strong>
              {run.analysis.rounds[trial]?.matched ?? 0}/
              {run.analysis.profiles}
            </strong>
            <small>{run.analysis.verdict}</small>
          </div>
        </div>
      )}
      {previous && (
        <section className="fd-compare" aria-label="Revision comparison">
          <b>Same profiles, revised offer</b>
          <p>
            Revision {previous.iteration} kept this audience fixed. Only the
            proposed offer changed, so the earlier verdict can be compared with
            the new one.
          </p>
          {run.analysis.rounds.map((round, i) => {
            const before = previous.shares[i];
            const after = round.shares?.[previous.arm];
            return (
              <p key={i}>
                Trial {i + 1} · {before}% →{" "}
                {after == null
                  ? "Pending"
                  : after + "% (" + (after - before).toFixed(2) + " pp)"}
              </p>
            );
          })}
          <p>
            {changed} recorded choice{changed === 1 ? "" : "s"} changed.
          </p>
        </section>
      )}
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
      {[1, 2, 3, 4].includes(tab) && (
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
          <h3>Reported customer behavior</h3>
          {baseline?.behavior?.length ? (
            <div className="fd-grid">
              {baseline.behavior.map((x, i) => (
                <article key={i}>
                  <b>
                    {x.metric} · {x.period}
                  </b>
                  <strong>{format(x.value, 2)}%</strong>
                  <p>{x.quote}</p>
                  <Ref url={x.url}>{x.source}</Ref>
                </article>
              ))}
            </div>
          ) : (
            <p className="fd-note">
              No attributable, dated behavioral benchmarks were captured.
              Include a source naming the company, metric, period and rate.
            </p>
          )}
          <h3>Reported financials</h3>
          {sources.map((s) => (
            <FilingIndicators key={s.id} items={s.items ?? []} />
          ))}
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
          <h3>Reported economics</h3>
          {baseline?.economics?.length ? (
            <div className="fd-grid">
              {baseline.economics.map((x, i) => (
                <article key={i}>
                  <b>
                    {[x.metric, x.cadence, x.period]
                      .filter(Boolean)
                      .join(" · ")}
                  </b>
                  <strong>{money(x.value, x.currency)}</strong>
                  <p>{x.quote}</p>
                  <Ref url={x.url}>{x.source}</Ref>
                </article>
              ))}
            </div>
          ) : (
            <p className="fd-note">
              No dated company amounts with explicit currency were found.
              Include a source reporting average revenue per user, acquisition
              cost or unit cost.
            </p>
          )}
          <p className="fd-note">
            Check product scope, currency and period before comparing. These
            amounts never replace the costs you entered for the offer.
          </p>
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
        <People
          key="profiles"
          people={people}
          run={run}
          results={false}
          trial={trial}
          arm={arm}
        />,
        <People
          key={"reactions" + selection.revision}
          people={people}
          run={run}
          results
          initialGroup={selection.group}
          trial={trial}
          arm={arm}
        />,
        <div key="analysis">
          <Interpretation run={run} base={base} />
          {tab === 4 && <Metrics base={base} run={run} arm={arm} />}
          <Risks
            run={run}
            people={people}
            inspect={(g) => {
              showSegment((prev) => ({
                group: String(g),
                revision: prev.revision + 1,
              }));
              choose(3);
              document.getElementById(id + "-t3")?.focus();
            }}
          />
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
                Group this offer’s simulated feedback by wording or embeddings.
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
