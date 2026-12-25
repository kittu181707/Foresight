"use client";
import { useEffect, useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Info,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { Diagnostic, Run } from "./market";
import type { Research } from "./research";
import { date, request } from "./model";
import {
  AnimatedDonut,
  AvatarInitials,
  DeltaBadge,
  LiftCard,
  MiniMeter,
  MotionShell,
  NumberTicker,
  SharedTabs,
  ShimmerBar,
  SlidingPills,
  SparkMeter,
  StackedSentimentBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
  TabPanel,
  ToleranceGauge,
  type AccentColor,
  type DonutSegment,
  type PillItem,
  type StackedSegment,
  type TabItem,
  type Tone,
} from "./motion-ui";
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
type SegmentRisk = {
  group: number;
  name: string;
  buy: number;
  nps: number | null;
  flight: number;
  risk: string;
};
type Indicator = Record<string, number | string | null | SegmentRisk[]> & {
  segment_risk?: SegmentRisk[];
};

const TAB_KEYS = [
  "company",
  "landscape",
  "group",
  "results",
  "analysis",
  "playbook",
] as const;
type TabKey = (typeof TAB_KEYS)[number];

const moods = ["positive", "mixed", "neutral", "negative", "unrated"] as const;
const MOOD_TONE: Record<string, Tone> = {
  positive: "positive",
  mixed: "amber",
  neutral: "neutral",
  negative: "rose",
  unrated: "neutral",
};
const MOOD_COLOR: Record<string, string> = {
  positive: "#10b981",
  mixed: "#f59e0b",
  neutral: "#94a3b8",
  negative: "#f43f5e",
  unrated: "#cbd5e1",
};
const GROUP_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#0284c7",
  "#0d9488",
  "#6366f1",
  "#ea580c",
  "#be185d",
  "#65a30d",
  "#475569",
];
const engagementMap: Record<string, "growth" | "steady" | "risk"> = {
  increase: "growth",
  join: "growth",
  return: "growth",
  maintain: "steady",
  reduce: "risk",
  leave: "risk",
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

const format = (n?: number | null, places = 1) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : n.toLocaleString(undefined, { maximumFractionDigits: places });
const money = (n?: number | null, c?: string | null) =>
  n == null ? "—" : [c, format(n, 2)].filter(Boolean).join(" ");
const pct = (n: number, d: number) => (d ? format((100 * n) / d) + "%" : "—");
const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function formatDuration(seconds?: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  }
  return `${seconds.toFixed(1)}s`;
}

function responses(people: Person[]): RecordEntry[] {
  return people.flatMap((x) => (x.response ? [x.response] : []));
}

function nps(replies: RecordEntry[]): number | null {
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

function meanSentiment(replies: RecordEntry[]): number | null {
  if (!replies.length || replies.some((r) => r.sentiment_score == null))
    return null;
  return (
    replies.reduce((sum, r) => sum + r.sentiment_score!, 0) / replies.length
  );
}

function classifyPulse(
  r: RecordEntry,
  useEngagement: boolean,
): "growth" | "steady" | "risk" {
  if (useEngagement) {
    const mapped = engagementMap[r.engagement ?? ""];
    if (mapped) return mapped;
  }
  if (["buy", "accept"].includes(r.choice)) return "growth";
  if (["decline", "competitor"].includes(r.choice)) return "risk";
  if (["defer", "uncertain"].includes(r.choice)) return "steady";
  if (r.sentiment === "positive") return "growth";
  if (r.sentiment === "negative") return "risk";
  return "steady";
}

function choicePillTone(choice?: string | null): Tone {
  if (!choice) return "neutral";
  if (["buy", "accept"].includes(choice)) return "positive";
  if (["decline", "competitor"].includes(choice)) return "rose";
  if (["defer", "uncertain"].includes(choice)) return "amber";
  return "neutral";
}

function choiceIcon(choice?: string | null) {
  if (!choice) return undefined;
  if (["buy", "accept"].includes(choice))
    return <CheckCircle2 size={12} aria-hidden="true" />;
  if (["decline", "competitor"].includes(choice))
    return <XCircle size={12} aria-hidden="true" />;
  return undefined;
}

function recommendationTone(rec?: string | null): Tone {
  if (!rec) return "cobalt";
  if (/proceed|go|scale|launch/i.test(rec) && !/conditional/i.test(rec))
    return "positive";
  if (/stop|abort|reject|cancel|no-go/i.test(rec)) return "rose";
  return "amber";
}

function splitHeadline(text: string): [string, string] {
  const clean = text.trim();
  if (!clean) return ["", ""];
  const match = clean.match(/^(.{18,160}?[.!?])(?:\s+|$)([\s\S]*)$/);
  if (match) return [match[1].trim(), match[2].trim()];
  return [clean, ""];
}

function downloadReactionsCsv(
  run: Run,
  offerName: string,
  trial: number,
  people: Person[],
) {
  const csv = (x: string | number | null | undefined) => {
    if (typeof x === "number") return String(x);
    const v = x ?? "";
    return (
      '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"'
    );
  };
  const head = [
    "run",
    "offer",
    "trial",
    "id",
    "name",
    "segment",
    "age_band",
    "location",
    "sentiment",
    "sentiment_score",
    "choice",
    "engagement",
    "recommendation",
    "willingness_to_pay",
    "wtp_currency",
    "reason",
  ];
  const lines = people
    .filter((p) => p.response)
    .map((p) => {
      const r = p.response!;
      return [
        run.id,
        offerName,
        trial + 1,
        p.id,
        p.profile?.name ?? "",
        run.data.design.groups[p.group]?.name ?? "",
        p.profile?.age_band ?? "",
        p.profile?.location ?? "",
        r.sentiment ?? "unrated",
        r.sentiment_score ?? "",
        r.choice,
        r.engagement ?? "",
        r.recommendation ?? "",
        r.willingness_to_pay ?? "",
        r.wtp_currency ?? "",
        r.reason,
      ];
    });
  const url = URL.createObjectURL(
    new Blob(
      [[head, ...lines].map((row) => row.map(csv).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `reactions-${run.id.slice(0, 8)}-t${trial + 1}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <ArrowUpRight size={13} aria-hidden="true" />
    </a>
  ) : (
    <span>{children}</span>
  );
}

// Preserved origin/main source-relevance & intelligence helpers
function sourceKind(item: { kind?: string; url: string }) {
  if (item.kind) return item.kind;
  if (/wikipedia\.org/i.test(item.url))
    return "Company overview · verify identity";
  if (/news\.google\.com/i.test(item.url)) return "News headline";
  return "Public page";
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
  return starts || (near && business);
}
function intelItems(source: Dossier) {
  const rows = source.items?.length
    ? source.items
    : source.sources.map((row: { id: number; url: string; excerpt?: string }) => ({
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
  const offerFacts = [
    ["Audience", facts.audience?.value, "cobalt"],
    ["Alternatives", facts.alternatives?.value, "violet"],
    [
      "Pricing",
      [facts.currency?.value, facts.price?.value].filter(Boolean).join(" "),
      "emerald",
    ],
    ["Industry", design.industry, "sky"],
  ].filter((x): x is [string, string, AccentColor] => Boolean(x[1]));

  return (
    <div className="fs-stack">
      <LiftCard accent="cobalt" padding="md" className="fd-intelHead">
        <div className="fs-card-head">
          <div>
            <span className="fs-kicker">Offer under study</span>
            <h3>Brief & positioning</h3>
          </div>
          <StatusPill tone="cobalt">
            {design.behavior ? capitalize(design.behavior) : "Purchase"}
          </StatusPill>
        </div>
        <p>{design.public_offer}</p>
        {offerFacts.length > 0 && (
          <StaggerGrid
            cols={offerFacts.length >= 4 ? 4 : "auto"}
            gap="sm"
            style={{ marginTop: 14 }}
          >
            {offerFacts.map(([key, value, accent], i) => (
              <StaggerItem key={key} index={i}>
                <div className="fs-card-flat" style={{ height: "100%" }}>
                  <span className="fs-kpi-label">
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background:
                          accent === "cobalt"
                            ? "#2563eb"
                            : accent === "violet"
                              ? "#7c3aed"
                              : accent === "emerald"
                                ? "#059669"
                                : "#0284c7",
                      }}
                    />
                    {key}
                  </span>
                  <p style={{ marginTop: 6, fontSize: 13.5, color: "var(--ink)" }}>
                    {value}
                  </p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        )}
      </LiftCard>

      {!sources.length && (
        <div className="fs-callout" data-tone="neutral">
          <Info
            size={16}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>No company research was attached to this run.</span>
        </div>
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
        const sections = entries.length
          ? entries
          : ([["Research extracts", s.claims ?? []]] as const);

        return (
          <LiftCard key={s.id} padding="md" className="fd-intel">
            <div className="fs-card-head">
              <div>
                <h3>{s.identity?.title || s.query}</h3>
                <p className="fd-note">Captured public evidence & citations</p>
              </div>
              <StatusPill tone="neutral">{date(s.captured)}</StatusPill>
            </div>

            {(s.identity?.excerpt || wiki[0]?.excerpt) && (
              <article
                className="fd-sourceCard fs-card-flat"
                style={{ marginBottom: 14 }}
              >
                <div className="fs-between" style={{ marginBottom: 6 }}>
                  <StatusPill tone="cobalt">Wikipedia</StatusPill>
                  <Ref url={s.identity?.url || wiki[0]?.url}>Overview</Ref>
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                  {s.identity?.excerpt || wiki[0]?.excerpt}
                </p>
              </article>
            )}

            {official.length > 0 && (
              <StaggerGrid
                cols={official.length >= 2 ? 2 : "auto"}
                gap="sm"
                style={{ marginBottom: 14 }}
              >
                {official.map((item, idx) => (
                  <StaggerItem key={item.id} index={idx}>
                    <article
                      className="fs-card-flat"
                      style={{ height: "100%" }}
                    >
                      <div className="fs-between" style={{ marginBottom: 6 }}>
                        <StatusPill tone="positive">Official page</StatusPill>
                        <Ref url={item.url}>Source {item.id}</Ref>
                      </div>
                      <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                        {item.excerpt}
                      </p>
                    </article>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            )}

            {news.length > 0 && (
              <div
                className="fd-news fs-card-flat"
                style={{ marginBottom: 14 }}
              >
                <div style={{ marginBottom: 8 }}>
                  <StatusPill tone="violet">Relevant news</StatusPill>
                </div>
                <div className="fs-stack" style={{ gap: 6 }}>
                  {news.map((item) => (
                    <p key={item.id} style={{ fontSize: 13.5 }}>
                      <Ref url={item.url}>{item.excerpt}</Ref>
                    </p>
                  ))}
                </div>
              </div>
            )}

            <StaggerGrid cols={2} gap="sm">
              {sections.map(([k, claims], idx) => {
                const filtered = claims.filter(
                  (c) =>
                    k !== "nps" || /\b(nps|net promoter)\b/i.test(c.quote),
                );
                return filtered.length > 0 ? (
                  <StaggerItem key={k} index={idx}>
                    <article
                      className="fs-card-flat"
                      style={{ height: "100%" }}
                    >
                      <b
                        style={{
                          display: "block",
                          textTransform: "capitalize",
                          color: "var(--ink)",
                          marginBottom: 8,
                          fontSize: 13,
                        }}
                      >
                        {k.replaceAll("_", " ")}
                      </b>
                      <div className="fs-stack" style={{ gap: 8 }}>
                        {filtered.map((c, i) => (
                          <p
                            key={i}
                            style={{ fontSize: 13.5, lineHeight: 1.55 }}
                          >
                            {c.quote}{" "}
                            <Ref
                              url={
                                items.find((x) => x.id === c.source)?.url ||
                                s.sources.find(
                                  (x: { id: number; url: string }) =>
                                    x.id === c.source,
                                )?.url
                              }
                            >
                              [{c.source}]
                            </Ref>
                          </p>
                        ))}
                      </div>
                    </article>
                  </StaggerItem>
                ) : null;
              })}
            </StaggerGrid>

            {s.sources.length > 0 && (
              <details style={{ marginTop: 14 }}>
                <summary>Review {s.sources.length} original sources</summary>
                <div className="fs-stack" style={{ gap: 10, marginTop: 10 }}>
                  {s.sources.map(
                    (e: { id: number; url: string; excerpt?: string }) => (
                      <div key={e.id} className="fs-card-flat">
                        <Ref url={e.url}>
                          [{e.id}] {e.url}
                        </Ref>
                        {e.excerpt && (
                          <p style={{ marginTop: 4, fontSize: 13 }}>
                            {e.excerpt}
                          </p>
                        )}
                      </div>
                    ),
                  )}
                </div>
              </details>
            )}

            {gaps.length > 0 && (
              <div className="fs-stack" style={{ gap: 8, marginTop: 12 }}>
                {gaps.map((gap) => (
                  <div key={gap} className="fs-callout" data-tone="amber">
                    <AlertTriangle
                      size={15}
                      aria-hidden="true"
                      style={{ flexShrink: 0, marginTop: 2 }}
                    />
                    <span>{gap}</span>
                  </div>
                ))}
              </div>
            )}
          </LiftCard>
        );
      })}
    </div>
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
    <div className="fs-stack" style={{ gap: 10, marginBottom: 14 }}>
      <p className="fd-note">
        <Ref url={sales.url}>{sales.issuer}</Ref> · Year ended {sales.period}
      </p>
      <StaggerGrid cols="auto" gap="sm">
        <div className="fs-card-flat">
          <span className="fs-kpi-label">Revenue</span>
          <div className="fs-kpi-value" style={{ fontSize: 20, marginTop: 4 }}>
            {money(revenue, sales.unit)}
          </div>
        </div>
        {growth != null && (
          <div className="fs-card-flat">
            <span className="fs-kpi-label">Year-over-year growth</span>
            <div className="fs-row" style={{ marginTop: 4, alignItems: "baseline" }}>
              <span className="fs-kpi-value" style={{ fontSize: 20 }}>
                {format(growth, 2)}%
              </span>
              <DeltaBadge value={growth} unit="%" decimals={1} />
            </div>
          </div>
        )}
        {margins.map((x) => (
          <div key={x.id} className="fs-card-flat">
            <span className="fs-kpi-label">
              <Ref url={x.url}>{x.measure} margin</Ref>
            </span>
            <div className="fs-kpi-value" style={{ fontSize: 20, marginTop: 4 }}>
              {format((100 * x.amount!) / revenue, 2)}%
            </div>
          </div>
        ))}
      </StaggerGrid>
      <p className="fd-note">
        Company-wide results. Margins divide each reported amount by revenue for
        the same fiscal period.
      </p>
    </div>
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
  const diff =
    baseline?.nps != null && score != null ? score - baseline.nps : null;
  return (
    <LiftCard accent="violet" padding="md">
      <div className="fs-card-head">
        <div>
          <h3>Recommendation benchmark</h3>
          <p className="fd-note">
            Reported external NPS compared with simulated recommendations
          </p>
        </div>
        {diff != null && <DeltaBadge value={diff} unit=" pts" decimals={1} />}
      </div>
      <div className="fs-grid fs-grid-3" data-gap="sm">
        <div className="fs-card-flat">
          <span className="fs-kpi-label">Reported NPS</span>
          <div className="fs-kpi-value" style={{ marginTop: 4 }}>
            {baseline?.nps != null ? (
              <NumberTicker value={baseline.nps} decimals={1} sign />
            ) : (
              "—"
            )}
          </div>
        </div>
        <div className="fs-card-flat">
          <span className="fs-kpi-label">Simulated NPS</span>
          <div className="fs-kpi-value" style={{ marginTop: 4 }}>
            {score != null ? (
              <NumberTicker value={score} decimals={1} sign />
            ) : (
              "—"
            )}
          </div>
        </div>
        <div className="fs-card-flat">
          <span className="fs-kpi-label">Difference in points</span>
          <div className="fs-kpi-value" style={{ marginTop: 4 }}>
            {diff != null ? (
              <NumberTicker value={diff} decimals={1} sign />
            ) : (
              "—"
            )}
          </div>
        </div>
      </div>
      <p className="fd-note" style={{ marginTop: 12 }}>
        {failed
          ? "Benchmark unavailable."
          : (baseline?.note ?? "Reading saved evidence…")}{" "}
        Company and offer audiences may differ. A score difference cannot
        establish the impact of the change.
      </p>
      {!!baseline?.candidates.length && (
        <div className="fs-stack" style={{ gap: 8, marginTop: 12 }}>
          {baseline.candidates.map((candidate, i) => (
            <div key={i} className="fs-card-flat" style={{ fontSize: 13 }}>
              <Ref url={candidate.url}>{candidate.source}</Ref> ·{" "}
              {candidate.period ?? "Period unknown"} · {candidate.quote}
            </div>
          ))}
        </div>
      )}
    </LiftCard>
  );
}

function FocusGroup({
  run,
  people,
  trial,
  arm,
}: {
  run: Run;
  people: Person[];
  trial: number;
  arm: number;
}) {
  const [query, search] = useState("");
  const [group, filter] = useState("");
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [picked, setPicked] = useState("");
  const [limit, more] = useState(8);

  const groups = run.data.design.groups;
  const profiled = people.filter((p) => p.profile);
  const activeGroupId = hoveredGroup ?? (group || null);
  const selectedGroup = group ? groups[Number(group)] : null;
  const focusCount = selectedGroup
    ? profiled.filter((p) => p.group === Number(group)).length
    : profiled.length;

  const donutSegments: DonutSegment[] = groups.map((g, i) => ({
    id: String(i),
    label: g.name,
    value: g.weight,
    color: GROUP_COLORS[i % GROUP_COLORS.length],
  }));

  const visible = people.filter(
    (p) =>
      p.profile &&
      (!group || String(p.group) === group) &&
      [
        p.id,
        p.profile.name,
        p.profile.goal,
        p.profile.pain_point,
        p.profile.location,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const inspected = visible.find((p) => p.id === picked) ?? visible[0];

  return (
    <div className="fs-stack">
      <div className="fs-split-donut">
        <LiftCard accent="cobalt" padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Audience composition</h3>
              <p className="fd-note">
                Assumed market weights across fictional profiles
              </p>
            </div>
            <StatusPill tone="cobalt">{groups.length} segments</StatusPill>
          </div>
          <div className="fs-donut-layout">
            <AnimatedDonut
              segments={donutSegments}
              size={172}
              strokeWidth={22}
              centerValue={focusCount}
              centerLabel={focusCount === 1 ? "profile" : "profiles"}
              activeId={activeGroupId}
              onHover={setHoveredGroup}
              onSelect={(gid) => {
                filter(group === gid ? "" : gid);
                more(8);
              }}
              ariaLabel="Audience composition by segment weight"
            />
            <div className="fs-donut-legend">
              {groups.map((g, i) => {
                const gid = String(i);
                const generated = profiled.filter((p) => p.group === i).length;
                return (
                  <button
                    key={g.name}
                    type="button"
                    className="fs-donut-legend-row"
                    data-active={activeGroupId === gid || undefined}
                    aria-pressed={group === gid}
                    onMouseEnter={() => setHoveredGroup(gid)}
                    onMouseLeave={() => setHoveredGroup(null)}
                    onClick={() => {
                      filter(group === gid ? "" : gid);
                      more(8);
                    }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        background: GROUP_COLORS[i % GROUP_COLORS.length],
                      }}
                    />
                    <span className="fs-truncate" style={{ fontWeight: 560 }}>
                      {g.name}
                    </span>
                    <b className="fs-tabular">{g.weight}%</b>
                    <span className="fd-note fs-tabular">
                      {generated}/{g.size}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {selectedGroup && (
            <div
              className="fs-callout"
              data-tone="cobalt"
              style={{ marginTop: 14 }}
            >
              <span>
                <strong>{selectedGroup.name}:</strong> {selectedGroup.brief}
              </span>
            </div>
          )}
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Segment allocation</h3>
              <p className="fd-note">
                Generated profiles vs planned count per archetype
              </p>
            </div>
            <StatusPill tone="neutral">{profiled.length} generated</StatusPill>
          </div>
          <div className="fs-stack" style={{ gap: 14 }}>
            {groups.map((g, i) => {
              const generated = profiled.filter((p) => p.group === i).length;
              return (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => {
                    filter(group === String(i) ? "" : String(i));
                    more(8);
                  }}
                  className="fs-archetype-row"
                  style={{
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    background:
                      group === String(i)
                        ? "var(--accent-wash)"
                        : "transparent",
                  }}
                >
                  <div className="fs-archetype-head">
                    <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                      {g.name}
                    </span>
                    <span className="fd-note fs-tabular">
                      {generated} / {g.size} profiles · {g.weight}% weight
                    </span>
                  </div>
                  <MiniMeter
                    value={g.weight}
                    max={100}
                    color={GROUP_COLORS[i % GROUP_COLORS.length]}
                    height={9}
                    ariaLabel={`${g.name} weight ${g.weight}%`}
                  />
                  <p className="fd-note" style={{ marginTop: 2 }}>
                    {g.brief}
                  </p>
                </button>
              );
            })}
          </div>
        </LiftCard>
      </div>

      <LiftCard padding="md">
        <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h3>Simulated profiles · {visible.length}</h3>
            <p className="fd-note">
              Select a profile to inspect its habits, constraints, and
              cross-offer choices.
            </p>
          </div>
          <div className="fs-row fs-wrap">
            <div style={{ position: "relative", minWidth: 190 }}>
              <Search
                size={14}
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 11,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--muted-2)",
                  pointerEvents: "none",
                }}
              />
              <input
                aria-label="Find profiles"
                type="search"
                placeholder="Search profiles"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  more(8);
                }}
                style={{ margin: 0, paddingLeft: 32, minHeight: 36 }}
              />
            </div>
            <select
              aria-label="Audience group"
              value={group}
              onChange={(e) => {
                filter(e.target.value);
                more(8);
              }}
              style={{
                margin: 0,
                width: "auto",
                minWidth: 160,
                minHeight: 36,
              }}
            >
              <option value="">All groups</option>
              {groups.map((g, i) => (
                <option key={i} value={i}>
                  {g.name}
                </option>
              ))}
            </select>
            {(group || query) && (
              <button
                type="button"
                className="fs-btn fs-btn-ghost fs-btn-sm"
                onClick={() => {
                  filter("");
                  search("");
                  more(8);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {!visible.length ? (
          <div className="fs-callout" data-tone="neutral">
            <span>No generated profiles match these filters.</span>
          </div>
        ) : (
          <div className="fd-people">
            <div className="fd-roster fs-stack" style={{ gap: 10 }}>
              {visible
                .slice(0, limit)
                .map(({ profile: p, group: g, id }) => {
                  const isSelected = inspected?.id === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="fd-person"
                      aria-pressed={isSelected}
                      onClick={() => setPicked(id)}
                    >
                      <span className="fd-personCard">
                        <span className="fs-row" style={{ gap: 10 }}>
                          <AvatarInitials
                            name={p?.name || `P${id}`}
                            size="sm"
                          />
                          <span style={{ minWidth: 0, textAlign: "left" }}>
                            <strong
                              style={{ color: "var(--ink)", display: "block" }}
                            >
                              {p?.name || "Profile " + id}
                              {p?.age_band ? `, ${p.age_band}` : ""}
                            </strong>
                            <span className="fd-note" style={{ fontSize: 12 }}>
                              {[groups[g]?.name, p?.location]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                        </span>
                      </span>
                      {p?.relationship && (
                        <StatusPill
                          tone={
                            p.relationship === "existing"
                              ? "cobalt"
                              : p.relationship === "former"
                                ? "amber"
                                : "violet"
                          }
                        >
                          {capitalize(p.relationship)}
                        </StatusPill>
                      )}
                    </button>
                  );
                })}
            </div>
            {inspected?.profile && (
              <aside
                className="fd-inspect fs-card-flat"
                aria-label="Selected profile"
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <div className="fs-row">
                  <AvatarInitials
                    name={inspected.profile.name || `P${inspected.id}`}
                    size="md"
                  />
                  <div>
                    <strong style={{ color: "var(--ink)", display: "block" }}>
                      {inspected.profile.name || "Profile " + inspected.id}
                    </strong>
                    <span className="fd-note">
                      Profile {inspected.id} ·{" "}
                      {groups[inspected.group]?.name}
                    </span>
                  </div>
                </div>
                <p className="fd-note">
                  Market {inspected.profile.location || "unknown"} · Age band{" "}
                  {inspected.profile.age_band || "unknown"} · Income{" "}
                  {money(
                    inspected.profile.annual_income,
                    inspected.profile.income_currency,
                  )}
                </p>
                <p style={{ fontSize: 13.5 }}>
                  {[inspected.profile.goal, inspected.profile.constraint]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {(inspected.profile.habits || inspected.profile.pain_point) && (
                  <p style={{ fontSize: 13 }}>
                    {inspected.profile.habits} {inspected.profile.pain_point}
                  </p>
                )}
                <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                  {inspected.profile.alternative && (
                    <StatusPill tone="neutral">
                      Alt: {inspected.profile.alternative}
                    </StatusPill>
                  )}
                  {inspected.profile.current_provider && (
                    <StatusPill tone="sky">
                      Uses {inspected.profile.current_provider}
                    </StatusPill>
                  )}
                </div>
                <div className="fd-replay">
                  <b>Same profile across offers · Trial {trial + 1}</b>
                  {run.data.snapshot.rows.map((offer, a) => {
                    const answer: RecordEntry | undefined =
                      run.data.records[[inspected.id, trial, a].join(".")];
                    return (
                      <div key={a} className={a === arm ? "fd-current" : ""}>
                        <strong>{offer.name}</strong>
                        <span>
                          {answer?.choice ?? "Missing"} ·{" "}
                          {money(
                            answer?.willingness_to_pay,
                            answer?.wtp_currency,
                          )}{" "}
                          WTP
                        </span>
                        <span>{answer?.reason}</span>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}
          </div>
        )}

        {visible.length > limit && (
          <div className="fs-card-foot" style={{ justifyContent: "center" }}>
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary"
              onClick={() => more(limit + 8)}
            >
              Show more profiles ({visible.length - limit} remaining)
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </LiftCard>
    </div>
  );
}

function SimulationResults({
  run,
  people,
  initialGroup = "",
  trial,
  arm,
  clusters,
}: {
  run: Run;
  people: Person[];
  initialGroup?: string;
  trial: number;
  arm: number;
  clusters?: Clusters;
}) {
  const [pulseView, setPulseView] = useState<"all" | "archetype">("all");
  const [group, filter] = useState(initialGroup);
  const [mood, pick] = useState("");
  const [query, search] = useState("");
  const [hoveredMood, setHoveredMood] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 4;

  const groups = run.data.design.groups;
  const offerName = run.data.snapshot.rows[arm]?.name ?? "Selected offer";
  const allReplies = responses(people);
  const scopedPeople = group
    ? people.filter((p) => String(p.group) === group)
    : people;
  const scopedReplies = responses(scopedPeople);

  const hasEngagement = allReplies.some((r) =>
    Boolean(engagementMap[r.engagement ?? ""]),
  );
  const pulseBucket = (list: RecordEntry[]) => {
    let growth = 0,
      steady = 0,
      risk = 0;
    for (const r of list) {
      const b = classifyPulse(r, hasEngagement);
      if (b === "growth") growth += 1;
      else if (b === "risk") risk += 1;
      else steady += 1;
    }
    return { growth, steady, risk };
  };

  const overallPulse = pulseBucket(scopedReplies);
  const totalScoped = scopedReplies.length;
  const unknownEngCount = hasEngagement
    ? scopedReplies.filter((r) => !engagementMap[r.engagement ?? ""]).length
    : 0;

  // Real sparkline series strictly from actual trials (>=2) or segments (>=2)
  const { growthSeries, steadySeries, riskSeries, sparkBasis } = useMemo(() => {
    if (run.analysis.rounds.length >= 2) {
      const gArr: number[] = [];
      const sArr: number[] = [];
      const rArr: number[] = [];
      run.analysis.rounds.forEach((_, tIdx) => {
        const trialReplies = people.flatMap((p) => {
          if (group && String(p.group) !== group) return [];
          const rec = run.data.records[[p.id, tIdx, arm].join(".")] as
            | RecordEntry
            | undefined;
          return rec ? [rec] : [];
        });
        const denom = trialReplies.length;
        if (!denom) return;
        const counts = pulseBucket(trialReplies);
        gArr.push((100 * counts.growth) / denom);
        sArr.push((100 * counts.steady) / denom);
        rArr.push((100 * counts.risk) / denom);
      });
      if (gArr.length >= 2) {
        return {
          growthSeries: gArr,
          steadySeries: sArr,
          riskSeries: rArr,
          sparkBasis: `across ${gArr.length} trials`,
        };
      }
    }
    if (groups.length >= 2) {
      const gArr: number[] = [];
      const sArr: number[] = [];
      const rArr: number[] = [];
      groups.forEach((_, gIdx) => {
        const gReplies = responses(people.filter((p) => p.group === gIdx));
        if (!gReplies.length) return;
        const counts = pulseBucket(gReplies);
        gArr.push((100 * counts.growth) / gReplies.length);
        sArr.push((100 * counts.steady) / gReplies.length);
        rArr.push((100 * counts.risk) / gReplies.length);
      });
      if (gArr.length >= 2) {
        return {
          growthSeries: gArr,
          steadySeries: sArr,
          riskSeries: rArr,
          sparkBasis: `across ${gArr.length} segments`,
        };
      }
    }
    return {
      growthSeries: [] as number[],
      steadySeries: [] as number[],
      riskSeries: [] as number[],
      sparkBasis: "",
    };
  }, [run, people, group, arm, groups, hasEngagement]);

  const votes = moods.map((m) => ({
    id: m,
    label: capitalize(m),
    value: scopedReplies.filter((r) => (r.sentiment ?? "unrated") === m).length,
    color: MOOD_COLOR[m],
    tone: MOOD_TONE[m],
  }));
  const visibleVotes = votes.filter((v) => v.id !== "unrated" || v.value > 0);
  const posCount = votes.find((v) => v.id === "positive")?.value ?? 0;
  const negCount = votes.find((v) => v.id === "negative")?.value ?? 0;
  const activeMoodId = hoveredMood ?? (mood || null);
  const activeVote = activeMoodId
    ? visibleVotes.find((v) => v.id === activeMoodId)
    : undefined;
  const centerPct = totalScoped
    ? Math.round(
        (100 * (activeVote ? activeVote.value : posCount)) / totalScoped,
      )
    : 0;
  const centerLabel = activeVote ? activeVote.label.toLowerCase() : "positive";

  const posPct = totalScoped ? (100 * posCount) / totalScoped : 0;
  const negPct = totalScoped ? (100 * negCount) / totalScoped : 0;
  const sentimentCallout = !totalScoped
    ? "No written reactions recorded for this selection."
    : Math.abs(posPct - negPct) <= 10
      ? "Positive and negative reactions are closely balanced. Inspect which segments move to understand the trade-off."
      : posPct > negPct
        ? `Positive reactions lead by ${format(posPct - negPct, 1)} percentage points. Check risk segments below before committing.`
        : `Negative reactions lead by ${format(negPct - posPct, 1)} percentage points. Review direct feedback themes to isolate objections.`;

  const themeByKey = useMemo(() => {
    const map = new Map<string, string>();
    clusters?.groups.forEach((grp, idx) => {
      const label = grp.label || `Theme ${idx + 1}`;
      grp.keys.forEach((k) => {
        if (!map.has(k)) map.set(k, label);
      });
    });
    return map;
  }, [clusters]);

  const filtered = people.filter(
    (p) =>
      p.profile &&
      p.response &&
      (!group || String(p.group) === group) &&
      (!mood || (p.response.sentiment ?? "unrated") === mood) &&
      [
        p.id,
        p.profile.name,
        p.profile.goal,
        p.profile.pain_point,
        p.profile.location,
        p.response.reason,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  );

  const moodPillItems: PillItem[] = [
    { id: "", label: "All", count: scopedReplies.length },
    ...visibleVotes.map((v) => ({
      id: v.id,
      label: v.label,
      count: v.value,
      tone: v.tone,
    })),
  ];

  const kpiCards: Array<{
    key: string;
    label: string;
    count: number;
    accent: AccentColor;
    tone: Tone;
    dot: string;
    series: number[];
    desc: string;
  }> = [
    {
      key: "growth",
      label: "Predicted growth",
      count: overallPulse.growth,
      accent: "emerald",
      tone: "positive",
      dot: "#10b981",
      series: growthSeries,
      desc: hasEngagement
        ? "Joining, returning, or increasing usage"
        : "Choosing to buy or accept the offer",
    },
    {
      key: "steady",
      label: "Status quo",
      count: overallPulse.steady,
      accent: "amber",
      tone: "amber",
      dot: "#f59e0b",
      series: steadySeries,
      desc: hasEngagement
        ? unknownEngCount > 0
          ? `Steady usage (${unknownEngCount} fell back to choice/tone)`
          : "Maintaining current usage without switching"
        : "Deferring, uncertain, or holding position",
    },
    {
      key: "risk",
      label: "Flight risk",
      count: overallPulse.risk,
      accent: "rose",
      tone: "rose",
      dot: "#f43f5e",
      series: riskSeries,
      desc: hasEngagement
        ? "Reducing usage or leaving for an alternative"
        : "Declining the offer or picking a competitor",
    },
  ];

  return (
    <div className="fs-stack">
      <div className="fs-section-head">
        <div>
          <h3 style={{ fontSize: 18 }}>Market pulse</h3>
          <p className="fd-note">
            How the {totalScoped} simulated{" "}
            {group ? groups[Number(group)]?.name + " " : ""}responses split for{" "}
            <strong>{offerName}</strong>
            {sparkBasis ? ` · sparklines show share ${sparkBasis}` : ""}.
          </p>
        </div>
        <div className="fs-row">
          <SlidingPills
            items={[
              { id: "all", label: "All profiles" },
              { id: "archetype", label: "By archetype" },
            ]}
            value={pulseView}
            onChange={(v) => setPulseView(v as "all" | "archetype")}
            ariaLabel="Market pulse view"
            layoutId="pulse-view-toggle"
            size="sm"
          />
          <button
            type="button"
            className="fs-btn fs-btn-icon"
            title="Download responses CSV"
            aria-label="Download responses CSV"
            onClick={() =>
              downloadReactionsCsv(run, offerName, trial, scopedPeople)
            }
          >
            <Download size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <StaggerGrid cols={3} gap="md">
        {kpiCards.map((card, i) => {
          const share = totalScoped ? (100 * card.count) / totalScoped : 0;
          return (
            <StaggerItem key={card.key} index={i}>
              <LiftCard accent={card.accent} padding="md">
                <span className="fs-kpi-label">
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: card.dot,
                      flexShrink: 0,
                    }}
                  />
                  {card.label}
                </span>
                <div className="fs-kpi-row">
                  <div>
                    <div className="fs-kpi-value">
                      {totalScoped ? (
                        <NumberTicker value={share} suffix="%" decimals={0} />
                      ) : (
                        "—"
                      )}
                    </div>
                    <div className="fs-kpi-sub fs-tabular">
                      <strong>{card.count}</strong> of {totalScoped} responses
                    </div>
                  </div>
                  <SparkMeter
                    values={card.series}
                    tone={card.tone}
                    width={96}
                    height={34}
                    ariaLabel={
                      card.series.length >= 2
                        ? `${card.label} share ${sparkBasis}`
                        : `${card.label}: single series point`
                    }
                  />
                </div>
                <p className="fs-kpi-sub" style={{ marginTop: 10 }}>
                  {card.desc}
                </p>
              </LiftCard>
            </StaggerItem>
          );
        })}
      </StaggerGrid>

      {pulseView === "archetype" && (
        <StaggerGrid cols={groups.length >= 3 ? 2 : "auto"} gap="md">
          {groups.map((g, gIdx) => {
            const gReplies = responses(people.filter((p) => p.group === gIdx));
            const b = pulseBucket(gReplies);
            const denom = gReplies.length;
            const segs: StackedSegment[] = [
              {
                id: "growth",
                label: "Predicted growth",
                value: b.growth,
                tone: "positive",
              },
              {
                id: "steady",
                label: "Status quo",
                value: b.steady,
                tone: "amber",
              },
              { id: "risk", label: "Flight risk", value: b.risk, tone: "rose" },
            ];
            const isSelected = group === String(gIdx);
            return (
              <StaggerItem key={g.name} index={gIdx}>
                <LiftCard
                  padding="sm"
                  interactive
                  onClick={() => {
                    filter(isSelected ? "" : String(gIdx));
                    setPage(0);
                  }}
                  style={
                    isSelected
                      ? {
                          borderColor: "var(--accent)",
                          background: "var(--accent-wash)",
                        }
                      : undefined
                  }
                >
                  <div className="fs-between" style={{ marginBottom: 8 }}>
                    <div>
                      <strong style={{ color: "var(--ink)", fontSize: 14 }}>
                        {g.name}
                      </strong>
                      <div className="fd-note fs-tabular">
                        {denom} responses · {g.weight}% weight
                      </div>
                    </div>
                    <StatusPill tone={b.growth >= b.risk ? "positive" : "rose"}>
                      {pct(b.growth, denom)} growth
                    </StatusPill>
                  </div>
                  <StackedSentimentBar
                    segments={segs}
                    total={denom}
                    height={10}
                    ariaLabel={`${g.name} outcome split`}
                  />
                  <div
                    className="fs-row fs-between fd-note fs-tabular"
                    style={{ marginTop: 8, fontSize: 12 }}
                  >
                    <span>Growth {b.growth}</span>
                    <span>Status quo {b.steady}</span>
                    <span>Risk {b.risk}</span>
                  </div>
                </LiftCard>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}

      <div className="fs-split-donut">
        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Sentiment mix</h3>
              <p className="fd-note">
                Tone of the {totalScoped} written reactions
              </p>
            </div>
            <StatusPill tone="neutral">{totalScoped} responses</StatusPill>
          </div>
          <div className="fs-donut-layout">
            <AnimatedDonut
              segments={visibleVotes}
              size={172}
              strokeWidth={22}
              centerValue={`${centerPct}%`}
              centerLabel={centerLabel}
              activeId={activeMoodId}
              onHover={setHoveredMood}
              onSelect={(id) => {
                pick(mood === id ? "" : id);
                setPage(0);
              }}
              ariaLabel="Sentiment mix donut chart"
            />
            <div className="fs-donut-legend">
              {visibleVotes.map((v) => {
                const isActive = activeMoodId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    className="fs-donut-legend-row"
                    data-active={isActive || undefined}
                    aria-pressed={mood === v.id}
                    onMouseEnter={() => setHoveredMood(v.id)}
                    onMouseLeave={() => setHoveredMood(null)}
                    onClick={() => {
                      pick(mood === v.id ? "" : v.id);
                      setPage(0);
                    }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        background: v.color,
                      }}
                    />
                    <span style={{ fontWeight: 560 }}>{v.label}</span>
                    <b className="fs-tabular">{v.value}</b>
                    <span className="fd-note fs-tabular">
                      {totalScoped
                        ? Math.round((100 * v.value) / totalScoped) + "%"
                        : "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div
            className="fs-callout"
            data-tone="neutral"
            style={{ marginTop: 16 }}
          >
            <Info
              size={15}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>{sentimentCallout}</span>
          </div>
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
            <div>
              <h3>Reaction by archetype</h3>
              <p className="fd-note">Share of each segment by sentiment</p>
            </div>
            <div className="fs-row fs-wrap" style={{ gap: 10, fontSize: 12 }}>
              {visibleVotes.map((v) => (
                <span
                  key={v.id}
                  className="fs-row"
                  style={{ gap: 5, color: "var(--muted)" }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: v.color,
                    }}
                  />
                  {v.label}
                </span>
              ))}
            </div>
          </div>
          <div className="fs-stack" style={{ gap: 16, flex: 1 }}>
            {groups.map((g, gIdx) => {
              const gReplies = responses(
                people.filter((p) => p.group === gIdx),
              );
              const denom = gReplies.length;
              const segs: StackedSegment[] = visibleVotes.map((v) => ({
                id: v.id,
                label: v.label,
                value: gReplies.filter(
                  (r) => (r.sentiment ?? "unrated") === v.id,
                ).length,
                color: v.color,
              }));
              const gPos = segs.find((s) => s.id === "positive")?.value ?? 0;
              return (
                <div key={g.name} className="fs-archetype-row">
                  <div className="fs-archetype-head">
                    <button
                      type="button"
                      className="fd-link"
                      style={{
                        padding: 0,
                        color:
                          group === String(gIdx)
                            ? "var(--accent)"
                            : "var(--ink)",
                        fontWeight: 620,
                      }}
                      onClick={() => {
                        filter(group === String(gIdx) ? "" : String(gIdx));
                        setPage(0);
                      }}
                    >
                      {g.name}
                    </button>
                    <span className="fd-note fs-tabular">
                      {denom} responses ·{" "}
                      <strong style={{ color: "var(--ink-2)" }}>
                        {denom ? Math.round((100 * gPos) / denom) + "%" : "—"}{" "}
                        positive
                      </strong>
                    </span>
                  </div>
                  <StackedSentimentBar
                    segments={segs}
                    total={denom}
                    height={11}
                    showTooltip
                    onSelect={(toneId) => {
                      filter(String(gIdx));
                      pick(toneId);
                      setPage(0);
                    }}
                    ariaLabel={`${g.name} sentiment breakdown`}
                  />
                </div>
              );
            })}
          </div>
        </LiftCard>
      </div>

      <LiftCard padding="md">
        <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h3>Direct feedback log</h3>
            <p className="fd-note">
              Representative written reactions from individual profiles
            </p>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <SlidingPills
              items={moodPillItems}
              value={mood}
              onChange={(val) => {
                pick(val);
                setPage(0);
              }}
              ariaLabel="Filter feedback by sentiment"
              layoutId="feedback-mood-pills"
              size="sm"
              variant="chips"
            />
            <select
              aria-label="Audience group"
              value={group}
              onChange={(e) => {
                filter(e.target.value);
                setPage(0);
              }}
              style={{
                margin: 0,
                width: "auto",
                minWidth: 155,
                minHeight: 34,
                fontSize: 12.5,
                padding: "5px 10px",
              }}
            >
              <option value="">All archetypes</option>
              {groups.map((g, i) => (
                <option key={i} value={i}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="fs-row fs-wrap" style={{ marginBottom: 14, gap: 8 }}>
          <div
            style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}
          >
            <Search
              size={14}
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--muted-2)",
                pointerEvents: "none",
              }}
            />
            <input
              aria-label="Find profiles"
              type="search"
              placeholder="Search quotes, names, or goals…"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                setPage(0);
              }}
              style={{
                margin: 0,
                paddingLeft: 32,
                minHeight: 34,
                fontSize: 13,
              }}
            />
          </div>
          {(group || mood || query) && (
            <button
              type="button"
              className="fs-btn fs-btn-ghost fs-btn-sm"
              onClick={() => {
                filter("");
                pick("");
                search("");
                setPage(0);
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        {!pageItems.length ? (
          <div className="fs-callout" data-tone="neutral">
            <span>No simulated reactions match these filters.</span>
          </div>
        ) : (
          <StaggerGrid
            key={`${currentPage}-${mood}-${group}-${query}`}
            cols={2}
            gap="md"
          >
            {pageItems.map(
              ({ profile: p, group: g, id, response: r }, idx) => {
                const moodVal = r?.sentiment ?? "unrated";
                const recKey = [id, trial, arm].join(".");
                const matchedTheme = themeByKey.get(recKey);
                return (
                  <StaggerItem key={id} index={idx}>
                    <article className="fs-feedback-card">
                      <div className="fs-feedback-head">
                        <div className="fs-row">
                          <AvatarInitials
                            name={p?.name || `P${id}`}
                            size="md"
                          />
                          <div style={{ minWidth: 0 }}>
                            <strong
                              style={{
                                color: "var(--ink)",
                                fontSize: 14,
                                display: "block",
                              }}
                            >
                              {p?.name || "Profile " + id}
                              {p?.age_band ? `, ${p.age_band}` : ""}
                            </strong>
                            <span
                              className="fd-note"
                              style={{ fontSize: 12.5 }}
                            >
                              {[groups[g]?.name, p?.location]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                        </div>
                        <StatusPill tone={MOOD_TONE[moodVal] ?? "neutral"}>
                          {capitalize(moodVal)}
                        </StatusPill>
                      </div>

                      <p className="fs-feedback-quote">
                        {r?.reason
                          ? `“${r.reason}”`
                          : "No written reason recorded."}
                      </p>

                      <div className="fs-feedback-meta">
                        {r?.choice && (
                          <StatusPill
                            tone={choicePillTone(r.choice)}
                            icon={choiceIcon(r.choice)}
                          >
                            {capitalize(r.choice)}
                          </StatusPill>
                        )}
                        {matchedTheme && (
                          <StatusPill tone="neutral">
                            Mentions: {matchedTheme}
                          </StatusPill>
                        )}
                        {r?.willingness_to_pay != null && r.wtp_currency && (
                          <StatusPill tone="sky">
                            WTP {money(r.willingness_to_pay, r.wtp_currency)}
                          </StatusPill>
                        )}
                        {r?.recommendation != null && (
                          <StatusPill tone="neutral">
                            {r.recommendation}/10
                          </StatusPill>
                        )}
                      </div>

                      <details style={{ marginTop: 2 }}>
                        <summary style={{ fontSize: 12 }}>
                          Context & cross-offer replay
                        </summary>
                        <div
                          className="fs-stack"
                          style={{ gap: 6, marginTop: 8, fontSize: 12.5 }}
                        >
                          {r?.understood && (
                            <p>
                              <b>Interpretation:</b> {r.understood}
                            </p>
                          )}
                          {r?.unclear && (
                            <p>
                              <b>Unclear:</b> {r.unclear}
                            </p>
                          )}
                          {r?.passage && (
                            <p className="fd-note">
                              Cited offer detail · {r.passage}
                            </p>
                          )}
                          <p className="fd-note">
                            Profile {id} · Income{" "}
                            {money(p?.annual_income, p?.income_currency)}
                          </p>
                          <div className="fd-replay">
                            <b>
                              Same profile across offers · Trial {trial + 1}
                            </b>
                            {run.data.snapshot.rows.map((offer, a) => {
                              const answer: RecordEntry | undefined =
                                run.data.records[[id, trial, a].join(".")];
                              return (
                                <div
                                  key={a}
                                  className={a === arm ? "fd-current" : ""}
                                >
                                  <strong>{offer.name}</strong>
                                  <span>
                                    {answer?.choice ?? "Missing"} ·{" "}
                                    {money(
                                      answer?.willingness_to_pay,
                                      answer?.wtp_currency,
                                    )}{" "}
                                    WTP
                                  </span>
                                  <span>{answer?.reason}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </details>
                    </article>
                  </StaggerItem>
                );
              },
            )}
          </StaggerGrid>
        )}

        <div className="fs-card-foot" style={{ flexWrap: "wrap" }}>
          <span className="fd-note fs-tabular">
            Showing{" "}
            {filtered.length
              ? `${currentPage * PAGE_SIZE + 1}–${Math.min(
                  (currentPage + 1) * PAGE_SIZE,
                  filtered.length,
                )}`
              : "0"}{" "}
            of {filtered.length} reactions
          </span>
          <div className="fs-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="fs-btn fs-btn-secondary fs-btn-sm"
              disabled={currentPage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Prev
            </button>
            <span
              className="fd-note fs-tabular"
              style={{ minWidth: 90, textAlign: "center" }}
            >
              Page {currentPage + 1} of {totalPages}
            </span>
            <button
              type="button"
              className="fs-btn fs-btn-secondary fs-btn-sm"
              disabled={currentPage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="Next page"
            >
              Next
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </LiftCard>
    </div>
  );
}

function DeepAnalysis({
  run,
  base,
  arm,
  people,
  replies,
  indicators,
  indicatorsError,
  baseline,
  baselineFailed,
  clusters,
  pendingThemes,
  themeIssue,
  onDiscoverThemes,
  onInspectSegment,
}: {
  run: Run;
  base: string;
  arm: number;
  people: Person[];
  replies: RecordEntry[];
  indicators?: Indicator[];
  indicatorsError: string;
  baseline?: Baseline;
  baselineFailed: boolean;
  clusters?: Clusters;
  pendingThemes: boolean;
  themeIssue: string;
  onDiscoverThemes: () => void;
  onInspectSegment: (group: number) => void;
}) {
  const [report, setReport] = useState<Diagnostic | undefined>(
    run.data.diagnostic,
  );
  const [diagPending, setDiagPending] = useState(false);
  const [diagError, setDiagError] = useState("");

  async function generateDiagnosis() {
    setDiagPending(true);
    setDiagError("");
    try {
      setReport(await request<Diagnostic>(base + "/diagnostic", "POST", {}));
    } catch (e) {
      setDiagError((e as Error).message);
    } finally {
      setDiagPending(false);
    }
  }

  const current = indicators?.[arm];
  const reference = indicators?.[0];
  const num = (row: Indicator | undefined, key: string): number | null =>
    row && typeof row[key] === "number" && Number.isFinite(row[key] as number)
      ? (row[key] as number)
      : null;

  const formatMetric = (row: Indicator | undefined, k: string, s: string) => {
    if (!row) return "—";
    if (k === "bimodal") {
      return row[k] == null ? "—" : row[k] ? "Yes" : "No";
    }
    const v = num(row, k);
    if (v == null) return "—";
    if (k === "meanWtp") return money(v, String(row.wtpCurrency ?? ""));
    return format(v, 3) + s;
  };

  const simNps = num(current, "recommendation") ?? nps(replies);
  const churnRisk = num(current, "churnRisk");
  const polarization = num(current, "polarization");
  const loyaltyParadox = num(current, "loyaltyParadox");
  const incomeCorr = num(current, "incomeCorrelation");
  const revSentiment = num(current, "revenueSentiment");
  const matchedCount = num(current, "matched");
  const backendSegments = Array.isArray(current?.segment_risk)
    ? current.segment_risk
    : [];

  const npsDelta =
    baseline?.nps != null && simNps != null ? simNps - baseline.nps : null;
  const verdictTone = recommendationTone(run.data.advice?.recommendation);
  const [headline, restSummary] = splitHeadline(
    report?.summary || run.analysis.verdict || "",
  );

  const polarizationLabel =
    polarization == null
      ? "awaiting data"
      : polarization >= 0.55
        ? "bimodal / polarized"
        : polarization >= 0.35
          ? "moderate spread"
          : "tight consensus";

  const segmentRows = run.data.design.groups.map((group, g) => {
    const members = people.filter((p) => p.group === g);
    const pool = responses(members);
    const existing = responses(
      members.filter((p) => p.profile?.relationship === "existing"),
    );
    const score = meanSentiment(pool);
    const lost = existing.filter((x) =>
      ["leave", "reduce"].includes(x.engagement ?? ""),
    ).length;
    const churnVal =
      !existing.length ||
      existing.some((x) => !x.engagement || x.engagement === "unknown")
        ? null
        : (100 * lost) / existing.length;
    const intentVal = pool.length
      ? (100 *
          pool.filter((r) => ["accept", "buy"].includes(r.choice)).length) /
        pool.length
      : null;

    let statusLabel = "No data";
    let statusTone: Tone = "neutral";
    if (score != null || churnVal != null) {
      if (
        (churnVal != null && churnVal >= 40) ||
        (score != null && score <= -0.35)
      ) {
        statusLabel = "Critical risk";
        statusTone = "rose";
      } else if (
        (churnVal != null && churnVal >= 20) ||
        (score != null && score < 0)
      ) {
        statusLabel = "At risk";
        statusTone = "amber";
      } else if (score != null && score >= 0.35) {
        statusLabel = "Strong positive";
        statusTone = "positive";
      } else if (score != null && score > 0) {
        statusLabel = "Positive";
        statusTone = "cobalt";
      } else {
        statusLabel = "Neutral";
        statusTone = "neutral";
      }
    }

    return {
      group,
      g,
      answered: pool.length,
      total: members.length,
      intentVal,
      score,
      segNps: nps(pool),
      churnVal,
      wtp: averageWtp(pool),
      statusLabel,
      statusTone,
    };
  });

  const highestRisk = [...segmentRows]
    .filter(
      (s) =>
        (s.churnVal != null && s.churnVal >= 10) ||
        (s.score != null && s.score < 0),
    )
    .sort((a, b) => {
      const churnDiff = (b.churnVal ?? -1) - (a.churnVal ?? -1);
      if (churnDiff !== 0) return churnDiff;
      return (a.score ?? 1) - (b.score ?? 1);
    })[0];

  const themeRows = (clusters?.groups ?? []).map((x, i) => {
    const keyReplies = x.keys.flatMap((k) => {
      const r = run.data.records[k] as RecordEntry | undefined;
      return r ? [r] : [];
    });
    const avgScore = meanSentiment(keyReplies);
    const counts = {
      positive: keyReplies.filter((r) => r.sentiment === "positive").length,
      negative: keyReplies.filter((r) => r.sentiment === "negative").length,
      mixed: keyReplies.filter((r) => r.sentiment === "mixed").length,
    };
    let tone: Tone = "neutral";
    let label = "Neutral";
    if (avgScore != null) {
      if (avgScore >= 0.25) {
        tone = "positive";
        label = "Positive";
      } else if (avgScore <= -0.25) {
        tone = "rose";
        label = "Negative";
      } else {
        tone = "amber";
        label = "Mixed";
      }
    } else if (
      counts.positive > counts.negative &&
      counts.positive > counts.mixed
    ) {
      tone = "positive";
      label = "Positive";
    } else if (
      counts.negative > counts.positive &&
      counts.negative > counts.mixed
    ) {
      tone = "rose";
      label = "Negative";
    } else if (
      counts.mixed > 0 ||
      (counts.positive > 0 && counts.negative > 0)
    ) {
      tone = "amber";
      label = "Mixed";
    }
    return {
      key: i,
      label: x.label || `Theme ${i + 1}`,
      mentions: x.keys.length,
      quote: x.quote,
      tone,
      toneLabel: label,
    };
  });
  const maxMentions = Math.max(1, ...themeRows.map((t) => t.mentions));

  return (
    <div className="fs-stack">
      <div
        className="fs-banner-verdict"
        data-tone={verdictTone}
        style={{ flexDirection: "column", gap: 16 }}
      >
        <div
          className="fs-row"
          style={{ alignItems: "flex-start", gap: 14, width: "100%" }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "var(--radius-md)",
              display: "grid",
              placeItems: "center",
              background: "rgba(255,255,255,0.75)",
              border: "1px solid var(--line)",
              color:
                verdictTone === "positive"
                  ? "var(--emerald-ink)"
                  : verdictTone === "rose"
                    ? "var(--rose-ink)"
                    : "var(--amber-ink)",
              flexShrink: 0,
            }}
          >
            {verdictTone === "positive" ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} aria-hidden="true" />
            )}
          </div>
          <div className="fs-grow">
            <div className="fs-row fs-wrap" style={{ gap: 8, marginBottom: 6 }}>
              <span className="fs-kicker" style={{ color: "var(--muted)" }}>
                Executive diagnostic
              </span>
              {run.data.advice?.recommendation && (
                <StatusPill tone={verdictTone}>
                  {run.data.advice.recommendation}
                </StatusPill>
              )}
              <StatusPill tone="neutral">
                {matchedCount != null
                  ? `${matchedCount} matched profiles`
                  : `${replies.length} responses`}
              </StatusPill>
            </div>
            <h3
              style={{ fontSize: 20, lineHeight: 1.25, color: "var(--ink)" }}
            >
              {headline || run.analysis.verdict || "Diagnostic pending"}
            </h3>
            {restSummary && (
              <p
                style={{
                  marginTop: 8,
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  color: "var(--ink-2)",
                }}
              >
                {restSummary}
              </p>
            )}
            {!report && run.state === "complete" && (
              <div className="fs-row fs-wrap" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="secondary fs-btn fs-btn-secondary fs-btn-sm"
                  disabled={diagPending}
                  onClick={generateDiagnosis}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  {diagPending ? "Preparing diagnosis…" : "Generate diagnosis"}
                </button>
                <span className="fd-note">
                  One model call using aggregate results and themes.
                </span>
                {diagError && <span role="alert">{diagError}</span>}
              </div>
            )}
          </div>
        </div>

        <div
          className="fs-kpi-strip"
          style={{
            width: "100%",
            boxShadow: "none",
            background: "rgba(255,255,255,0.82)",
          }}
        >
          <div>
            <span
              className="fs-kpi-label"
              style={{
                textTransform: "uppercase",
                fontSize: 11,
                letterSpacing: "0.05em",
              }}
            >
              Net Promoter Score
            </span>
            <div
              className="fs-kpi-row"
              style={{ marginTop: 4, justifyContent: "flex-start", gap: 8 }}
            >
              <span className="fs-kpi-value" style={{ fontSize: 20 }}>
                {simNps != null ? (
                  <NumberTicker value={simNps} decimals={0} sign />
                ) : (
                  "—"
                )}
              </span>
              {npsDelta != null ? (
                <span className="fd-note fs-tabular">
                  from {format(baseline?.nps, 0)} baseline
                </span>
              ) : (
                <span className="fd-note">simulated</span>
              )}
            </div>
          </div>
          <div>
            <span
              className="fs-kpi-label"
              style={{
                textTransform: "uppercase",
                fontSize: 11,
                letterSpacing: "0.05em",
              }}
            >
              Churn risk rate
            </span>
            <div
              className="fs-kpi-row"
              style={{ marginTop: 4, justifyContent: "flex-start", gap: 8 }}
            >
              <span className="fs-kpi-value" style={{ fontSize: 20 }}>
                {churnRisk != null ? (
                  <NumberTicker value={churnRisk} decimals={1} suffix="%" />
                ) : (
                  "—"
                )}
              </span>
              <span className="fd-note">existing customers</span>
            </div>
          </div>
          <div>
            <span
              className="fs-kpi-label"
              style={{
                textTransform: "uppercase",
                fontSize: 11,
                letterSpacing: "0.05em",
              }}
            >
              Market polarization
            </span>
            <div
              className="fs-kpi-row"
              style={{ marginTop: 4, justifyContent: "flex-start", gap: 8 }}
            >
              <span className="fs-kpi-value" style={{ fontSize: 20 }}>
                {polarization != null ? (
                  <NumberTicker value={polarization} decimals={2} />
                ) : (
                  "—"
                )}
              </span>
              <span className="fd-note">{polarizationLabel}</span>
            </div>
          </div>
          <div>
            <span
              className="fs-kpi-label"
              style={{
                textTransform: "uppercase",
                fontSize: 11,
                letterSpacing: "0.05em",
              }}
            >
              Loyalty paradox
            </span>
            <div
              className="fs-kpi-row"
              style={{ marginTop: 4, justifyContent: "flex-start", gap: 8 }}
            >
              <span className="fs-kpi-value" style={{ fontSize: 20 }}>
                {loyaltyParadox != null ? (
                  <NumberTicker value={loyaltyParadox} decimals={1} suffix="%" />
                ) : (
                  "—"
                )}
              </span>
              <span className="fd-note">unhappy but staying</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fs-grid fs-grid-2">
        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Diagnostic signals</h3>
              <p className="fd-note">
                Matched indicators computed across all trials
              </p>
            </div>
            <StatusPill tone="neutral">Matched</StatusPill>
          </div>

          {indicatorsError ? (
            <p role="alert">{indicatorsError}</p>
          ) : !indicators ? (
            <div className="fs-stack" style={{ gap: 12 }}>
              <ShimmerBar height={16} />
              <ShimmerBar height={16} width="82%" />
              <ShimmerBar height={16} width="90%" />
              <ShimmerBar height={60} />
            </div>
          ) : (
            <div className="fs-stack" style={{ gap: 16 }}>
              <div>
                <div className="fs-between" style={{ marginBottom: 6 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Net Promoter Score
                  </strong>
                  <span className="fs-tabular" style={{ fontSize: 13 }}>
                    <strong>
                      {simNps != null
                        ? `${simNps > 0 ? "+" : ""}${format(simNps, 1)}`
                        : "—"}
                    </strong>
                    {npsDelta != null && (
                      <span className="fd-note">
                        {" "}
                        ({npsDelta > 0 ? "+" : ""}
                        {format(npsDelta, 1)} vs baseline)
                      </span>
                    )}
                  </span>
                </div>
                {simNps != null ? (
                  <ToleranceGauge
                    value={simNps}
                    target={baseline?.nps ?? 0}
                    min={-100}
                    max={100}
                    tone={
                      simNps >= 30
                        ? "positive"
                        : simNps >= 0
                          ? "amber"
                          : "rose"
                    }
                    leftLabel="-100 detractors"
                    centerLabel="0"
                    rightLabel="+100 promoters"
                    ariaLabel={`Simulated NPS ${format(simNps, 1)}`}
                  />
                ) : (
                  <p className="fd-note">
                    Requires complete recommendation ratings.
                  </p>
                )}
              </div>

              <div>
                <div className="fs-between" style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Churn risk rate
                  </strong>
                  <span className="fs-tabular" style={{ fontSize: 13 }}>
                    <strong>
                      {churnRisk != null ? `${format(churnRisk, 1)}%` : "—"}
                    </strong>{" "}
                    <span className="fd-note">leave or reduce</span>
                  </span>
                </div>
                <MiniMeter
                  value={churnRisk ?? 0}
                  max={100}
                  tone={
                    (churnRisk ?? 0) >= 30
                      ? "rose"
                      : (churnRisk ?? 0) >= 15
                        ? "amber"
                        : "positive"
                  }
                  height={8}
                  ariaLabel="Churn risk rate"
                />
              </div>

              <div>
                <div className="fs-between" style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Market polarization
                  </strong>
                  <span className="fs-tabular" style={{ fontSize: 13 }}>
                    <strong>
                      {polarization != null ? format(polarization, 2) : "—"}
                    </strong>{" "}
                    <span className="fd-note">{polarizationLabel}</span>
                  </span>
                </div>
                <MiniMeter
                  value={polarization ?? 0}
                  max={1}
                  tone="amber"
                  height={8}
                  ariaLabel="Market polarization"
                />
              </div>

              <div>
                <div className="fs-between" style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Loyalty paradox
                  </strong>
                  <span className="fs-tabular" style={{ fontSize: 13 }}>
                    <strong
                      style={{
                        color:
                          (loyaltyParadox ?? 0) >= 20
                            ? "var(--rose-ink)"
                            : "var(--ink)",
                      }}
                    >
                      {loyaltyParadox != null
                        ? `${format(loyaltyParadox, 1)}%`
                        : "—"}
                    </strong>{" "}
                    <span className="fd-note">unhappy but staying</span>
                  </span>
                </div>
                <MiniMeter
                  value={loyaltyParadox ?? 0}
                  max={100}
                  tone={(loyaltyParadox ?? 0) >= 25 ? "rose" : "amber"}
                  height={8}
                  ariaLabel="Loyalty paradox"
                />
              </div>

              <div
                className="fs-grid fs-grid-2"
                data-gap="sm"
                style={{ marginTop: "auto" }}
              >
                <div className="fs-card-flat">
                  <span
                    className="fs-kpi-label"
                    style={{
                      textTransform: "uppercase",
                      fontSize: 10.5,
                      letterSpacing: "0.05em",
                    }}
                  >
                    Income vs sentiment
                  </span>
                  <div className="fs-between" style={{ marginTop: 6 }}>
                    <strong
                      className="fs-tabular"
                      style={{ fontSize: 18, color: "var(--ink)" }}
                    >
                      {incomeCorr != null
                        ? `${incomeCorr > 0 ? "+" : ""}${format(incomeCorr, 2)}`
                        : "—"}
                    </strong>
                    <StatusPill
                      tone={
                        incomeCorr == null
                          ? "neutral"
                          : incomeCorr >= 0.15
                            ? "positive"
                            : incomeCorr <= -0.15
                              ? "rose"
                              : "amber"
                      }
                    >
                      {incomeCorr == null
                        ? "N/A"
                        : incomeCorr >= 0.15
                          ? "Positive"
                          : incomeCorr <= -0.15
                            ? "Negative"
                            : "Flat"}
                    </StatusPill>
                  </div>
                  <p className="fd-note" style={{ marginTop: 6, fontSize: 12 }}>
                    {incomeCorr == null
                      ? "Needs complete scores across 3+ observed income bands."
                      : incomeCorr >= 0.15
                        ? "Higher-income bands react more favorably."
                        : incomeCorr <= -0.15
                          ? "Lower-income bands react more favorably."
                          : "Weak relationship across observed income bands."}
                  </p>
                </div>

                <div className="fs-card-flat">
                  <span
                    className="fs-kpi-label"
                    style={{
                      textTransform: "uppercase",
                      fontSize: 10.5,
                      letterSpacing: "0.05em",
                    }}
                  >
                    Revenue-weighted sentiment
                  </span>
                  <div className="fs-between" style={{ marginTop: 6 }}>
                    <strong
                      className="fs-tabular"
                      style={{ fontSize: 18, color: "var(--ink)" }}
                    >
                      {revSentiment != null
                        ? `${revSentiment > 0 ? "+" : ""}${format(revSentiment, 2)}`
                        : "—"}
                    </strong>
                    <StatusPill
                      tone={
                        revSentiment == null
                          ? "neutral"
                          : revSentiment >= 0.15
                            ? "positive"
                            : revSentiment <= -0.15
                              ? "rose"
                              : "amber"
                      }
                    >
                      {revSentiment == null
                        ? "N/A"
                        : revSentiment >= 0.15
                          ? "Positive"
                          : revSentiment <= -0.15
                            ? "Negative"
                            : "Flat"}
                    </StatusPill>
                  </div>
                  <p className="fd-note" style={{ marginTop: 6, fontSize: 12 }}>
                    {revSentiment == null
                      ? "Requires observed band revenue per customer."
                      : revSentiment >= 0.15
                        ? "Higher-revenue bands lean favorable."
                        : revSentiment <= -0.15
                          ? "Dollars at stake skew skeptical."
                          : "Dollars at stake sit near neutral."}
                  </p>
                </div>
              </div>

              {typeof current?.segmentRisk === "string" && (
                <p className="fd-note">
                  Segment risk · {current.segmentRisk}.
                </p>
              )}

              <details>
                <summary style={{ fontSize: 12.5 }}>
                  View all {scorecard.length} matched indicators
                </summary>
                <div className="fd-measures" style={{ marginTop: 10 }}>
                  {scorecard.map(([key, label, suffix]) => (
                    <article key={key}>
                      <span>{label}</span>
                      <strong>{formatMetric(current, key, suffix)}</strong>
                      {key === "recommendation" && current && (
                        <small>
                          {String(current.ratingResponses ?? "—")} of{" "}
                          {String(current.matched ?? "—")} rated
                          {typeof current.ratedSubsetNps === "number" &&
                            " · Rated subset " +
                              format(current.ratedSubsetNps, 2)}
                        </small>
                      )}
                      {arm > 0 && reference && (
                        <small>
                          Baseline · {formatMetric(reference, key, suffix)}
                        </small>
                      )}
                    </article>
                  ))}
                </div>
              </details>
            </div>
          )}
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Segment classification</h3>
              <p className="fd-note">
                Where each archetype lands (click a row to read reactions)
              </p>
            </div>
            <StatusPill tone="neutral">
              {run.data.design.groups.length} segments
            </StatusPill>
          </div>
          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Segment</th>
                  <th className="num">Weight</th>
                  <th className="num">Sentiment</th>
                  <th className="num">Churn</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {segmentRows.map((s) => (
                  <tr
                    key={s.g}
                    style={{ cursor: "pointer" }}
                    onClick={() => onInspectSegment(s.g)}
                  >
                    <td>
                      <button
                        type="button"
                        className="fd-link"
                        style={{
                          padding: 0,
                          fontWeight: 620,
                          color: "var(--ink)",
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectSegment(s.g);
                        }}
                      >
                        {s.group.name}
                      </button>
                      <div className="fd-note" style={{ fontSize: 12 }}>
                        {s.answered}/{s.total} answered · WTP {s.wtp}
                      </div>
                    </td>
                    <td className="num">{s.group.weight}%</td>
                    <td className="num">
                      {s.score != null
                        ? `${s.score > 0 ? "+" : ""}${format(s.score, 2)}`
                        : "—"}
                    </td>
                    <td className="num">
                      {s.churnVal != null ? `${format(s.churnVal, 0)}%` : "—"}
                    </td>
                    <td>
                      <StatusPill tone={s.statusTone}>
                        {s.statusLabel}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {highestRisk && (
            <div
              className="fs-callout"
              data-tone="amber"
              style={{ marginTop: 14 }}
            >
              <AlertTriangle
                size={15}
                aria-hidden="true"
                style={{ flexShrink: 0, marginTop: 2 }}
              />
              <span>
                <strong>{highestRisk.group.name}</strong> carries the highest
                observed risk signal
                {highestRisk.churnVal != null
                  ? ` (${format(highestRisk.churnVal, 0)}% existing-customer churn risk`
                  : " ("}
                {highestRisk.score != null
                  ? `${highestRisk.churnVal != null ? ", " : ""}sentiment ${
                      highestRisk.score > 0 ? "+" : ""
                    }${format(highestRisk.score, 2)}`
                  : ""}
                ) at {highestRisk.group.weight}% assumed weight.
              </span>
            </div>
          )}

          {backendSegments.length > 0 && (
            <div className="fd-segments" style={{ marginTop: 14 }}>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>
                Segment risk (all trials)
              </h4>
              <div className="fs-stack" style={{ gap: 6 }}>
                {backendSegments.map((segment) => (
                  <p key={segment.group} style={{ fontSize: 13 }}>
                    <b>
                      {segment.name} · {segment.risk}
                    </b>{" "}
                    Buy {format(segment.buy)}% · NPS {format(segment.nps)} ·
                    Flight {format(segment.flight)}%
                  </p>
                ))}
              </div>
            </div>
          )}

          <details style={{ marginTop: 12 }}>
            <summary style={{ fontSize: 12.5 }}>
              Full segment risk matrix (intent, NPS, WTP)
            </summary>
            <div className="fs-table-wrap" style={{ marginTop: 8 }}>
              <table className="fs-table">
                <thead>
                  <tr>
                    <th>Segment</th>
                    <th className="num">Intent</th>
                    <th className="num">NPS</th>
                    <th className="num">Mean WTP (n)</th>
                  </tr>
                </thead>
                <tbody>
                  {segmentRows.map((s) => (
                    <tr key={s.g}>
                      <td>{s.group.name}</td>
                      <td className="num">
                        {s.intentVal != null
                          ? `${format(s.intentVal, 1)}%`
                          : "—"}
                      </td>
                      <td className="num">{format(s.segNps)}</td>
                      <td className="num">{s.wtp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </LiftCard>
      </div>

      {report && (report.risks.length > 0 || report.opportunities.length > 0) && (
        <div className="fs-grid fs-grid-2">
          <LiftCard accent="rose" padding="md">
            <h3 style={{ marginBottom: 10 }}>Diagnostic risks</h3>
            <div className="fs-stack" style={{ gap: 8 }}>
              {report.risks.map((item, i) => (
                <p key={i} style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                  {item}
                </p>
              ))}
            </div>
          </LiftCard>
          <LiftCard accent="emerald" padding="md">
            <h3 style={{ marginBottom: 10 }}>Diagnostic opportunities</h3>
            <div className="fs-stack" style={{ gap: 8 }}>
              {report.opportunities.map((item, i) => (
                <p key={i} style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                  {item}
                </p>
              ))}
            </div>
            <p className="fd-note" style={{ marginTop: "auto", paddingTop: 10 }}>
              {report.uncertainty} · {report.model}
            </p>
          </LiftCard>
        </div>
      )}

      <LiftCard padding="md">
        <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h3>Reaction themes</h3>
            <p className="fd-note">
              Clustered reasons across all trials for{" "}
              <strong>{run.data.snapshot.rows[arm]?.name}</strong>
              {clusters?.model ? ` · ${clusters.model}` : ""}
            </p>
          </div>
          {clusters ? (
            <StatusPill tone="neutral">
              {themeRows.length} themes · {replies.length} reactions
            </StatusPill>
          ) : (
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              disabled={pendingThemes || !replies.length}
              onClick={onDiscoverThemes}
            >
              <Sparkles size={14} aria-hidden="true" />
              {pendingThemes ? "Grouping feedback…" : "Find themes"}
            </button>
          )}
        </div>

        {themeIssue && <p role="alert">{themeIssue}</p>}

        {clusters ? (
          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Theme</th>
                  <th>Mentions</th>
                  <th>Tone</th>
                  <th>Representative reaction</th>
                </tr>
              </thead>
              <tbody>
                {themeRows.map((t) => (
                  <tr key={t.key}>
                    <td style={{ fontWeight: 620, color: "var(--ink)" }}>
                      {t.label}
                    </td>
                    <td>
                      <div className="fs-row" style={{ gap: 10 }}>
                        <MiniMeter
                          value={t.mentions}
                          max={maxMentions}
                          tone={t.tone}
                          height={7}
                          width={96}
                          ariaLabel={`${t.label} mentions ${t.mentions}`}
                        />
                        <span
                          className="fs-tabular"
                          style={{ fontWeight: 600 }}
                        >
                          {t.mentions}
                        </span>
                      </div>
                    </td>
                    <td>
                      <StatusPill tone={t.tone}>{t.toneLabel}</StatusPill>
                    </td>
                    <td style={{ fontStyle: "italic", color: "var(--ink-2)" }}>
                      “{t.quote}”
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="fs-callout" data-tone="neutral">
            <Info
              size={15}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>
              Group this offer’s simulated feedback by wording or embeddings.
            </span>
          </div>
        )}
      </LiftCard>

      <Benchmarks
        baseline={baseline}
        score={nps(replies)}
        failed={baselineFailed}
      />
    </div>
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
  const [tab, setTab] = useState<TabKey>("results");
  const [trial, repeat] = useState(0);
  const [arm, pick] = useState(data.previous?.arm || run.analysis.winner || 1);
  const [savedBaseline, setBaseline] = useState<Baseline>();
  const [baselineFailed, setBaselineFailed] = useState(false);
  const [indicators, setIndicators] = useState<Indicator[]>();
  const [indicatorsError, setIndicatorsError] = useState("");
  const [themes, saveThemes] = useState<Record<string, Clusters>>({});
  const [pendingThemes, setPendingThemes] = useState(false);
  const [themeIssue, setThemeIssue] = useState("");

  const baseline = data.baseline ?? savedBaseline;
  const clusters = data.themes?.[arm] ?? themes[arm];
  const base = path + "/" + run.id;
  const uid = useId();

  useEffect(() => {
    function play() {
      setTab("playbook");
    }
    function results() {
      setTab("results");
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
        if (active) setBaselineFailed(true);
      });
    return () => {
      active = false;
    };
  }, [base, data.baseline]);

  useEffect(() => {
    let active = true;
    setIndicatorsError("");
    request<Indicator[]>(base + "/indicators")
      .then((rows) => {
        if (active) setIndicators(rows);
      })
      .catch((e) => {
        if (active) setIndicatorsError(e.message);
      });
    return () => {
      active = false;
    };
  }, [base]);

  async function discoverThemes() {
    setPendingThemes(true);
    setThemeIssue("");
    try {
      const result = await request<Clusters>(
        base + "/themes?arm=" + arm,
        "POST",
        {},
      );
      saveThemes((old) => ({ ...old, [arm]: result }));
    } catch (e) {
      setThemeIssue((e as Error).message);
    } finally {
      setPendingThemes(false);
    }
  }

  const people = useMemo(
    () =>
      design.groups.flatMap((group, g) =>
        Array.from({ length: group.size }, (_, i) => {
          const pid = g + "." + i;
          return {
            id: pid,
            group: g,
            profile: records[pid] as RecordEntry | undefined,
            response: records[pid + "." + trial + "." + arm] as
              | RecordEntry
              | undefined,
          };
        }),
      ),
    [design.groups, records, trial, arm],
  );
  const replies = responses(people);
  const profiledCount = people.filter((p) => p.profile).length;
  const durationLabel = formatDuration(data.inference_seconds);
  const items = sources
    .flatMap((s) => s.items ?? [])
    .filter((x) => x.measure && x.amount != null);

  const previous = data.previous;
  const changedCount = previous
    ? Object.entries(previous.choices).filter(([key, choice]) => {
        const response = records[key + "." + previous.arm];
        return response && response.choice !== choice;
      }).length
    : 0;

  const tabItems: TabItem[] = [
    { id: "company", label: "Company Intel", controls: `${uid}-p-company` },
    {
      id: "landscape",
      label: "Market Landscape",
      controls: `${uid}-p-landscape`,
    },
    { id: "group", label: "Focus Group", controls: `${uid}-p-group` },
    {
      id: "results",
      label: "Simulation Results",
      badge: replies.length,
      controls: `${uid}-p-results`,
    },
    { id: "analysis", label: "Deep Analysis", controls: `${uid}-p-analysis` },
    {
      id: "playbook",
      label: "Strategic Playbook",
      controls: `${uid}-p-playbook`,
    },
  ];

  const comparedOffers = snapshot.rows
    .filter((_, idx) => idx !== arm)
    .map((r) => r.name);

  const runStatsChip = (
    <span className="fs-row" style={{ gap: 6, fontSize: 12.5 }}>
      <Clock size={14} aria-hidden="true" />
      <span className="fs-tabular">
        {[
          durationLabel,
          `${snapshot.rows.length} ${snapshot.rows.length === 1 ? "offer" : "offers"}`,
          `${design.repeats} ${design.repeats === 1 ? "round" : "rounds"}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </span>
  );

  const showOfferControls =
    tab === "landscape" ||
    tab === "group" ||
    tab === "results" ||
    tab === "analysis";

  return (
    <MotionShell>
      <section className="fd fs-stack" aria-label="Market report">
        <div className="fs-between fs-wrap" style={{ gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <span className="fs-kicker">
              Simulated market · {design.behavior?.toUpperCase() ?? "PURCHASE"}
            </span>
            <h2 style={{ fontSize: "clamp(19px, 2vw, 24px)", marginTop: 4 }}>
              {sources.at(-1)?.query || snapshot.objective}
            </h2>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <StatusPill tone="neutral">
              {profiledCount} profiles · {design.groups.length} segments
            </StatusPill>
            {data.advice?.recommendation && (
              <button
                type="button"
                className="fd-verdict fs-btn fs-btn-secondary fs-btn-sm"
                data-verdict={data.advice.recommendation}
                onClick={() => setTab("playbook")}
                style={{ width: "auto", margin: 0, padding: "5px 10px" }}
              >
                <StatusPill
                  tone={recommendationTone(data.advice.recommendation)}
                  dot
                >
                  {data.advice.recommendation === "Proceed"
                    ? "Proceed to validation"
                    : data.advice.recommendation}
                </StatusPill>
                <span>View playbook</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {run.analysis.rounds[0]?.shares && (
          <div className="fd-stats fd-kpis">
            {snapshot.rows.map((row, i) => (
              <div key={row.name}>
                {row.name}
                <strong>
                  {format(run.analysis.rounds[trial]?.shares?.[i])}%
                </strong>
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
          <section
            className="fd-compare fs-callout"
            data-tone="violet"
            aria-label="Revision comparison"
            style={{ flexDirection: "column", gap: 6 }}
          >
            <div className="fs-between fs-wrap" style={{ width: "100%" }}>
              <strong>Same profiles, revised offer</strong>
              <StatusPill tone="violet">
                Revision {previous.iteration}
              </StatusPill>
            </div>
            <p style={{ fontSize: 13 }}>
              Revision {previous.iteration} kept this audience fixed. Only the
              proposed offer changed, so the earlier verdict can be compared
              with the new one.
            </p>
            <div className="fs-row fs-wrap" style={{ gap: 10 }}>
              {run.analysis.rounds.map((round, i) => {
                const before = previous.shares[i];
                const after = round.shares?.[previous.arm];
                const diff = after == null ? null : after - before;
                return (
                  <span
                    key={i}
                    className="fs-row fs-tabular"
                    style={{ gap: 6, fontSize: 12.5 }}
                  >
                    <strong>Trial {i + 1}:</strong> {before}% →{" "}
                    {after == null ? "Pending" : `${after}%`}
                    {diff != null && (
                      <DeltaBadge value={diff} unit=" pp" decimals={2} />
                    )}
                  </span>
                );
              })}
              <StatusPill tone="neutral">
                {changedCount} choice{changedCount === 1 ? "" : "s"} changed
              </StatusPill>
            </div>
          </section>
        )}

        <SharedTabs
          items={tabItems.map(item => ({ ...item, tabId: `${uid}-t-${item.id}` }))}
          value={tab}
          onChange={(next) => setTab(next as TabKey)}
          ariaLabel="Report sections"
          layoutId={`report-tabs-${run.id}`}
          rightSlot={runStatsChip}
        />

        <div className="fs-banner-scenario">
          <div style={{ minWidth: 0 }}>
            <span className="fs-kicker" style={{ marginRight: 10 }}>
              Scenario tested
            </span>
            <span>
              <strong>{snapshot.rows[arm]?.name}</strong>
              {design.public_offer ? ` — ${design.public_offer}` : ""}
            </span>
            {(comparedOffers.length > 0 || data.facts.audience?.value) && (
              <p className="fd-note" style={{ marginTop: 3, fontSize: 12.5 }}>
                {comparedOffers.length > 0
                  ? `Compared with ${comparedOffers.join(", ")}.`
                  : ""}
                {data.facts.audience?.value
                  ? ` Audience: ${data.facts.audience.value}`
                  : ""}
              </p>
            )}
          </div>
          <a
            href="#evidence"
            className="fs-row"
            style={{
              gap: 4,
              color: "var(--accent-ink)",
              fontWeight: 620,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            Evidence
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>

        {showOfferControls && (
          <div className="fs-row fs-wrap" style={{ gap: 12 }}>
            <label
              className="fs-row"
              style={{
                margin: 0,
                gap: 8,
                fontSize: 13,
                color: "var(--muted)",
                fontWeight: 560,
              }}
            >
              Offer
              <select
                value={arm}
                onChange={(e) => {
                  pick(Number(e.target.value));
                  setThemeIssue("");
                }}
                disabled={pendingThemes}
                style={{
                  margin: 0,
                  width: "auto",
                  minWidth: 180,
                  minHeight: 34,
                  fontSize: 13,
                }}
              >
                {snapshot.rows.map((r, i) => (
                  <option key={i} value={i}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label
              className="fs-row"
              style={{
                margin: 0,
                gap: 8,
                fontSize: 13,
                color: "var(--muted)",
                fontWeight: 560,
              }}
            >
              Trial
              <select
                value={trial}
                onChange={(e) => repeat(Number(e.target.value))}
                style={{
                  margin: 0,
                  width: "auto",
                  minWidth: 80,
                  minHeight: 34,
                  fontSize: 13,
                }}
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

        <TabPanel panelId={`${uid}-p-${tab}`} activeKey={tab} ariaLabelledBy={`${uid}-t-${tab}`}>
          {tab === "company" && <Company run={run} sources={sources} />}

          {tab === "landscape" && (
            <div className="fs-stack">
              <Benchmarks
                baseline={baseline}
                score={nps(replies)}
                failed={baselineFailed}
              />

              <LiftCard padding="md">
                <div className="fs-card-head">
                  <div>
                    <h3>Reported customer behavior</h3>
                    <p className="fd-note">
                      Attributable, dated retention, churn, or conversion rates
                    </p>
                  </div>
                  <StatusPill tone="positive">
                    {baseline?.behavior?.length ?? 0} records
                  </StatusPill>
                </div>
                {baseline?.behavior?.length ? (
                  <StaggerGrid
                    cols={baseline.behavior.length >= 3 ? 3 : "auto"}
                    gap="sm"
                  >
                    {baseline.behavior.map((x, i) => (
                      <StaggerItem key={i} index={i}>
                        <div
                          className="fs-card-flat"
                          style={{ height: "100%" }}
                        >
                          <div
                            className="fs-between"
                            style={{ marginBottom: 4 }}
                          >
                            <b
                              style={{
                                textTransform: "capitalize",
                                fontSize: 13,
                              }}
                            >
                              {x.metric}
                            </b>
                            <StatusPill tone="neutral">{x.period}</StatusPill>
                          </div>
                          <div className="fs-kpi-value" style={{ fontSize: 22 }}>
                            {format(x.value, 2)}%
                          </div>
                          <p style={{ marginTop: 6, fontSize: 13 }}>{x.quote}</p>
                          <div style={{ marginTop: 8, fontSize: 12.5 }}>
                            <Ref url={x.url}>{x.source}</Ref>
                          </div>
                        </div>
                      </StaggerItem>
                    ))}
                  </StaggerGrid>
                ) : (
                  <p className="fd-note">
                    No attributable, dated behavioral benchmarks were captured.
                    Include a source naming the company, metric, period and
                    rate.
                  </p>
                )}
              </LiftCard>

              <div className="fs-grid fs-grid-2">
                <LiftCard padding="md">
                  <div className="fs-card-head">
                    <h3>Reported financials</h3>
                    <StatusPill tone="cobalt">{items.length} lines</StatusPill>
                  </div>
                  {sources.map((s) => (
                    <FilingIndicators key={s.id} items={s.items ?? []} />
                  ))}
                  {items.length ? (
                    <div className="fs-table-wrap">
                      <table className="fs-table">
                        <thead>
                          <tr>
                            <th>Issuer & metric</th>
                            <th className="num">Amount</th>
                            <th>Period</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((v, i) => (
                            <tr key={i}>
                              <td>
                                <Ref url={v.url}>
                                  {v.issuer} · {v.measure}
                                </Ref>
                              </td>
                              <td className="num">
                                {money(v.amount, v.unit)}
                              </td>
                              <td className="fs-tabular">
                                {v.start} – {v.period}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="fd-note">
                      No reported company financials were frozen with this
                      simulation.
                    </p>
                  )}
                </LiftCard>

                <LiftCard padding="md">
                  <div className="fs-card-head">
                    <h3>Reported economics</h3>
                    <StatusPill tone="violet">
                      {baseline?.economics?.length ?? 0} lines
                    </StatusPill>
                  </div>
                  {baseline?.economics?.length ? (
                    <div className="fs-stack" style={{ gap: 10 }}>
                      {baseline.economics.map((x, i) => (
                        <div key={i} className="fs-card-flat">
                          <div className="fs-between">
                            <b style={{ fontSize: 13 }}>
                              {[x.metric, x.cadence, x.period]
                                .filter(Boolean)
                                .join(" · ")}
                            </b>
                            <strong
                              className="fs-tabular"
                              style={{ color: "var(--ink)" }}
                            >
                              {money(x.value, x.currency)}
                            </strong>
                          </div>
                          <p style={{ marginTop: 4, fontSize: 13 }}>
                            {x.quote}
                          </p>
                          <div style={{ marginTop: 4, fontSize: 12.5 }}>
                            <Ref url={x.url}>{x.source}</Ref>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="fd-note">
                      No dated company amounts with explicit currency were
                      found. Include a source reporting average revenue per
                      user, acquisition cost or unit cost.
                    </p>
                  )}
                  <p
                    className="fd-note"
                    style={{ marginTop: "auto", paddingTop: 10 }}
                  >
                    Check product scope, currency and period before comparing.
                    These amounts never replace the costs you entered for the
                    offer.
                  </p>
                </LiftCard>
              </div>

              <LiftCard padding="md">
                <div className="fs-card-head">
                  <h3>Audience assumptions</h3>
                  <StatusPill tone="neutral">
                    {design.groups.length} segments
                  </StatusPill>
                </div>
                <StaggerGrid cols={2} gap="sm">
                  {design.groups.map((g, i) => (
                    <StaggerItem key={g.name} index={i}>
                      <div className="fs-card-flat" style={{ height: "100%" }}>
                        <div className="fs-between" style={{ marginBottom: 6 }}>
                          <strong style={{ color: "var(--ink)" }}>
                            {g.name}
                          </strong>
                          <StatusPill tone="cobalt">{g.weight}%</StatusPill>
                        </div>
                        <MiniMeter
                          value={g.weight}
                          max={100}
                          color={GROUP_COLORS[i % GROUP_COLORS.length]}
                          height={6}
                          ariaLabel={`${g.name} weight ${g.weight}%`}
                        />
                        <p className="fd-note" style={{ marginTop: 8 }}>
                          {g.brief}
                        </p>
                      </div>
                    </StaggerItem>
                  ))}
                </StaggerGrid>
              </LiftCard>
            </div>
          )}

          {tab === "group" && (
            <FocusGroup people={people} run={run} trial={trial} arm={arm} />
          )}

          {tab === "results" && (
            <SimulationResults
              key={`reactions-${selection.revision}-${arm}-${trial}`}
              people={people}
              run={run}
              initialGroup={selection.group}
              trial={trial}
              arm={arm}
              clusters={clusters}
            />
          )}

          {tab === "analysis" && (
            <DeepAnalysis
              run={run}
              base={base}
              arm={arm}
              people={people}
              replies={replies}
              indicators={indicators}
              indicatorsError={indicatorsError}
              baseline={baseline}
              baselineFailed={baselineFailed}
              clusters={clusters}
              pendingThemes={pendingThemes}
              themeIssue={themeIssue}
              onDiscoverThemes={discoverThemes}
              onInspectSegment={(g) => {
                showSegment((prev) => ({
                  group: String(g),
                  revision: prev.revision + 1,
                }));
                setTab("results");
              }}
            />
          )}

          {tab === "playbook" && (
            <div className="fs-stack">
              <div className="fs-callout" data-tone="neutral">
                <Info
                  size={15}
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
                <span className="fs-tabular">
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
                </span>
              </div>
              {children}
            </div>
          )}
        </TabPanel>
      </section>
    </MotionShell>
  );
}
