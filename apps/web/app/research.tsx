import { useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Globe,
  Newspaper,
  Search,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { date } from "./model";
import {
  DeltaBadge,
  LiftCard,
  MiniMeter,
  NumberTicker,
  StaggerGrid,
  StatusPill,
} from "./motion-ui";

type Segment = { name: string; brief: string; weight: number; source: number };
export type Research = {
  customer_mix?: {
    quote: string;
    source: number;
    evidence: {
      source: string;
      period: string;
      currency: string | null;
      bands: {
        group: null;
        age_band: string;
        location: string | null;
        count: number;
        income: number | null;
        revenue: number | null;
      }[];
    };
  } | null;
  benchmarks?: {
    nps: number | null;
    note: string;
    candidates: { source: string; quote: string; url: string | null }[];
    behavior: {
      metric: string;
      value: number;
      period: string;
      source: string;
      url: string | null;
      quote: string;
    }[];
  };
  execution?: {
    seconds: number;
    calls: number;
    cost_count: number;
    cost_usd: number;
  };
  industry?: {
    sector: string;
    source: number;
    quote: string;
    purchase_cycle: string | null;
    decision_factors: string | null;
    barriers: string | null;
  } | null;
  items: {
    id: number;
    kind: string;
    measure?: string;
    amount?: number;
    unit?: string;
    issuer?: string;
    period?: string;
    start?: string;
    url: string;
    excerpt: string;
    published?: string;
    captured: string;
  }[];
  claims: { topic: string; quote: string; source: number }[];
  segments: Segment[];
  gaps: string[];
  country: string;
  identity?: {
    title: string;
    url: string;
    excerpt: string;
    alternates: string[];
  } | null;
};

export function Discovery({
  start,
  compact = false,
}: {
  start: (body: object) => void;
  compact?: boolean;
}) {
  const [query, set] = useState(""),
    [url, link] = useState(""),
    [country, region] = useState("");
  const [industry, sector] = useState("");
  const [ticker, symbol] = useState("");
  const [web, W] = useState(false);
  const [news, N] = useState(true),
    [store, S] = useState(false),
    [brave, B] = useState(false),
    [demographics, D] = useState(false);
  const sources = [
    {
      title: "Live web search",
      on: web,
      toggle: W,
      icon: Globe,
      tone: "cobalt" as const,
      sub: "Live web synthesis",
    },
    {
      title: "Google News",
      on: news,
      toggle: N,
      icon: Newspaper,
      tone: "emerald" as const,
      sub: "Public headlines",
    },
    {
      title: "App Store",
      on: store,
      toggle: S,
      icon: Smartphone,
      tone: "sky" as const,
      sub: "Requires country code",
    },
    {
      title: "World Bank age and income distributions",
      on: demographics,
      toggle: D,
      icon: BarChart3,
      tone: "violet" as const,
      sub: "Requires country code",
    },
    {
      title: "Brave Search",
      on: brave,
      toggle: B,
      icon: Search,
      tone: "amber" as const,
      sub: "Server key required",
    },
  ];
  const needsCountry = (store || demographics) && country.length !== 2;
  return (
    <LiftCard accent="sky" padding="md">
      <details open={!compact} style={{ margin: 0 }}>
        <summary
          style={{
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 15.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            listStyle: "none",
          }}
        >
          <span className="fs-row">
            <span
              className="fs-pill"
              data-tone="sky"
              style={{ padding: 7, borderRadius: 10 }}
              aria-hidden="true"
            >
              <Search size={15} />
            </span>
            <span>Research a company or market</span>
          </span>
          <StatusPill tone="sky">
            {(() => {
              const count = sources.filter((s) => s.on).length;
              return `${count} ${count === 1 ? "source" : "sources"} selected`;
            })()}
          </StatusPill>
        </summary>

        <div className="fs-stack" style={{ gap: 14, marginTop: 16 }}>
          <label>
            Public company name or product category
            <input
              value={query}
              maxLength={400}
              placeholder="e.g., Public company name or product category"
              onChange={(e) => set(e.target.value)}
            />
          </label>

          <div className="fs-grid fs-grid-2" style={{ alignItems: "end" }}>
            <label>
              Product or pricing page (optional)
              <input
                type="url"
                placeholder="https://example.com/pricing"
                value={url}
                onChange={(e) => link(e.target.value)}
              />
            </label>
            <label>
              Country code (optional)
              <input
                maxLength={2}
                placeholder="US"
                value={country}
                onChange={(e) =>
                  region(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                }
              />
            </label>
            <label>
              Industry or buying context (optional)
              <input
                maxLength={100}
                placeholder="e.g., DTC subscription"
                value={industry}
                onChange={(e) => sector(e.target.value)}
              />
            </label>
            <label>
              US ticker for SEC filings (optional)
              <input
                placeholder="e.g., AAPL"
                value={ticker}
                maxLength={12}
                onChange={(e) =>
                  symbol(e.target.value.toUpperCase().replace(/[^A-Z0-9.-]/g, ""))
                }
              />
            </label>
          </div>

          <div className="fs-stack" style={{ gap: 8 }}>
            <span className="fs-kpi-label">Evidence connectors</span>
            <div className="fs-grid fs-grid-auto" style={{ gap: 10 }}>
              {sources.map(({ title, on, toggle, icon: Icon, tone, sub }) => (
                <label
                  key={title}
                  className="fs-card-flat"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    margin: 0,
                    padding: "11px 13px",
                    cursor: "pointer",
                    borderColor: on ? `var(--${tone === "cobalt" ? "accent" : tone}-line)` : "var(--line)",
                    background: on ? `var(--${tone === "cobalt" ? "accent" : tone}-wash)` : "var(--surface-subtle)",
                    transition: "background 0.14s, border-color 0.14s",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => toggle(e.target.checked)}
                    style={{ width: 17, height: 17, flex: "none", margin: "2px 0 0", accentColor: "var(--accent)" }}
                  />
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span className="fs-row" style={{ gap: 6, fontWeight: 600, fontSize: 13, color: "var(--ink)" }}>
                      <Icon size={14} aria-hidden="true" />
                      <span>{title}</span>
                    </span>
                    <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                      {sub}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="fs-callout" data-tone={needsCountry ? "amber" : "cobalt"}>
            <span>
              Company lookup uses Wikipedia and eligible SEC filings. Search
              terms and country go to selected services. The configured model
              reviews public excerpts. App Store and World Bank need a
              two-letter country code.
            </span>
          </div>

          <div className="fs-between fs-wrap">
            <span className="hint" style={{ margin: 0 }}>
              {needsCountry
                ? "Enter a 2-letter country code for App Store or World Bank."
                : "Results attach as citable sources in this project."}
            </span>
            <button
              type="button"
              className="secondary"
              disabled={!query.trim() || needsCountry || country.length === 1}
              onClick={() =>
                start({
                  web,
                  ticker,
                  industry,
                  company: true,
                  query: query.trim(),
                  url: url.trim(),
                  country,
                  news,
                  store,
                  brave,
                  demographics,
                })
              }
            >
              <Search size={15} />
              Find evidence
            </button>
          </div>
        </div>
      </details>
    </LiftCard>
  );
}

function Benchmarks({ data }: { data: Research }) {
  const facts = data.items.filter(
    (x) => x.measure && typeof x.amount === "number",
  );
  const sales = facts.filter((x) => x.measure === "revenue");
  const current = sales[0],
    prior = sales[1];
  if (!current?.amount) return null;
  const pctNum = (amount: number, base: number) => (100 * amount) / base;
  const margins = facts.filter(
    (x) =>
      x.measure !== "revenue" &&
      x.period === current.period &&
      x.start === current.start &&
      x.issuer === current.issuer,
  );
  return (
    <section className="fs-stack" style={{ gap: 10 }}>
      <div className="fs-between fs-wrap">
        <h3 style={{ margin: 0, fontSize: 14.5 }}>
          Company benchmarks · {current.period}
        </h3>
        <StatusPill tone="cobalt">SEC Filing</StatusPill>
      </div>
      <div className="fs-grid fs-grid-auto" style={{ gap: 12 }}>
        {prior?.amount && prior.amount > 0 && (
          <div className="fs-card-flat">
            <span className="fs-kpi-label">Annual revenue growth</span>
            <div className="fs-kpi-row">
              <strong className="fs-kpi-value">
                <NumberTicker
                  value={pctNum(current.amount - prior.amount, prior.amount)}
                  decimals={2}
                  suffix="%"
                  sign
                />
              </strong>
              <DeltaBadge
                value={pctNum(current.amount - prior.amount, prior.amount)}
                unit="%"
                decimals={1}
              />
            </div>
            <span className="fs-kpi-sub">
              Sources [{current.id}, {prior.id}]
            </span>
          </div>
        )}
        {margins.map((x) => {
          const val = pctNum(x.amount!, current.amount!);
          return (
            <div className="fs-card-flat" key={x.id}>
              <span className="fs-kpi-label" style={{ textTransform: "capitalize" }}>
                {x.measure} margin
              </span>
              <div className="fs-kpi-row">
                <strong className="fs-kpi-value">
                  <NumberTicker value={val} decimals={2} suffix="%" />
                </strong>
                <StatusPill tone={val >= 0 ? "positive" : "rose"}>
                  [{x.id}, {current.id}]
                </StatusPill>
              </div>
              <MiniMeter
                value={Math.max(0, Math.min(100, val))}
                max={100}
                tone={val >= 0 ? "positive" : "rose"}
                height={6}
              />
            </div>
          );
        })}
      </div>
      <p className="hint" style={{ margin: 0 }}>
        Annual filing figures are company-wide. Compare product results
        separately.
      </p>
    </section>
  );
}

export function Findings({ data }: { data: Research }) {
  const claimCols = data.claims.length >= 2 ? 2 : 2;
  const segCols =
    data.segments.length >= 3 && data.segments.length % 3 === 0 ? 3 : 2;
  const financialItems = data.items.filter((x) => x.measure);
  return (
    <LiftCard accent="cobalt" padding="md">
      <div className="fs-card-head fs-wrap">
        <div className="fs-row">
          <span
            className="fs-pill"
            data-tone="cobalt"
            style={{ padding: 7, borderRadius: 10 }}
            aria-hidden="true"
          >
            <Sparkles size={15} />
          </span>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Research notes</h3>
            <p className="hint" style={{ margin: "2px 0 0" }}>
              {data.items.length} retrieved sources · {data.claims.length} claims ·{" "}
              {data.segments.length} proposed segments
            </p>
          </div>
        </div>
        {data.execution && (
          <div className="fs-row fs-wrap" style={{ gap: 6 }}>
            <StatusPill tone="neutral">
              {data.execution.seconds.toFixed(1)}s
            </StatusPill>
            <StatusPill tone="cobalt">
              {data.execution.calls} model calls
            </StatusPill>
            <StatusPill tone={data.execution.cost_count ? "positive" : "neutral"}>
              {data.execution.cost_count
                ? "USD " +
                  data.execution.cost_usd.toFixed(6) +
                  " (" +
                  data.execution.cost_count +
                  ")"
                : "No charges reported"}
            </StatusPill>
          </div>
        )}
      </div>

      <div className="fs-stack" style={{ gap: 16 }}>
        {data.identity && (
          <article
            className="fs-card-flat fs-stack"
            style={{ gap: 8, borderColor: "var(--emerald-line)", background: "var(--emerald-wash)" }}
          >
            <div className="fs-between fs-wrap" style={{ gap: 8 }}>
              <strong style={{ color: "var(--ink)", fontSize: 14.5 }}>
                Resolved company · {data.identity.title}
              </strong>
              <StatusPill tone="positive" dot>
                Verified match
              </StatusPill>
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>{data.identity.excerpt}</p>
            <a
              href={data.identity.url}
              target="_blank"
              rel="noreferrer"
              className="fs-row"
              style={{ gap: 5, fontSize: 12.5, fontWeight: 600, width: "fit-content" }}
            >
              Company overview <ExternalLink size={13} />
            </a>
            {data.identity.alternates.length > 0 && (
              <div className="fs-callout" data-tone="amber">
                <span>
                  Other matches: {data.identity.alternates.join(", ")}. Confirm
                  the official page if this is the wrong company.
                </span>
              </div>
            )}
          </article>
        )}
        {data.benchmarks && (
          <details className="fs-card-flat" style={{ padding: "12px 14px" }}>
            <summary
              style={{
                cursor: "pointer",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span>
                Reported NPS · {data.benchmarks.nps ?? "Unavailable"}
              </span>
              <StatusPill tone="violet">
                {data.benchmarks.behavior.length} behavior observations
              </StatusPill>
            </summary>
            <div className="fs-stack" style={{ gap: 8, marginTop: 10 }}>
              <p className="hint" style={{ margin: 0 }}>
                {data.benchmarks.note}
              </p>
              {[...data.benchmarks.candidates, ...data.benchmarks.behavior].map(
                (x, i) => (
                  <div
                    key={i}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      fontSize: 13,
                    }}
                  >
                    <span>{x.quote}</span>{" "}
                    <span className="hint">
                      ·{" "}
                      {x.url ? (
                        <a href={x.url} target="_blank" rel="noreferrer">
                          {x.source}
                        </a>
                      ) : (
                        x.source
                      )}
                    </span>
                  </div>
                ),
              )}
            </div>
          </details>
        )}

        {data.industry && (
          <article className="fs-card-flat" style={{ borderColor: "var(--accent-line)" }}>
            <div className="fs-between fs-wrap" style={{ marginBottom: 6 }}>
              <strong style={{ color: "var(--ink)" }}>{data.industry.sector}</strong>
              <StatusPill tone="cobalt">Source [{data.industry.source}]</StatusPill>
            </div>
            <p style={{ fontSize: 13.5, marginBottom: 8 }}>{data.industry.quote}</p>
            <div className="fs-grid fs-grid-3" style={{ gap: 10 }}>
              <div>
                <span className="fs-kpi-label">Purchase cycle</span>
                <p style={{ fontSize: 13, margin: "3px 0 0" }}>
                  {data.industry.purchase_cycle?.trim() || "unknown"}
                </p>
              </div>
              <div>
                <span className="fs-kpi-label">Decision factors</span>
                <p style={{ fontSize: 13, margin: "3px 0 0" }}>
                  {data.industry.decision_factors?.trim() || "unknown"}
                </p>
              </div>
              <div>
                <span className="fs-kpi-label">Barriers</span>
                <p style={{ fontSize: 13, margin: "3px 0 0" }}>
                  {data.industry.barriers?.trim() || "unknown"}
                </p>
              </div>
            </div>
          </article>
        )}

        {data.customer_mix && (
          <section className="fs-stack" style={{ gap: 10 }}>
            <div className="fs-between fs-wrap">
              <h3 style={{ margin: 0, fontSize: 14.5 }}>
                Reported customer mix · {data.customer_mix.evidence.period}
              </h3>
              <StatusPill tone="violet">Source [{data.customer_mix.source}]</StatusPill>
            </div>
            <div className="fs-table-wrap">
              <table className="fs-table">
                <thead>
                  <tr>
                    <th>Band / Location</th>
                    <th className="num">Share</th>
                    <th className="num">Annual income</th>
                    <th className="num">Revenue / customer</th>
                  </tr>
                </thead>
                <tbody>
                  {data.customer_mix.evidence.bands.map((band, i) => {
                    const sharePct = band.count / 100;
                    return (
                      <tr key={i}>
                        <td>
                          <strong>
                            {[band.age_band, band.location]
                              .filter(Boolean)
                              .join(" · ") || "Overall"}
                          </strong>
                        </td>
                        <td className="num">
                          <span className="fs-row" style={{ justifyContent: "flex-end", gap: 8 }}>
                            <MiniMeter value={sharePct} max={100} tone="violet" width={64} height={6} />
                            <span>{sharePct}%</span>
                          </span>
                        </td>
                        <td className="num">
                          {band.income != null
                            ? `${data.customer_mix?.evidence.currency ?? ""} ${band.income.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="num">
                          {band.revenue != null
                            ? `${data.customer_mix?.evidence.currency ?? ""} ${band.revenue.toLocaleString()}`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ margin: 0 }}>
              Quick purchase and retention studies sample these shares across
              the entire audience. Behavioral group weights remain separate
              assumptions.
            </p>
            <details className="fs-card-flat" style={{ padding: "10px 12px" }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                Source excerpt [{data.customer_mix.source}]
              </summary>
              <p style={{ margin: "6px 0 0", fontSize: 13 }}>
                {data.customer_mix.quote}
              </p>
            </details>
          </section>
        )}

        <Benchmarks data={data} />

        {financialItems.length > 0 && (
          <section className="fs-stack" style={{ gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 14.5 }}>Reported financials</h3>
            <div className="fs-table-wrap">
              <table className="fs-table">
                <thead>
                  <tr>
                    <th>Issuer · Measure</th>
                    <th className="num">Amount</th>
                    <th>Period</th>
                  </tr>
                </thead>
                <tbody>
                  {financialItems.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <a
                          href={x.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontWeight: 600 }}
                        >
                          {x.issuer} · {x.measure}
                        </a>
                      </td>
                      <td className="num">
                        {x.unit} {x.amount?.toLocaleString()}
                      </td>
                      <td>
                        {x.start} – {x.period}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {data.gaps.length > 0 && (
          <div className="fs-stack" style={{ gap: 8 }}>
            {data.gaps.map((x, i) => (
              <div className="fs-callout" data-tone="amber" key={i}>
                <span>{x}</span>
              </div>
            ))}
          </div>
        )}

        {data.claims.length > 0 && (
          <StaggerGrid cols={claimCols} gap="sm">
            {data.claims.map((c, i) => (
              <div key={i} className="fs-card-flat" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                  <StatusPill tone="cobalt">{c.topic}</StatusPill>
                  <StatusPill tone="neutral">[{c.source}]</StatusPill>
                </div>
                <p style={{ fontSize: 13, margin: 0 }}>{c.quote}</p>
              </div>
            ))}
          </StaggerGrid>
        )}

        {data.items.length > 0 && (
          <details className="fs-card-flat" style={{ padding: "12px 14px" }}>
            <summary
              style={{
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span>Collected sources · {data.items.length}</span>
              <StatusPill tone="neutral">{data.items.length}</StatusPill>
            </summary>
            <div className="fs-stack" style={{ gap: 8, marginTop: 12 }}>
              {data.items.map((x) => (
                <details
                  key={x.id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                  }}
                >
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span>
                      [{x.id}] {x.kind}
                    </span>
                    <StatusPill tone="neutral">
                      {x.published || date(x.captured)}
                    </StatusPill>
                  </summary>
                  <p style={{ margin: "8px 0", fontSize: 13 }}>{x.excerpt}</p>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={x.url}
                    className="fs-row"
                    style={{ gap: 5, fontSize: 12.5, fontWeight: 600 }}
                  >
                    Original source <ExternalLink size={13} />
                  </a>
                </details>
              ))}
            </div>
          </details>
        )}

        {data.segments.length > 0 && (
          <section className="fs-stack" style={{ gap: 10 }}>
            <div className="fs-between fs-wrap">
              <div>
                <h3 style={{ margin: 0, fontSize: 14.5 }}>Proposed audience</h3>
                <p className="hint" style={{ margin: "2px 0 0" }}>
                  Weights are model assumptions. Country age shares describe the
                  national population only.
                </p>
              </div>
              <StatusPill tone="positive">
                {data.segments.length} segments
              </StatusPill>
            </div>
            <StaggerGrid cols={segCols} gap="sm">
              {data.segments.map((g) => (
                <div
                  key={g.name}
                  className="fs-card-flat"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    borderColor: "var(--emerald-line)",
                  }}
                >
                  <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                    <strong style={{ color: "var(--ink)", fontSize: 13.5 }}>
                      {g.name}
                    </strong>
                    <StatusPill tone="positive">{g.weight}%</StatusPill>
                  </div>
                  <MiniMeter value={g.weight} max={100} tone="positive" height={6} />
                  <p style={{ fontSize: 12.5, margin: 0, color: "var(--ink-2)", flex: 1 }}>
                    {g.brief}
                  </p>
                  <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                    Source [{g.source}]
                  </span>
                </div>
              ))}
            </StaggerGrid>
          </section>
        )}
      </div>
    </LiftCard>
  );
}

export function Allocation({
  data,
  apply,
}: {
  data: Research;
  apply: (
    groups: { name: string; brief: string; size: string; weight: string }[],
  ) => void;
}) {
  const [size, set] = useState("");
  const n = Number(size),
    groups = data.segments;
  const valid = Number.isInteger(n) && n >= groups.length && n <= 100;
  const sizes = groups.map((g) =>
    Math.max(1, Math.floor((n * g.weight) / 100)),
  );
  if (valid) {
    let diff = n - sizes.reduce((s, x) => s + x, 0);
    while (diff) {
      const direction = Math.sign(diff);
      const scores = groups.map((g, i) =>
        direction < 0 && sizes[i] === 1
          ? -Infinity
          : direction * ((n * g.weight) / 100 - sizes[i]),
      );
      sizes[scores.indexOf(Math.max(...scores))] += direction;
      diff -= direction;
    }
  }
  const cols = groups.length >= 3 && groups.length % 3 === 0 ? 3 : 2;
  return (
    <LiftCard accent="emerald" padding="md">
      <div className="fs-card-head fs-wrap">
        <div className="fs-row">
          <span
            className="fs-pill"
            data-tone="positive"
            style={{ padding: 7, borderRadius: 10 }}
            aria-hidden="true"
          >
            <Users size={15} />
          </span>
          <div>
            <strong style={{ fontSize: 15, color: "var(--ink)" }}>
              Use the latest researched audience
            </strong>
            <p className="hint" style={{ margin: "2px 0 0" }}>
              Review assumptions before replacing the group editor. Each group
              receives at least one profile.
            </p>
          </div>
        </div>
        <StatusPill tone="positive">{groups.length} groups ready</StatusPill>
      </div>

      <div className="fs-stack" style={{ gap: 14 }}>
        <div className="fs-grid fs-grid-2" style={{ alignItems: "end" }}>
          <label>
            Total profiles
            <input
              type="number"
              min={groups.length}
              max={100}
              placeholder={`${groups.length}–100`}
              value={size}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="secondary"
              disabled={!valid}
              onClick={() =>
                apply(
                  groups.map((g, i) => ({
                    name: g.name,
                    brief: g.brief,
                    size: String(sizes[i]),
                    weight: String(g.weight),
                  })),
                )
              }
            >
              <CheckCircle2 size={15} />
              Replace audience draft
            </button>
          </div>
        </div>

        <StaggerGrid cols={cols} gap="sm">
          {groups.map((g, i) => (
            <div key={g.name} className="fs-card-flat" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="fs-between" style={{ gap: 8 }}>
                <strong style={{ fontSize: 13, color: "var(--ink)" }}>
                  {g.name}
                </strong>
                <StatusPill tone="positive">{g.weight}%</StatusPill>
              </div>
              <MiniMeter value={g.weight} max={100} tone="positive" height={6} />
              <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                Assumed share{" "}
                {valid ? (
                  <>
                    ·{" "}
                    <strong style={{ color: "var(--ink)" }}>
                      <NumberTicker value={sizes[i]} /> profiles
                    </strong>
                  </>
                ) : null}
              </span>
            </div>
          ))}
        </StaggerGrid>
      </div>
    </LiftCard>
  );
}
