import { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { date } from "./model";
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
  return (
    <details className="researchBox" open={!compact}>
      <summary>Research a company or market</summary>
      <label>
        Public company name or product category
        <input
          value={query}
          maxLength={400}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <label>
        Product or pricing page (optional)
        <input type="url" value={url} onChange={(e) => link(e.target.value)} />
      </label>
      <label>
        Country code (optional)
        <input
          maxLength={2}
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
          value={industry}
          onChange={(e) => sector(e.target.value)}
        />
      </label>
      <label>
        US ticker for SEC annual financials (optional)
        <input
          value={ticker}
          maxLength={12}
          onChange={(e) =>
            symbol(e.target.value.toUpperCase().replace(/[^A-Z0-9.-]/g, ""))
          }
        />
      </label>
      <div className="sourceChecks">
        {(
          [
            ["Live web search", web, W],
            ["Google News", news, N],
            ["App Store", store, S],
            ["World Bank age and income distributions", demographics, D],
            ["Brave Search", brave, B],
          ] as const
        ).map(([title, on, toggle]) => (
          <label key={title}>
            <input
              type="checkbox"
              checked={on}
              onChange={(e) => toggle(e.target.checked)}
            />
            {title}
          </label>
        ))}
      </div>
      <p className="hint">
        Company lookup uses Wikipedia and eligible SEC filings. Search terms and
        country go to selected services. The configured model reviews public
        excerpts. App Store and World Bank need a two-letter country code.
      </p>
      <button
        type="button"
        className="secondary"
        disabled={
          !query.trim() ||
          ((store || demographics) && country.length !== 2) ||
          country.length === 1
        }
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
        <Search />
        Find evidence
      </button>
    </details>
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
  const ratio = (amount: number, base: number) =>
    ((100 * amount) / base).toFixed(2) + "%";
  return (
    <section>
      <h3>Company benchmarks · {current.period}</h3>
      {prior?.amount && prior.amount > 0 && (
        <p>
          Annual revenue growth ·{" "}
          {ratio(current.amount - prior.amount, prior.amount)} [{current.id},{" "}
          {prior.id}]
        </p>
      )}
      {facts
        .filter(
          (x) =>
            x.measure !== "revenue" &&
            x.period === current.period &&
            x.start === current.start &&
            x.issuer === current.issuer,
        )
        .map((x) => (
          <p key={x.id}>
            {x.measure} margin · {ratio(x.amount!, current.amount!)} [{x.id},{" "}
            {current.id}]
          </p>
        ))}
      <p className="hint">
        Annual filing figures are company-wide. Compare product results
        separately.
      </p>
    </section>
  );
}
export function Findings({ data }: { data: Research }) {
  return (
    <div className="researchBox">
      <h3>Research notes</h3>
      {data.identity && (
        <article>
          <strong>Resolved company · {data.identity.title}</strong>
          <p>{data.identity.excerpt}</p>
          <a href={data.identity.url} target="_blank" rel="noreferrer">
            Company overview <ExternalLink />
          </a>
          {data.identity.alternates.length > 0 && (
            <p className="caution">
              Other matches: {data.identity.alternates.join(", ")}. Confirm the
              official page if this is the wrong company.
            </p>
          )}
        </article>
      )}
      {data.execution && (
        <p className="hint">
          {data.execution.seconds.toFixed(1)}s · {data.execution.calls} remote
          model calls ·{" "}
          {data.execution.cost_count
            ? "USD " +
              data.execution.cost_usd.toFixed(6) +
              " reported for " +
              data.execution.cost_count +
              " calls"
            : "No model charges reported"}
        </p>
      )}
      {data.benchmarks && (
        <details>
          <summary>
            Reported NPS · {data.benchmarks.nps ?? "Unavailable"} ·{" "}
            {data.benchmarks.behavior.length} behavior observations
          </summary>
          <p>{data.benchmarks.note}</p>
          {[...data.benchmarks.candidates, ...data.benchmarks.behavior].map(
            (x, i) => (
              <p key={i}>
                {x.quote} ·{" "}
                {x.url ? (
                  <a href={x.url} target="_blank" rel="noreferrer">
                    {x.source}
                  </a>
                ) : (
                  x.source
                )}
              </p>
            ),
          )}
        </details>
      )}
      {data.industry && (
        <article>
          <strong>
            {data.industry.sector} · [{data.industry.source}]
          </strong>
          <p>{data.industry.quote}</p>
          <p>Industry hypotheses · {data.industry.purchase_cycle?.trim() || "unknown"}</p>
          <p>Decision factors · {data.industry.decision_factors?.trim() || "unknown"}</p>
          <p>Barriers · {data.industry.barriers?.trim() || "unknown"}</p>
        </article>
      )}
      {data.customer_mix && (
        <section>
          <h3>Reported customer mix · {data.customer_mix.evidence.period}</h3>
          {data.customer_mix.evidence.bands.map((band, i) => (
            <p key={i}>
              <strong>
                {[band.age_band, band.location].filter(Boolean).join(" · ")} ·{" "}
                {band.count / 100}%
              </strong>
              {band.income != null && (
                <>
                  {" "}
                  · Annual income {data.customer_mix?.evidence.currency}{" "}
                  {band.income.toLocaleString()}
                </>
              )}
              {band.revenue != null && (
                <>
                  {" "}
                  · Revenue per customer {
                    data.customer_mix?.evidence.currency
                  }{" "}
                  {band.revenue.toLocaleString()}
                </>
              )}
            </p>
          ))}
          <p className="hint">
            Quick purchase and retention studies sample these shares across the
            entire audience. Behavioral group weights remain separate
            assumptions. Check the source and survey scope before relying on
            these figures.
          </p>
          <details>
            <summary>Source excerpt [{data.customer_mix.source}]</summary>
            <p>{data.customer_mix.quote}</p>
          </details>
        </section>
      )}
      <Benchmarks data={data} />
      {data.items.some((x) => x.measure) && (
        <>
          <h3>Reported financials</h3>
          {data.items
            .filter((x) => x.measure)
            .map((x) => (
              <p key={x.id}>
                <a href={x.url} target="_blank" rel="noreferrer">
                  {x.issuer} · {x.measure}
                </a>
                <br />
                {x.unit} {x.amount?.toLocaleString()} · {x.start} – {x.period}
              </p>
            ))}
        </>
      )}
      {data.gaps.map((x, i) => (
        <p className="caution" key={i}>
          {x}
        </p>
      ))}
      {data.claims.map((c, i) => (
        <p key={i}>
          <strong>
            {c.topic} · [{c.source}]
          </strong>{" "}
          {c.quote}
        </p>
      ))}
      {data.items.length > 0 && (
        <details>
          <summary>Collected sources · {data.items.length}</summary>
          {data.items.map((x) => (
            <details key={x.id}>
              <summary>
                [{x.id}] {x.kind} · {x.published || date(x.captured)}
              </summary>
              <p>{x.excerpt}</p>
              <a target="_blank" rel="noreferrer" href={x.url}>
                Original source <ExternalLink />
              </a>
            </details>
          ))}
        </details>
      )}
      {data.segments.length > 0 && (
        <>
          <h3>Proposed audience</h3>
          <p>
            Weights are model assumptions. Country age shares describe the
            national population only.
          </p>
          {data.segments.map((g) => (
            <p key={g.name}>
              <strong>
                {g.name} · {g.weight}%
              </strong>{" "}
              [{g.source}] {g.brief}
            </p>
          ))}
        </>
      )}
    </div>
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
  return (
    <div className="researchBox">
      <strong>Use the latest researched audience</strong>
      <p>
        Review assumptions before replacing the group editor. Each group
        receives at least one profile.
      </p>
      <label>
        Total profiles
        <input
          type="number"
          min={groups.length}
          max={100}
          value={size}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {groups.map((g, i) => (
        <p key={g.name}>
          {g.name} · {g.weight}% assumed{" "}
          {valid && " · " + sizes[i] + " profiles"}
        </p>
      ))}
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
        Replace audience draft
      </button>
    </div>
  );
}
