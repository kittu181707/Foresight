import { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { date } from "./model";
type Segment = { name: string; brief: string; weight: number; source: number };
export type Research = {
  items: {
    id: number;
    kind: string;
    url: string;
    excerpt: string;
    published?: string;
    captured: string;
  }[];
  claims: { topic: string; quote: string; source: number }[];
  segments: Segment[];
  gaps: string[];
  country: string;
};
export function Discovery({ start }: { start: (body: object) => void }) {
  const [query, set] = useState(""),
    [url, link] = useState(""),
    [country, region] = useState("");
  const [ticker, symbol] = useState("");
  const [web, W] = useState(false);
  const [news, N] = useState(true),
    [store, S] = useState(false),
    [brave, B] = useState(false),
    [demographics, D] = useState(false);
  return (
    <details className="researchBox" open>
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
            ["OpenRouter web search (paid)", web, W],
            ["Google News", news, N],
            ["App Store", store, S],
            ["World Bank age distribution", demographics, D],
            ["Brave Search (may incur fees)", brave, B],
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
        Search terms and country go to selected services. The configured model
        (charges may apply) reviews public excerpts. App Store and World Bank
        need a two-letter country code.
      </p>
      <button
        type="button"
        className="secondary"
        disabled={
          !query.trim() ||
          (!url.trim() && !news && !store && !brave && !web && !ticker) ||
          ((store || demographics) && country.length !== 2) ||
          country.length === 1
        }
        onClick={() =>
          start({
            web,
            ticker,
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
export function Findings({ data }: { data: Research }) {
  return (
    <div className="researchBox">
      <h3>Research notes</h3>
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
