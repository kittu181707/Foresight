"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  FileSearch,
  FileText,
  Files,
  Folder,
  Globe,
  LoaderCircle,
  LockKeyhole,
  RotateCw,
  Search,
  Sparkles,
  SquarePen,
  Target,
  Users,
  X,
  Zap,
} from "lucide-react";
import { type Project, type Summary, request, date } from "./model";
import Provider from "./provider";
import Studio from "./studio";
import { Findings } from "./research";
import {
  AnimatedDonut,
  BaselineLeverBar,
  DriftGridBackdrop,
  MotionShell,
  NumberTicker,
  SlidingPills,
  SparkMeter,
  StackedSentimentBar,
  StatusPill,
} from "./motion-ui";

type LaunchGroup = { name: string; brief: string; weight: number };
type Launch = {
  count: number;
  behavior: string;
  offer?: string;
  groups?: LaunchGroup[];
  pricing?: import("./compare").Snapshot["inputs"];
};

const fallbackGroups: LaunchGroup[] = [
  {
    name: "Current customers",
    brief:
      "People who already use the product and will judge a change against their current habit, price and switching cost.",
    weight: 40,
  },
  {
    name: "Evaluating buyers",
    brief:
      "People comparing this offer with a named alternative and deciding whether the new terms are worth trying.",
    weight: 35,
  },
  {
    name: "Price-sensitive holdouts",
    brief:
      "People who notice the offer but delay, decline or stay with a cheaper option unless the value is unmistakable.",
    weight: 25,
  },
];

function clipOffer(text: string, limit = 400) {
  const value = text.replace(/\s+/g, " ").trim();
  if (value.length <= limit) return value;
  const window = value.slice(0, limit);
  const sentence = lastSentenceCut(window);
  if (sentence) return window.slice(0, sentence).trim();
  const cut = window.replace(/\s+\S*$/, "").trim();
  return cut || value.slice(0, limit);
}
function normalizeOffer(text: string) {
  return text.replace(/\s+/g, " ").trim();
}
function sentenceBreak(text: string, index: number) {
  if (index < 0 || index >= text.length || !".!?".includes(text[index]))
    return false;
  if (
    text[index] === "." &&
    index > 0 &&
    index + 1 < text.length &&
    /\d/.test(text[index - 1]) &&
    /\d/.test(text[index + 1])
  )
    return false;
  let cursor = index + 1;
  while (cursor < text.length && text[cursor] === " ") cursor += 1;
  if (cursor >= text.length) return true;
  const next = text[cursor];
  return /[A-Z0-9"'“(]/.test(next);
}
function lastSentenceCut(text: string) {
  let cut = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (".!?".includes(text[index]) && sentenceBreak(text, index))
      cut = index + 1;
  }
  return cut;
}
function sentenceBounds(text: string, start: number, end: number) {
  let left = 0;
  for (let cursor = start - 1; cursor >= 0; cursor -= 1) {
    if (sentenceBreak(text, cursor)) {
      left = cursor + 1;
      while (left < text.length && text[left] === " ") left += 1;
      break;
    }
  }
  let right = text.length;
  for (
    let cursor = Math.max(end - 1, start);
    cursor < text.length;
    cursor += 1
  ) {
    if (sentenceBreak(text, cursor)) {
      right = cursor + 1;
      break;
    }
  }
  return [left, right] as const;
}
function readableOfferStart(text: string) {
  const value = normalizeOffer(text);
  const trimmed = value.replace(/^["'“([]+/, "");
  return !!trimmed && !/^[a-z]/.test(trimmed);
}
function completeSentences(text: string) {
  const source = normalizeOffer(text);
  const rows: string[] = [];
  let start = 0;
  while (start < source.length) {
    const [, right] = sentenceBounds(source, start, start + 1);
    const sentence = source.slice(start, right).trim();
    if (sentence && readableOfferStart(sentence)) rows.push(sentence);
    if (right <= start) break;
    start = right;
    while (start < source.length && source[start] === " ") start += 1;
  }
  return rows;
}
function nearbyCompleteSentence(source: string, quote = "") {
  const sentences = completeSentences(source);
  if (!sentences.length) return "";
  const needle = normalizeOffer(quote);
  if (needle) {
    const contained = sentences.find(
      (sentence) => sentence.includes(needle) || needle.includes(sentence),
    );
    if (contained) return contained;
    const position = source.includes(needle) ? source.indexOf(needle) : 0;
    return [...sentences].sort(
      (left, right) =>
        Math.abs(source.indexOf(left) - position) -
        Math.abs(source.indexOf(right) - position),
    )[0];
  }
  return sentences[0];
}
function completeOffer(quote: string, source = "", limit = 400) {
  const excerpt = normalizeOffer(quote);
  const cited = normalizeOffer(source);
  let candidate = "";
  if (excerpt && cited && cited.includes(excerpt)) {
    const start = cited.indexOf(excerpt);
    const [left, right] = sentenceBounds(cited, start, start + excerpt.length);
    candidate = cited.slice(left, right).trim();
  } else if (excerpt) candidate = excerpt;
  if (
    candidate &&
    readableOfferStart(candidate) &&
    (!cited || cited.includes(candidate) || excerpt === candidate)
  )
    return clipOffer(candidate, limit);
  const nearby = cited ? nearbyCompleteSentence(cited, excerpt) : "";
  return nearby ? clipOffer(nearby, limit) : "";
}
function newsSource(item?: { kind?: string; url?: string }) {
  return (
    item?.kind === "News headline" || /news\.google\.com/i.test(item?.url || "")
  );
}
function offerSource(item?: { kind?: string; url?: string }) {
  if (!item || newsSource(item)) return false;
  return (
    item.kind === "Public page" ||
    item.kind === "Company overview · verify identity" ||
    /wikipedia\.org/i.test(item.url || "")
  );
}
function launchOffer(doc: Project) {
  const research = doc.sources.at(-1)?.research;
  const saved = doc.facts.offer?.value?.trim();
  const cited =
    doc.facts.offer?.part != null
      ? research?.items[doc.facts.offer.part]
      : undefined;
  if (saved && doc.facts.offer?.part == null) return clipOffer(saved);
  if (saved && (!research || offerSource(cited))) {
    const repaired = completeOffer(
      saved,
      cited?.excerpt || research?.identity?.excerpt || "",
    );
    if (repaired) return repaired;
  }
  if (!research) return "";
  const items = research.items ?? [];
  for (const topic of ["Product", "Business model"]) {
    const claim = (research.claims ?? []).find(
      (row) =>
        row.topic === topic &&
        offerSource(items.find((item) => item.id === row.source)),
    );
    const source = items.find((item) => item.id === claim?.source);
    const quote = completeOffer(claim?.quote || "", source?.excerpt || "");
    if (quote) return quote;
  }
  const page = items.find((item) => item.kind === "Public page")?.excerpt;
  const pageOffer = completeOffer(page || "", page || "");
  if (pageOffer) return pageOffer;
  const wiki =
    items.find(
      (item) =>
        item.kind === "Company overview · verify identity" ||
        /wikipedia\.org/i.test(item.url),
    )?.excerpt || research.identity?.excerpt;
  const wikiOffer = completeOffer(wiki || "", wiki || "");
  if (wikiOffer) return wikiOffer;
  const pricing = (research.claims ?? []).find(
    (row) =>
      row.topic === "Pricing" &&
      offerSource(items.find((item) => item.id === row.source)),
  );
  const pricingSource = items.find((item) => item.id === pricing?.source);
  return completeOffer(pricing?.quote || "", pricingSource?.excerpt || "");
}
function launchGroups(doc: Project, groups?: LaunchGroup[]) {
  const source = groups?.length
    ? groups
    : (doc.sources.at(-1)?.research?.segments ?? []).map(
        ({ name, brief, weight }) => ({ name, brief, weight }),
      );
  return source
    .map((group) => ({
      name: group.name.trim(),
      brief: group.brief.trim(),
      weight: Number(group.weight),
    }))
    .filter(
      (group) =>
        group.name &&
        group.brief &&
        Number.isInteger(group.weight) &&
        group.weight > 0,
    );
}
async function waitForResearch(id: string, revision: number) {
  const deadline = Date.now() + 12 * 60 * 1000;
  while (Date.now() < deadline) {
    const doc = await request<Project>("/" + id);
    if (
      doc.revision > revision &&
      doc.sources.some((source) => source.research)
    )
      return doc;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return null;
}
async function automatic(
  doc: Project,
  launch: Launch,
  onSaved: (p: Project) => void,
) {
  const research = doc.sources.at(-1)?.research;
  const chosen = launchGroups(doc, launch.groups);
  const offer = (launch.offer || doc.facts.offer?.value || "").trim();
  if (
    !offer ||
    !chosen.length ||
    chosen.length > launch.count ||
    chosen.reduce((sum, group) => sum + group.weight, 0) !== 100 ||
    offer === doc.question.trim()
  )
    throw new Error(
      "Add a current offer and audience groups whose weights sum to 100, then run the simulation.",
    );
  const groups = chosen.map(({ name, brief, weight }) => ({
    name,
    brief,
    weight,
    size: 1,
  }));
  for (
    let remaining = launch.count - groups.length;
    remaining > 0;
    remaining--
  ) {
    const gap = (g: (typeof groups)[number]) =>
      (launch.count * g.weight) / 100 - g.size;
    groups.reduce((best, g) => (gap(g) > gap(best) ? g : best)).size++;
  }
  const root = "/" + doc.id;
  let saved = await request<Project>(root, "PUT", {
    revision: doc.revision,
    question: doc.question,
    objective: doc.objective,
    facts: doc.facts,
    confirm: true,
  });
  onSaved(saved);
  let version = 0;
  if (launch.pricing) {
    saved = await request<Project>(root + "/compare?save=true", "POST", {
      ...launch.pricing,
      revision: saved.revision,
    });
    onSaved(saved);
    version = saved.comparisons?.at(-1)?.version ?? 0;
    if (!version)
      throw new Error("No priced comparison was saved. Review the draft.");
  }
  const preview = await request<{ id: string; revision: number }>(
    root + "/market",
    "POST",
    {
      revision: saved.revision,
      version,
      public_offer: offer,
      proposal: version ? undefined : doc.question,
      groups,
      evidence: ["purchase", "retention"].includes(launch.behavior)
        ? (research?.customer_mix?.evidence ?? null)
        : null,
      repeats: 1,
      constraint:
        version &&
        launch.pricing?.baseline.cost &&
        launch.pricing.variants[0]?.cost
          ? "contribution"
          : "none",
      automate: true,
      behavior: launch.behavior,
      industry: research?.industry?.sector || null,
      nonce: crypto.randomUUID().replaceAll("-", ""),
    },
  );
  await request(
    root + "/market/" + preview.id + "/approve?revision=" + preview.revision,
    "POST",
    {},
  );
}

const QUICK_BRANDS = [
  { label: "Consumer Tech", value: "Apple", icon: Zap },
  { label: "Music & Streaming", value: "Spotify", icon: Sparkles },
  { label: "E-Commerce", value: "Shopify", icon: Globe },
  { label: "Developer SaaS", value: "Stripe", icon: BarChart3 },
] as const;

const PREVIEW_ARCHETYPES = [
  { name: "Segment A · Convenience", pos: 63, mix: 18, neu: 11, neg: 8 },
  { name: "Segment B · Core regulars", pos: 41, mix: 25, neu: 18, neg: 16 },
  { name: "Segment C · Explorers", pos: 32, mix: 24, neu: 19, neg: 25 },
  { name: "Segment D · Value seekers", pos: 14, mix: 20, neu: 17, neg: 49 },
] as const;

function HeroPreview({
  list,
  open,
}: {
  list: Summary[];
  open: (id: string) => void;
}) {
  const [slide, setSlide] = useState("overview");
  const [activeMood, setActiveMood] = useState<string | null>(null);
  const confirmedCount = list.filter((r) => Boolean(r.confirmed)).length;
  const draftCount = list.length - confirmedCount;
  const latest = list[0];

  return (
    <div className="fs-preview-frame">
      <div className="fs-preview-card fs-stack">
        <div className="fs-between fs-wrap">
          <div className="fs-row">
            <span
              className="fs-icon-tile"
              data-tone={list.length ? "cobalt" : "violet"}
              aria-hidden
            >
              <BarChart3 size={18} />
            </span>
            <div>
              <strong className="fs-truncate">
                {list.length ? "Workspace snapshot" : "Interactive report preview"}
              </strong>
              <div className="meta fs-tabular">
                {list.length
                  ? `${list.length} saved · ${confirmedCount} confirmed · ${draftCount} draft`
                  : "Illustrative schematic · 120 profiles · 4 segments"}
              </div>
            </div>
          </div>
          <StatusPill
            tone={list.length ? "positive" : "positive"}
            dot
          >
            {list.length ? "Live workspace" : "Conditional go"}
          </StatusPill>
        </div>

        <SlidingPills
          layoutId="hero-preview-tabs"
          size="sm"
          ariaLabel="Preview mode"
          value={slide}
          onChange={setSlide}
          items={[
            { id: "overview", label: "Overview" },
            { id: "donut", label: "Mix" },
            { id: "levers", label: "Levers" },
          ]}
        />

        {slide === "overview" ? (
          <div className="fs-stack" style={{ gap: 12 }}>
            {list.length > 0 && (
              <div className="fs-tint-cobalt fs-between fs-wrap" style={{ padding: "10px 14px", borderRadius: 12 }}>
                <div>
                  <strong>Latest activity</strong>
                  <div className="meta fs-tabular">
                    Updated {date(latest.updated)}
                  </div>
                </div>
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={() => open(latest.id)}
                >
                  Resume <ArrowRight aria-hidden />
                </button>
              </div>
            )}

            <div className="fs-grid fs-grid-3" data-gap="sm">
              <div className="fs-tint-emerald" style={{ padding: "12px 12px 10px", borderRadius: 12 }}>
                <div className="fs-kpi-label">Positive</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={42} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[24, 29, 34, 38, 42]}
                    tone="positive"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">50 of 120</div>
              </div>
              <div className="fs-tint-amber" style={{ padding: "12px 12px 10px", borderRadius: 12 }}>
                <div className="fs-kpi-label">Steady</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={35} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[38, 36, 37, 35, 35]}
                    tone="amber"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">42 of 120</div>
              </div>
              <div className="fs-tint-rose" style={{ padding: "12px 12px 10px", borderRadius: 12 }}>
                <div className="fs-kpi-label">At risk</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={23} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[30, 27, 26, 24, 23]}
                    tone="rose"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">28 of 120</div>
              </div>
            </div>

            <div className="fs-stack" style={{ gap: 9 }}>
              <div className="fs-between">
                <span className="fs-kicker">Reaction by archetype</span>
                <span className="meta fs-tabular">Illustrative · not saved</span>
              </div>
              {PREVIEW_ARCHETYPES.map((row) => (
                <div key={row.name} className="fs-archetype-row">
                  <div className="fs-archetype-head">
                    <strong>{row.name}</strong>
                    <span className="meta fs-tabular">{row.pos}% positive</span>
                  </div>
                  <StackedSentimentBar
                    height={9}
                    segments={[
                      { id: "p", label: "Positive", value: row.pos, tone: "positive" },
                      { id: "m", label: "Mixed", value: row.mix, tone: "amber" },
                      { id: "n", label: "Neutral", value: row.neu, tone: "neutral" },
                      { id: "r", label: "At risk", value: row.neg, tone: "rose" },
                    ]}
                  />
                </div>
              ))}
            </div>

            <div className="fs-callout" data-tone="violet">
              <Target size={16} aria-hidden />
              <span>
                <strong>Recommendation:</strong> lead with a lower entry tier so
                value-sensitive segments stay on board.
              </span>
            </div>
          </div>
        ) : slide === "donut" ? (
          <div className="fs-donut-layout">
            <AnimatedDonut
              size={156}
              strokeWidth={20}
              centerValue="42%"
              centerLabel="Positive"
              activeId={activeMood}
              onHover={setActiveMood}
              segments={[
                { id: "pos", label: "Positive", value: 42, tone: "positive" },
                { id: "mix", label: "Mixed", value: 21, tone: "amber" },
                { id: "neu", label: "Neutral", value: 14, tone: "sky" },
                { id: "neg", label: "At risk", value: 23, tone: "rose" },
              ]}
            />
            <div className="fs-donut-legend">
              {[
                { id: "pos", label: "Positive", val: 50, pct: "42%", tone: "positive" as const },
                { id: "mix", label: "Mixed", val: 25, pct: "21%", tone: "amber" as const },
                { id: "neu", label: "Neutral", val: 17, pct: "14%", tone: "sky" as const },
                { id: "neg", label: "At risk", val: 28, pct: "23%", tone: "rose" as const },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="fs-donut-legend-row"
                  data-active={activeMood === item.id || undefined}
                  onMouseEnter={() => setActiveMood(item.id)}
                  onMouseLeave={() => setActiveMood(null)}
                >
                  <span
                    className="fs-pill-dot"
                    style={{
                      background:
                        item.tone === "positive"
                          ? "#10b981"
                          : item.tone === "amber"
                            ? "#f59e0b"
                            : item.tone === "sky"
                              ? "#0ea5e9"
                              : "#f43f5e",
                      width: 10,
                      height: 10,
                    }}
                  />
                  <span>{item.label}</span>
                  <strong>{item.val}</strong>
                  <span className="meta">{item.pct}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="fs-stack" style={{ gap: 12 }}>
            <div className="fs-between">
              <span className="fs-kicker">Isolated lever sensitivity</span>
              <StatusPill tone="cobalt">Base 38%</StatusPill>
            </div>
            <BaselineLeverBar
              label="Lower entry tier"
              value={51}
              baseline={38}
              valueLabel="51%"
              deltaLabel="+13 pts"
            />
            <BaselineLeverBar
              label="Flexible pause rules"
              value={44}
              baseline={38}
              valueLabel="44%"
              deltaLabel="+6 pts"
            />
            <BaselineLeverBar
              label="Annual bundle discount"
              value={42}
              baseline={38}
              valueLabel="42%"
              deltaLabel="+4 pts"
            />
            <BaselineLeverBar
              label="Hard cutoff date"
              value={31}
              baseline={38}
              valueLabel="31%"
              deltaLabel="-7 pts"
            />
            <p className="hint">
              Illustrative preview of how lever tests separate winners from
              churn triggers before you launch.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Home({
  list,
  open,
  create,
  busy,
  resume,
  clearResume,
  review,
}: {
  list: Summary[];
  open: (id: string) => void;
  create: (
    q: string,
    o: string,
    company: string,
    web: boolean,
    scope: { country: string; url: string },
    launch?: Launch,
    existing?: Project,
    preview?: (p: Project) => void,
  ) => void;
  busy: boolean;
  resume?: Project | null;
  clearResume: () => void;
  review: (doc: Project) => void;
}) {
  const [company, setCompany] = useState(""),
    [web, ground] = useState(true);
  const [question, setQ] = useState(""),
    [objective, setO] = useState("");
  const [auto, automaticMode] = useState(false),
    [count, number] = useState(100),
    [behavior, goal] = useState("purchase");
  const [country, region] = useState(""),
    [url, link] = useState("");
  const [draft, keep] = useState<Project>();
  const [priced, setPriced] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const [offer, setOffer] = useState("");
  const [groups, setGroups] = useState<LaunchGroup[]>(fallbackGroups);
  const [currency, setCurrency] = useState("USD");
  const [currentPrice, setCurrentPrice] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [units, setUnits] = useState("");
  const [currentCost, setCurrentCost] = useState("");
  const [newCost, setNewCost] = useState("");
  const [currentCapacity, setCurrentCapacity] = useState("");
  const [newCapacity, setNewCapacity] = useState("");
  const quick = auto && !!company.trim();
  const groupTotal = groups.reduce(
    (sum, group) => sum + Number(group.weight || 0),
    0,
  );
  const groupsReady =
    groups.length > 0 &&
    groups.length <= count &&
    groupTotal === 100 &&
    groups.every(
      (group) =>
        group.name.trim() &&
        group.brief.trim() &&
        Number.isInteger(Number(group.weight)) &&
        Number(group.weight) > 0,
    );

  useEffect(() => {
    if (!draft) return;
    const research = draft.sources.at(-1)?.research;
    setOffer(launchOffer(draft));
    setGroups(
      research?.segments.length
        ? research.segments.map(({ name, brief, weight }) => ({
            name,
            brief,
            weight,
          }))
        : fallbackGroups,
    );
  }, [draft]);

  useEffect(() => {
    if (!resume) return;
    keep(resume);
    automaticMode(true);
    setCompany(
      resume.sources.at(-1)?.research?.identity?.title ||
        resume.sources.at(-1)?.name ||
        resume.question.replace(/^Research\s+/i, ""),
    );
  }, [resume]);

  function submit(event: FormEvent, sourced = false) {
    event.preventDefault();
    const runNow = !sourced && quick;
    let pricing: Launch["pricing"];
    if (runNow && priced && behavior === "purchase") {
      pricing = {
        currency: currency.trim().toUpperCase(),
        units: Number(units),
        baseline: {
          price: currentPrice.replace(/[^0-9.]/g, ""),
          cost: currentCost.trim()
            ? currentCost.replace(/[^0-9.]/g, "")
            : null,
          capacity: currentCapacity.trim() ? Number(currentCapacity) : null,
        },
        variants: [
          {
            name: "Proposed change",
            terms: question.trim(),
            price: newPrice.replace(/[^0-9.]/g, ""),
            cost: newCost.trim() ? newCost.replace(/[^0-9.]/g, "") : null,
            capacity: newCapacity.trim() ? Number(newCapacity) : null,
          },
        ],
      };
    }
    if (question.trim() && (runNow || objective.trim()))
      create(
        question.trim(),
        runNow ? behavior + " intent vs current offer" : objective.trim(),
        company.trim(),
        web,
        { country, url: url.trim() },
        runNow
          ? { count, behavior, pricing, offer: offer.trim(), groups }
          : undefined,
        sourced ? undefined : draft,
      );
  }

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const needle = search.trim().toLocaleLowerCase();
  const results = list.filter(
    (row) =>
      (status === "all" ||
        Boolean(row.confirmed) === (status === "confirmed")) &&
      [row.question, row.objective].some((text) =>
        text.toLocaleLowerCase().includes(needle),
      ),
  );
  const confirmedTotal = list.filter((r) => Boolean(r.confirmed)).length;
  const draftTotal = list.length - confirmedTotal;
  const research = draft?.sources.at(-1)?.research;
  const audienceReady = groupsReady && !!offer.trim();
  const priceReady =
    !priced ||
    (currency.trim().length >= 3 &&
      currentPrice.trim() &&
      newPrice.trim() &&
      Number(units) >= 1);

  return (
    <div className="fs-stack">
      <DriftGridBackdrop>
        <div className="fs-hero-wrap">
          <div className="fs-hero-grid">
            <div>
              <span className="fs-eyebrow">
                <Sparkles size={14} aria-hidden /> Foresight · Evidence-backed
              </span>
              <h1 className="fs-hero-title">
                Test the market{" "}
                <span className="fs-gradient-text">before you launch.</span>
              </h1>
              <p className="fs-hero-sub">
                Type a company, read the cited profile, and simulate one decision
                with weighted synthetic segments.
              </p>

              <form
                className="fs-hero-form-card launchCard"
                onSubmit={(event) => {
                  if (draft && question.trim()) submit(event);
                  else event.preventDefault();
                }}
              >
                {!draft ? (
                  <>
                    <div className="launchCommand">
                      <label>
                        Company
                        <input
                          disabled={busy}
                          value={company}
                          maxLength={400}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder="Apple, Spotify, Shopify"
                          autoComplete="off"
                        />
                      </label>
                      <button
                        type="button"
                        className="primary"
                        disabled={
                          busy ||
                          !company.trim() ||
                          country.length === 1 ||
                          (!!url.trim() && !/^https?:\/\//i.test(url.trim()))
                        }
                        onClick={() =>
                          create(
                            company.trim(),
                            ("Research " + company.trim()).slice(0, 400),
                            company.trim(),
                            web,
                            { country, url: url.trim() },
                            undefined,
                            undefined,
                            (p) => {
                              keep(p);
                              automaticMode(true);
                            },
                          )
                        }
                      >
                        Build profile <ArrowRight aria-hidden />
                      </button>
                    </div>
                    <div className="fs-example-chips">
                      <span className="meta">Try:</span>
                      {QUICK_BRANDS.map((brand) => {
                        const Icon = brand.icon;
                        return (
                          <button
                            key={brand.label}
                            type="button"
                            className="fs-chip"
                            onClick={() => setCompany(brand.value)}
                          >
                            <Icon size={12} aria-hidden />
                            {brand.label}
                          </button>
                        );
                      })}
                    </div>
                    <details className="researchBox">
                      <summary>Official page or market country</summary>
                      <label>
                        Official product or pricing page · optional
                        <input
                          type="url"
                          disabled={busy}
                          value={url}
                          onChange={(e) => link(e.target.value)}
                          placeholder="https://"
                        />
                      </label>
                      <label>
                        Two-letter country code · optional
                        <input
                          disabled={busy}
                          value={country}
                          maxLength={2}
                          pattern="[A-Z]{2}"
                          onChange={(e) =>
                            region(
                              e.target.value
                                .toUpperCase()
                                .replace(/[^A-Z]/g, ""),
                            )
                          }
                          placeholder="US"
                        />
                      </label>
                      <label className="launchChecks">
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={web}
                          onChange={(e) => ground(e.target.checked)}
                        />
                        Include live web search when the provider supports it
                      </label>
                    </details>
                    <div className="fs-between fs-wrap" style={{ gap: 8 }}>
                      <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                        <StatusPill tone="cobalt" icon={<Zap size={12} aria-hidden />}>
                          ~20s profile
                        </StatusPill>
                        <StatusPill tone="violet" icon={<Users size={12} aria-hidden />}>
                          10 / 50 / 100 profiles
                        </StatusPill>
                        <StatusPill tone="positive" icon={<FileText size={12} aria-hidden />}>
                          6-tab report
                        </StatusPill>
                        <StatusPill tone="sky" icon={<BarChart3 size={12} aria-hidden />}>
                          PDF export
                        </StatusPill>
                      </div>
                      <Link href="/focus" className="secondary fs-btn-sm">
                        <Sparkles size={14} aria-hidden /> Focus simulator
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="between">
                      <div>
                        <b>
                          Profile ready · {research?.identity?.title || company}
                        </b>
                        <p className="launchHint">
                          What should the market react to?
                        </p>
                      </div>
                      <button
                        type="button"
                        className="secondary fs-btn-sm"
                        disabled={busy}
                        onClick={() => {
                          keep(undefined);
                          clearResume();
                          setCompany("");
                          region("");
                          link("");
                          automaticMode(false);
                          ground(true);
                          setQ("");
                        }}
                      >
                        Use another company
                      </button>
                    </div>
                    {research && (
                      <div className="launchProfile">
                        {research.identity && (
                          <p className="launchExcerpt">
                            {research.identity.excerpt}
                          </p>
                        )}
                        {research.gaps
                          .filter((gap) => /news|429/i.test(gap))
                          .map((gap) => (
                            <p className="launchHint" key={gap}>
                              {gap}
                            </p>
                          ))}
                        <div className="launchPills">
                          {research.identity?.title && (
                            <span>{research.identity.title}</span>
                          )}
                          {research.industry?.sector && (
                            <span>{research.industry.sector}</span>
                          )}
                          {research.segments.map((segment) => (
                            <span key={segment.name}>
                              {segment.name} · {segment.weight}%
                            </span>
                          ))}
                          {research.benchmarks?.nps != null && (
                            <span>
                              Reported NPS {research.benchmarks.nps}
                            </span>
                          )}
                        </div>
                        <details className="researchBox">
                          <summary>Cited company sources</summary>
                          <Findings data={research} />
                        </details>
                      </div>
                    )}
                    <details
                      className="researchBox"
                      open={adjust || !audienceReady}
                      onToggle={(event) => {
                        if (audienceReady)
                          setAdjust(
                            (event.currentTarget as HTMLDetailsElement).open,
                          );
                      }}
                    >
                      <summary>Current offer and audience</summary>
                      <label>
                        Current offer
                        <textarea
                          required
                          maxLength={4000}
                          placeholder="The product, price and terms customers see today"
                          value={offer}
                          onChange={(e) => setOffer(e.target.value)}
                        />
                      </label>
                      <fieldset className="launchGroups">
                        <legend>
                          Audience groups · weights must sum to 100
                        </legend>
                        {groups.map((group, index) => (
                          <div className="launchGroup" key={index}>
                            <label>
                              Group
                              <input
                                value={group.name}
                                maxLength={60}
                                onChange={(e) =>
                                  setGroups((current) =>
                                    current.map((item, slot) =>
                                      slot === index
                                        ? { ...item, name: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <label>
                              Weight
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={group.weight || ""}
                                onChange={(e) =>
                                  setGroups((current) =>
                                    current.map((item, slot) =>
                                      slot === index
                                        ? {
                                            ...item,
                                            weight: Number(e.target.value),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <label className="launchBrief">
                              Who they are
                              <input
                                value={group.brief}
                                maxLength={400}
                                onChange={(e) =>
                                  setGroups((current) =>
                                    current.map((item, slot) =>
                                      slot === index
                                        ? { ...item, brief: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            </label>
                          </div>
                        ))}
                        <div className="launchRow">
                          <button
                            type="button"
                            className="secondary fs-btn-sm"
                            disabled={busy || groups.length >= 12}
                            onClick={() =>
                              setGroups((current) => [
                                ...current,
                                { name: "", brief: "", weight: 1 },
                              ])
                            }
                          >
                            Add group
                          </button>
                          <StatusPill
                            tone={groupTotal === 100 ? "positive" : "amber"}
                            className="fs-tabular"
                          >
                            Total weight {groupTotal}
                          </StatusPill>
                        </div>
                      </fieldset>
                    </details>
                    <label className="launchDecision">
                      Decision
                      <textarea
                        required
                        maxLength={400}
                        placeholder="Add a family plan, change the price, or launch a new tier"
                        value={question}
                        onChange={(e) => setQ(e.target.value)}
                      />
                    </label>
                    {behavior === "purchase" && (
                      <div className="priceControl">
                        <div
                          className="priceToggle"
                          role="group"
                          aria-label="Price the decision"
                        >
                          <button
                            type="button"
                            aria-pressed={!priced}
                            onClick={() => setPriced(false)}
                          >
                            Terms only
                          </button>
                          <button
                            type="button"
                            aria-pressed={priced}
                            onClick={() => setPriced(true)}
                          >
                            Price this decision
                          </button>
                        </div>
                        {priced && (
                          <>
                            <div className="priceStrip">
                              <label>
                                Currency
                                <input
                                  value={currency}
                                  maxLength={3}
                                  onChange={(e) =>
                                    setCurrency(
                                      e.target.value
                                        .toUpperCase()
                                        .replace(/[^A-Z]/g, ""),
                                    )
                                  }
                                />
                              </label>
                              <label>
                                Current price
                                <input
                                  inputMode="decimal"
                                  value={currentPrice}
                                  onChange={(e) =>
                                    setCurrentPrice(e.target.value)
                                  }
                                  placeholder="Enter current price"
                                />
                              </label>
                              <label>
                                Proposed price
                                <input
                                  inputMode="decimal"
                                  value={newPrice}
                                  onChange={(e) => setNewPrice(e.target.value)}
                                  placeholder="Enter proposed price"
                                />
                              </label>
                              <label>
                                Planning volume
                                <input
                                  inputMode="numeric"
                                  value={units}
                                  onChange={(e) => setUnits(e.target.value)}
                                  placeholder="Units this period"
                                />
                              </label>
                            </div>
                            <details className="researchBox">
                              <summary>Optional costs and capacity</summary>
                              <div className="priceStrip">
                                <label>
                                  Current unit cost
                                  <input
                                    inputMode="decimal"
                                    value={currentCost}
                                    onChange={(e) =>
                                      setCurrentCost(e.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  Proposed unit cost
                                  <input
                                    inputMode="decimal"
                                    value={newCost}
                                    onChange={(e) =>
                                      setNewCost(e.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  Current capacity
                                  <input
                                    inputMode="numeric"
                                    value={currentCapacity}
                                    onChange={(e) =>
                                      setCurrentCapacity(e.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  Proposed capacity
                                  <input
                                    inputMode="numeric"
                                    value={newCapacity}
                                    onChange={(e) =>
                                      setNewCapacity(e.target.value)
                                    }
                                  />
                                </label>
                              </div>
                            </details>
                          </>
                        )}
                      </div>
                    )}
                    <div className="launchRow">
                      <details className="researchBox launchTune">
                        <summary>
                          {count} personas · {behavior}
                        </summary>
                        <label>
                          Personas
                          <input
                            type="number"
                            min={2}
                            max={100}
                            required
                            value={count || ""}
                            onChange={(e) => number(Number(e.target.value))}
                          />
                        </label>
                        <label>
                          Measure
                          <select
                            value={behavior}
                            onChange={(e) => goal(e.target.value)}
                          >
                            {[
                              "purchase",
                              "adoption",
                              "retention",
                              "referral",
                              "reactivation",
                            ].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                      </details>
                      <button
                        className="primary"
                        disabled={
                          busy ||
                          !question.trim() ||
                          !audienceReady ||
                          !priceReady
                        }
                      >
                        Run simulation
                      </button>
                    </div>
                    {!audienceReady && (
                      <p className="launchHint">
                        Confirm the current offer and keep audience weights at
                        100 before running the simulation.
                      </p>
                    )}
                    {priced && !priceReady && (
                      <p className="launchHint">
                        Enter the currency, both prices and a planning volume.
                        Costs stay optional.
                      </p>
                    )}
                    {draft && (
                      <button
                        type="button"
                        className="fd-link"
                        disabled={busy}
                        onClick={() => review(draft)}
                      >
                        Open advanced workspace
                      </button>
                    )}
                    {!!research?.identity?.alternates.length && (
                      <p className="launchHint">
                        Other company matches:{" "}
                        {research.identity.alternates.join(", ")}. Confirm the
                        overview before you simulate.
                      </p>
                    )}
                    <div className="launchMetaPills">
                      <span>{count} people</span>
                      <span>Matched trial</span>
                      <span>Playbook</span>
                    </div>
                  </>
                )}
              </form>
            </div>

            <HeroPreview list={list} open={open} />
          </div>

          {!draft && (
            <div className="fs-steps-grid">
              <div className="fs-step-card fs-card-accent" data-accent="cobalt">
                <div className="fs-row">
                  <span className="fs-icon-tile" data-tone="cobalt" aria-hidden>
                    <FileSearch size={18} />
                  </span>
                  <h3>1 · Company</h3>
                </div>
                <p className="hint">
                  Extract a cited profile and weighted audience segments.
                </p>
                <div className="fs-row fs-wrap" style={{ marginTop: "auto", paddingTop: 10 }}>
                  <StatusPill tone="cobalt">News</StatusPill>
                  <StatusPill tone="sky">Official page</StatusPill>
                  <StatusPill tone="neutral">Filings</StatusPill>
                </div>
              </div>
              <div className="fs-step-card fs-card-accent" data-accent="violet">
                <div className="fs-row">
                  <span className="fs-icon-tile" data-tone="violet" aria-hidden>
                    <Users size={18} />
                  </span>
                  <h3>2 · Decision</h3>
                </div>
                <p className="hint">
                  Test one pricing or tier change — or upload a brief or file.
                </p>
                <div style={{ marginTop: "auto", paddingTop: 10 }}>
                  <StackedSentimentBar
                    height={8}
                    segments={[
                      { id: "p", label: "Positive", value: 44, tone: "positive" },
                      { id: "m", label: "Mixed", value: 24, tone: "amber" },
                      { id: "n", label: "Neutral", value: 14, tone: "neutral" },
                      { id: "r", label: "At risk", value: 18, tone: "rose" },
                    ]}
                  />
                </div>
              </div>
              <div className="fs-step-card fs-card-accent" data-accent="emerald">
                <div className="fs-row">
                  <span className="fs-icon-tile" data-tone="emerald" aria-hidden>
                    <BarChart3 size={18} />
                  </span>
                  <h3>3 · Report</h3>
                </div>
                <p className="hint">
                  Read six report tabs, compare runs and validate actuals.
                </p>
                <div className="fs-between" style={{ marginTop: "auto", paddingTop: 10 }}>
                  <div className="fs-row">
                    <StatusPill tone="positive">Playbook</StatusPill>
                    <StatusPill tone="amber">Compare</StatusPill>
                  </div>
                  <SparkMeter
                    values={[18, 28, 25, 36, 44]}
                    tone="positive"
                    width={64}
                    height={22}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </DriftGridBackdrop>

      <div className="fs-hero-wrap launchBelow" id="projects">
        <section className="launchProjects card fs-card-accent" data-accent="sky">
          <div className="fs-between fs-wrap">
            <div className="fs-row">
              <span className="fs-icon-tile" data-tone="sky" aria-hidden>
                <Folder size={18} />
              </span>
              <div className="libraryTitle">
                <h2>Saved studies</h2>
                <span className="count">{list.length}</span>
              </div>
            </div>
            <div className="fs-row fs-wrap">
              {list.length > 0 && (
                <SlidingPills
                  layoutId="project-status-filter"
                  size="sm"
                  ariaLabel="Filter project status"
                  value={status}
                  onChange={setStatus}
                  items={[
                    { id: "all", label: "All", count: list.length },
                    {
                      id: "confirmed",
                      label: "Confirmed",
                      count: confirmedTotal,
                    },
                    { id: "draft", label: "Draft", count: draftTotal },
                  ]}
                />
              )}
              <Link href="/focus" className="secondary fs-btn-sm">
                <Sparkles size={14} aria-hidden /> Launch Focus simulator
              </Link>
            </div>
          </div>
          {list.length > 0 ? (
            <>
              <div className="filters">
                <label>
                  <Search aria-hidden />
                  <input
                    type="search"
                    aria-label="Search projects"
                    placeholder="Search questions or objectives"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="directoryRows">
                {results.map((row) => (
                  <button
                    key={row.id}
                    disabled={busy}
                    className="project"
                    onClick={() => open(row.id)}
                  >
                    <Files size={18} aria-hidden />
                    <div>
                      <strong>{row.question}</strong>
                      <span>{row.objective}</span>
                      <time dateTime={row.updated}>{date(row.updated)}</time>
                    </div>
                    <StatusPill
                      tone={row.confirmed ? "positive" : "neutral"}
                      dot
                    >
                      {row.confirmed ? "Confirmed" : "Draft"}
                    </StatusPill>
                    <ChevronRight aria-hidden />
                  </button>
                ))}
                {!results.length && (
                  <div className="empty">
                    No matching projects.
                    <button
                      className="secondary fs-btn-sm"
                      onClick={() => {
                        setSearch("");
                        setStatus("all");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="fs-tint-sky" style={{ padding: "16px 20px", borderRadius: 12 }}>
              <div className="fs-between fs-wrap">
                <p className="hint" style={{ margin: 0 }}>
                  Completed company studies will appear here in this browser
                  workspace.
                </p>
                <div className="fs-row fs-wrap">
                  <StatusPill tone="sky">Private cookie storage</StatusPill>
                  <StatusPill tone="violet">Auto-saved runs</StatusPill>
                </div>
              </div>
            </div>
          )}
        </section>

        <details className="launchAdvanced card fs-card-accent" data-accent="violet">
          <summary>Start from a brief, URL or file</summary>
          <form
            className="new"
            onSubmit={(event) => submit(event, true)}
            id="new"
          >
            <h2>
              <SquarePen size={18} aria-hidden /> Sourced decision
            </h2>
            <label>
              Company or product to research (optional)
              <input
                disabled={busy || !!draft}
                value={company}
                maxLength={400}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Public company or product name"
              />
            </label>
            <label>
              What are you deciding?
              <input
                required
                maxLength={400}
                placeholder="Describe the choice you’re weighing"
                value={question}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label>
              What does success look like?
              <input
                required
                maxLength={400}
                placeholder="Describe a measurable outcome"
                value={objective}
                onChange={(e) => setO(e.target.value)}
              />
            </label>
            <div className="createAction">
              <span>Next you’ll review the offer and its sources.</span>
              <button
                className="primary"
                disabled={busy || !question.trim() || !objective.trim()}
              >
                Create project <ArrowRight aria-hidden />
              </button>
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}

export default function Page() {
  const [list, setList] = useState<Summary[]>([]),
    [project, setProject] = useState<Project | null>(null),
    [resume, setResume] = useState<Project | null>(null);
  const [busy, setBusy] = useState("Opening workspace"),
    [error, setError] = useState(""),
    [privacy, setPrivacy] = useState(false);
  const init = useRef(false);
  const [loaded, setLoaded] = useState(false),
    [dirty, setDirty] = useState(false);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  function show(p: Project | null) {
    setProject(p);
    setDirty(false);
    setLoaded(true);
    history.replaceState(null, "", p ? "?project=" + p.id : "/");
    window.scrollTo(0, 0);
  }
  function home() {
    if (busy && loaded) return;
    if (dirty && !confirm("Discard unsaved changes?")) return;
    void run("Opening projects", async () => {
      setList(await request<Summary[]>(""));
      setResume(null);
      show(null);
    });
  }
  function open(id: string) {
    void run("Loading evidence", async () => {
      const doc = await request<Project>("/" + encodeURIComponent(id));
      if (
        !doc.confirmed &&
        (doc.objective.startsWith("Research ") ||
          doc.question.startsWith("Research ")) &&
        doc.sources.some((source) => source.research)
      ) {
        setResume(doc);
        setProject(null);
        setList(await request<Summary[]>(""));
        setLoaded(true);
        history.replaceState(null, "", "?project=" + doc.id);
        window.scrollTo(0, 0);
        return;
      }
      setResume(null);
      show(doc);
    });
  }
  useEffect(() => {
    if (init.current) return;
    init.current = true;
    const id = new URLSearchParams(location.search).get("project");
    if (id) open(id);
    else home();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <MotionShell>
      <header className="fs-topbar">
        <div className="head">
          <div className="fs-row">
            <button
              className="brand"
              onClick={home}
              aria-label="Foresight home"
            >
              <span className="fs-brand-mark" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 38 38" fill="none">
                  <path
                    fill="currentColor"
                    d="M2 32V20L20 2h12L2 32Zm9 3 24-24v12L23 35H11Z"
                  />
                </svg>
              </span>
              Foresight
            </button>
            <div className="fs-breadcrumbs">
              <span className="sep">/</span>
              {project ? (
                <>
                  <span>Projects</span>
                  <span className="sep">›</span>
                  <strong className="fs-truncate">{project.question}</strong>
                </>
              ) : (
                <>
                  <span>Workspace</span>
                  <StatusPill tone="cobalt">Decision desk</StatusPill>
                </>
              )}
            </div>
          </div>

          <div className="headActions">
            <Link href="/focus" className="workspace">
              <Sparkles aria-hidden />
              <span>Focus simulator</span>
            </Link>
            {!project && list.length > 0 && (
              <a href="#projects" className="workspace">
                <Folder aria-hidden />
                <span>Saved {list.length}</span>
              </a>
            )}
            <Provider />
            <button
              className="workspace"
              aria-label="Browser workspace"
              onClick={() => setPrivacy(!privacy)}
              aria-expanded={privacy}
            >
              <LockKeyhole aria-hidden /> Browser workspace
            </button>
          </div>
          {privacy && (
            <aside className="privacy card">
              <button aria-label="Close" onClick={() => setPrivacy(false)}>
                <X aria-hidden />
              </button>
              <h3>Your workspace</h3>
              <p>
                Projects and extracted text live on this app’s server. This
                browser’s cookie unlocks them for 90 days. Clearing it loses
                access. Delete unwanted projects before clearing cookies.
              </p>
              <p>
                Original file uploads are discarded after processing. Only
                import material you have permission to use.
              </p>
            </aside>
          )}
        </div>
      </header>
      <main>
        {error && (
          <div role="alert" className="alert">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X aria-hidden />
            </button>
          </div>
        )}
        {busy && (
          <div role="status" className="loading">
            <LoaderCircle className="spin" aria-hidden />
            {busy}…
          </div>
        )}
        {!loaded && !busy && (
          <button onClick={home} className="secondary">
            <RotateCw aria-hidden /> Open projects
          </button>
        )}
        {loaded &&
          (project ? (
            <Studio
              key={project.id}
              project={project}
              update={(p) => {
                setProject(p);
                setDirty(false);
              }}
              dirty={dirty}
              flag={setDirty}
              run={run}
              busy={!!busy}
              onBack={home}
              deleted={async () => {
                setList(await request<Summary[]>(""));
                show(null);
              }}
            />
          ) : (
            <Home
              list={list}
              busy={!!busy}
              resume={resume}
              clearResume={() => setResume(null)}
              review={(doc) => {
                setResume(null);
                show(doc);
              }}
              open={open}
              create={(
                question,
                objective,
                company,
                web,
                scope,
                launch,
                existing,
                preview,
              ) =>
                run(
                  existing
                    ? "Preparing study"
                    : company
                      ? "Researching company"
                      : "Creating project",
                  async () => {
                    let doc = existing
                      ? await request<Project>("/" + existing.id, "PUT", {
                          revision: existing.revision,
                          question,
                          objective,
                          facts: existing.facts,
                          confirm: false,
                        })
                      : await request<Project>("", "POST", {
                          question,
                          objective,
                        });
                    if (company) {
                      try {
                        if (!existing) {
                          const revision = doc.revision;
                          try {
                            doc = await request<Project>(
                              "/" + doc.id + "/discover",
                              "POST",
                              {
                                query: company,
                                company: true,
                                url: scope.url,
                                country: scope.country,
                                revision,
                                news: true,
                                web,
                                store: false,
                                brave: false,
                                demographics: !!scope.country,
                              },
                            );
                          } catch (error) {
                            const recovered = await waitForResearch(
                              doc.id,
                              revision,
                            );
                            if (!recovered) throw error;
                            doc = recovered;
                          }
                        }
                        if (preview) {
                          preview(doc);
                          setList((old) => [
                            doc,
                            ...old.filter((x) => x.id !== doc.id),
                          ]);
                          return;
                        }
                        if (launch) {
                          setBusy("Preparing matched trials");
                          if (launch.offer) {
                            doc = await request<Project>(
                              "/" + doc.id,
                              "PUT",
                              {
                                revision: doc.revision,
                                question: doc.question,
                                objective: doc.objective,
                                facts: {
                                  ...doc.facts,
                                  offer:
                                    doc.facts.offer?.value === launch.offer
                                      ? doc.facts.offer
                                      : { value: launch.offer },
                                },
                                confirm: false,
                              },
                            );
                          }
                          await automatic(doc, launch, (p) => {
                            doc = p;
                          });
                        }
                      } catch (error) {
                        show(doc);
                        throw error;
                      }
                    }
                    show(doc);
                    if (launch) {
                      requestAnimationFrame(() =>
                        document
                          .getElementById("market")
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          }),
                      );
                    }
                  },
                )
              }
            />
          ))}
      </main>
    </MotionShell>
  );
}
