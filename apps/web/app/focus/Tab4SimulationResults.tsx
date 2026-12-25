"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  XCircle,
} from "lucide-react";
import type { PersonaArchetype, SimulatedReaction } from "./types";
import {
  behaviorLabel,
  buildBehavioralStats,
  buildSentimentStats,
  filterReactions,
  normalizeSentiment,
} from "./format";
import {
  AnimatedDonut,
  AvatarInitials,
  LiftCard,
  NumberTicker,
  ShimmerBar,
  SlidingPills,
  SparkMeter,
  StackedSentimentBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
  type AccentColor,
  type PillItem,
  type StackedSegment,
  type Tone,
} from "../motion-ui";

const SENTIMENT_KEYS = ["positive", "mixed", "neutral", "negative"] as const;
const SENTIMENT_LABELS: Record<string, string> = {
  positive: "Positive",
  mixed: "Mixed",
  neutral: "Neutral",
  negative: "Negative",
};
const SENTIMENT_COLOR: Record<string, string> = {
  positive: "#10b981",
  mixed: "#f59e0b",
  neutral: "#94a3b8",
  negative: "#f43f5e",
};
const SENTIMENT_TONE: Record<string, Tone> = {
  positive: "positive",
  mixed: "amber",
  neutral: "neutral",
  negative: "rose",
};

function actionTone(action: string): Tone {
  const key = action.toLowerCase();
  if (key === "adopt" || key === "increase_engagement") return "positive";
  if (key === "abandon" || key === "decrease_engagement") return "rose";
  return "amber";
}

function actionIcon(action: string) {
  const key = action.toLowerCase();
  if (key === "adopt" || key === "increase_engagement")
    return <CheckCircle2 size={12} aria-hidden="true" />;
  if (key === "abandon" || key === "decrease_engagement")
    return <XCircle size={12} aria-hidden="true" />;
  return undefined;
}

export default function Tab4SimulationResults({
  reactions,
  archetypes,
}: {
  reactions: SimulatedReaction[];
  archetypes: PersonaArchetype[];
}) {
  const [pulseView, setPulseView] = useState<"all" | "archetype">("all");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [selectedArch, setSelectedArch] = useState<string>("");
  const [hoveredSentiment, setHoveredSentiment] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 4;

  const scopedReactions = useMemo(
    () =>
      selectedArch
        ? reactions.filter((r) => r.persona.archetype_name === selectedArch)
        : reactions,
    [reactions, selectedArch],
  );
  const sentimentStats = useMemo(
    () => buildSentimentStats(scopedReactions),
    [scopedReactions],
  );
  const behavioralStats = useMemo(
    () => buildBehavioralStats(scopedReactions),
    [scopedReactions],
  );
  const filteredReactions = useMemo(
    () => filterReactions(scopedReactions, activeFilter),
    [scopedReactions, activeFilter],
  );

  // Real sparkline arrays across archetypes (only when >=2 archetypes exist)
  const { growthSeries, stableSeries, flightSeries } = useMemo(() => {
    if (archetypes.length < 2) {
      return { growthSeries: [], stableSeries: [], flightSeries: [] };
    }
    const g: number[] = [];
    const s: number[] = [];
    const f: number[] = [];
    for (const arch of archetypes) {
      const subset = reactions.filter(
        (r) => r.persona.archetype_name === arch.archetype_name,
      );
      if (!subset.length) continue;
      const b = buildBehavioralStats(subset);
      g.push((100 * b.growth) / subset.length);
      s.push((100 * b.stable) / subset.length);
      f.push((100 * b.flight) / subset.length);
    }
    return g.length >= 2
      ? { growthSeries: g, stableSeries: s, flightSeries: f }
      : { growthSeries: [], stableSeries: [], flightSeries: [] };
  }, [reactions, archetypes]);

  useEffect(() => {
    setPage(0);
  }, [activeFilter, selectedArch]);

  if (!reactions || reactions.length === 0) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Loading simulation results…</p>
          <ShimmerBar height={24} />
          <ShimmerBar height={140} />
        </div>
      </LiftCard>
    );
  }

  const total = scopedReactions.length;
  const donutSegments = SENTIMENT_KEYS.map((key) => ({
    id: key,
    label: SENTIMENT_LABELS[key],
    value: sentimentStats[key].count,
    color: SENTIMENT_COLOR[key],
    tone: SENTIMENT_TONE[key],
  }));
  const activeMoodId =
    hoveredSentiment ?? (activeFilter !== "all" ? activeFilter : null);
  const activeSeg = activeMoodId
    ? donutSegments.find((s) => s.id === activeMoodId)
    : undefined;
  const centerPct = activeSeg
    ? total
      ? Math.round((100 * activeSeg.value) / total)
      : 0
    : Math.round(sentimentStats.positive.pct);
  const centerLabel = activeSeg ? activeSeg.label.toLowerCase() : "positive";

  const posPct = sentimentStats.positive.pct;
  const negPct = sentimentStats.negative.pct;
  const calloutText = !total
    ? "No reactions recorded for this selection."
    : Math.abs(posPct - negPct) <= 10
      ? "Positive and negative reactions nearly cancel. The deciding factor is which segments move — inspect the archetype breakdown below."
      : posPct > negPct
        ? `Positive sentiment leads by ${(posPct - negPct).toFixed(1)} percentage points. Review negative feedback to address remaining friction.`
        : `Negative sentiment leads by ${(negPct - posPct).toFixed(1)} percentage points. Examine key concerns across archetypes.`;

  const filterPills: PillItem[] = [
    { id: "all", label: "All", count: total },
    ...SENTIMENT_KEYS.map((key) => ({
      id: key,
      label: SENTIMENT_LABELS[key],
      count: sentimentStats[key].count,
      tone: SENTIMENT_TONE[key],
    })),
  ];

  const totalPages = Math.max(1, Math.ceil(filteredReactions.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const pageItems = filteredReactions.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  );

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
      count: behavioralStats.growth,
      accent: "emerald",
      tone: "positive",
      dot: "#10b981",
      series: growthSeries,
      desc: "Would adopt the offer or increase engagement.",
    },
    {
      key: "stable",
      label: "Status quo",
      count: behavioralStats.stable,
      accent: "amber",
      tone: "amber",
      dot: "#f59e0b",
      series: stableSeries,
      desc: "Would maintain current usage despite the change.",
    },
    {
      key: "flight",
      label: "Flight risk",
      count: behavioralStats.flight,
      accent: "rose",
      tone: "rose",
      dot: "#f43f5e",
      series: flightSeries,
      desc: "Likely to cancel or reduce engagement.",
    },
  ];

  return (
    <div className="fs-stack fFadeIn">
      <div className="fs-section-head">
        <div>
          <h2 style={{ fontSize: 18 }}>Market pulse</h2>
          <p className="fd-note">
            How the {total} simulated{" "}
            {selectedArch ? `${selectedArch} ` : ""}responses split across
            outcomes
            {growthSeries.length >= 2 ? " · sparklines show archetype variation" : ""}.
          </p>
        </div>
        <SlidingPills
          items={[
            { id: "all", label: "All profiles" },
            { id: "archetype", label: "By archetype" },
          ]}
          value={pulseView}
          onChange={(v) => setPulseView(v as "all" | "archetype")}
          ariaLabel="Market pulse view"
          layoutId="focus-pulse-view"
          size="sm"
        />
      </div>

      <StaggerGrid cols={3} gap="md">
        {kpiCards.map((card, i) => {
          const share = total ? (100 * card.count) / total : 0;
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
                    }}
                  />
                  {card.label}
                </span>
                <div className="fs-kpi-row">
                  <div>
                    <div className="fs-kpi-value">
                      <NumberTicker value={share} suffix="%" decimals={0} />
                    </div>
                    <div className="fs-kpi-sub fs-tabular">
                      <strong>{card.count}</strong> of {total} personas
                    </div>
                  </div>
                  <SparkMeter
                    values={card.series}
                    tone={card.tone}
                    width={96}
                    height={34}
                    ariaLabel={
                      card.series.length >= 2
                        ? `${card.label} across archetypes`
                        : `${card.label} summary`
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
        <StaggerGrid cols={archetypes.length >= 3 ? 2 : "auto"} gap="md">
          {archetypes.map((arch, idx) => {
            const subset = reactions.filter(
              (r) => r.persona.archetype_name === arch.archetype_name,
            );
            const b = buildBehavioralStats(subset);
            const denom = subset.length;
            const segs: StackedSegment[] = [
              { id: "growth", label: "Predicted growth", value: b.growth, tone: "positive" },
              { id: "stable", label: "Status quo", value: b.stable, tone: "amber" },
              { id: "flight", label: "Flight risk", value: b.flight, tone: "rose" },
            ];
            const isSelected = selectedArch === arch.archetype_name;
            return (
              <StaggerItem key={arch.archetype_name} index={idx}>
                <LiftCard
                  padding="sm"
                  interactive
                  onClick={() =>
                    setSelectedArch((prev) =>
                      prev === arch.archetype_name ? "" : arch.archetype_name,
                    )
                  }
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
                        {arch.archetype_name}
                      </strong>
                      <div className="fd-note fs-tabular">
                        {denom} personas · {arch.weight_percentage}% weight
                      </div>
                    </div>
                    <StatusPill tone={b.growth >= b.flight ? "positive" : "rose"}>
                      {denom ? Math.round((100 * b.growth) / denom) : 0}% growth
                    </StatusPill>
                  </div>
                  <StackedSentimentBar
                    segments={segs}
                    total={denom}
                    height={10}
                    ariaLabel={`${arch.archetype_name} outcome split`}
                  />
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
              <p className="fd-note">Tone of the {total} written reactions</p>
            </div>
            <StatusPill tone="neutral">{total} responses</StatusPill>
          </div>
          <div className="fs-donut-layout">
            <AnimatedDonut
              segments={donutSegments}
              size={172}
              strokeWidth={22}
              centerValue={`${centerPct}%`}
              centerLabel={centerLabel}
              activeId={activeMoodId}
              onHover={setHoveredSentiment}
              onSelect={(id) =>
                setActiveFilter((prev) => (prev === id ? "all" : id))
              }
              ariaLabel="Sentiment mix donut chart"
            />
            <div className="fs-donut-legend">
              {donutSegments.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  className="fs-donut-legend-row"
                  data-active={activeMoodId === seg.id || undefined}
                  aria-pressed={activeFilter === seg.id}
                  onMouseEnter={() => setHoveredSentiment(seg.id)}
                  onMouseLeave={() => setHoveredSentiment(null)}
                  onClick={() =>
                    setActiveFilter((prev) =>
                      prev === seg.id ? "all" : seg.id,
                    )
                  }
                >
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      background: seg.color,
                    }}
                  />
                  <span style={{ fontWeight: 560 }}>{seg.label}</span>
                  <b className="fs-tabular">{seg.value}</b>
                  <span className="fd-note fs-tabular">
                    {total ? Math.round((100 * seg.value) / total) + "%" : "—"}
                  </span>
                </button>
              ))}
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
            <span>{calloutText}</span>
          </div>
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
            <div>
              <h3>Reaction by archetype</h3>
              <p className="fd-note">Share of each segment by sentiment</p>
            </div>
            <div className="fs-row fs-wrap" style={{ gap: 10, fontSize: 12 }}>
              {SENTIMENT_KEYS.map((key) => (
                <span
                  key={key}
                  className="fs-row"
                  style={{ gap: 5, color: "var(--muted)" }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: SENTIMENT_COLOR[key],
                    }}
                  />
                  {SENTIMENT_LABELS[key]}
                </span>
              ))}
            </div>
          </div>
          <div className="fs-stack" style={{ gap: 16, flex: 1 }}>
            {archetypes.map((arch) => {
              const subset = reactions.filter(
                (r) => r.persona.archetype_name === arch.archetype_name,
              );
              const stats = buildSentimentStats(subset);
              const segs: StackedSegment[] = SENTIMENT_KEYS.map((key) => ({
                id: key,
                label: SENTIMENT_LABELS[key],
                value: stats[key].count,
                color: SENTIMENT_COLOR[key],
              }));
              return (
                <div key={arch.archetype_name} className="fs-archetype-row">
                  <div className="fs-archetype-head">
                    <button
                      type="button"
                      className="fd-link"
                      style={{
                        padding: 0,
                        color:
                          selectedArch === arch.archetype_name
                            ? "var(--accent)"
                            : "var(--ink)",
                        fontWeight: 620,
                      }}
                      onClick={() =>
                        setSelectedArch((prev) =>
                          prev === arch.archetype_name
                            ? ""
                            : arch.archetype_name,
                        )
                      }
                    >
                      {arch.archetype_name}
                    </button>
                    <span className="fd-note fs-tabular">
                      {subset.length} profiles ·{" "}
                      <strong style={{ color: "var(--ink-2)" }}>
                        {Math.round(stats.positive.pct)}% positive
                      </strong>
                    </span>
                  </div>
                  <StackedSentimentBar
                    segments={segs}
                    total={subset.length}
                    height={11}
                    showTooltip
                    onSelect={(toneId) => {
                      setSelectedArch(arch.archetype_name);
                      setActiveFilter(toneId);
                    }}
                    ariaLabel={`${arch.archetype_name} sentiment split`}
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
              Representative written reactions from individual personas
            </p>
          </div>
          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <SlidingPills
              items={filterPills}
              value={activeFilter}
              onChange={setActiveFilter}
              ariaLabel="Filter reactions by sentiment"
              layoutId="focus-feedback-filter"
              size="sm"
              variant="chips"
            />
            <select
              aria-label="Filter by archetype"
              value={selectedArch}
              onChange={(e) => setSelectedArch(e.target.value)}
              style={{
                margin: 0,
                width: "auto",
                minWidth: 160,
                minHeight: 34,
                fontSize: 12.5,
                padding: "5px 10px",
              }}
            >
              <option value="">All archetypes</option>
              {archetypes.map((a) => (
                <option key={a.archetype_name} value={a.archetype_name}>
                  {a.archetype_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!pageItems.length ? (
          <div className="fs-callout" data-tone="neutral">
            <span>No reactions match the selected filter.</span>
          </div>
        ) : (
          <StaggerGrid
            key={`${currentPage}-${activeFilter}-${selectedArch}`}
            cols={2}
            gap="md"
          >
            {pageItems.map((item, idx) => {
              const sKey = normalizeSentiment(item.reaction.sentiment);
              const sTone = SENTIMENT_TONE[sKey] ?? "neutral";
              const wtp = item.reaction.willingness_to_pay;
              const score = Number(item.reaction.sentiment_score ?? 0);
              return (
                <StaggerItem
                  key={`${item.persona.persona_id}-${currentPage}-${idx}`}
                  index={idx}
                >
                  <article className="fs-feedback-card">
                    <div className="fs-feedback-head">
                      <div className="fs-row">
                        <AvatarInitials name={item.persona.name} size="md" />
                        <div style={{ minWidth: 0 }}>
                          <strong
                            style={{
                              color: "var(--ink)",
                              fontSize: 14,
                              display: "block",
                            }}
                          >
                            {item.persona.name}, {item.persona.age}
                          </strong>
                          <span className="fd-note" style={{ fontSize: 12.5 }}>
                            {item.persona.archetype_name} ·{" "}
                            {item.persona.location}
                          </span>
                        </div>
                      </div>
                      <StatusPill tone={sTone}>
                        {SENTIMENT_LABELS[sKey] || item.reaction.sentiment}
                      </StatusPill>
                    </div>

                    <p className="fs-feedback-quote">
                      “{item.reaction.reasoning}”
                    </p>

                    <div className="fs-feedback-meta">
                      <StatusPill
                        tone={actionTone(item.reaction.behavioral_prediction)}
                        icon={actionIcon(item.reaction.behavioral_prediction)}
                      >
                        {behaviorLabel(item.reaction.behavioral_prediction)}
                      </StatusPill>
                      {item.reaction.key_concern && (
                        <StatusPill tone="neutral">
                          Concern: {item.reaction.key_concern}
                        </StatusPill>
                      )}
                      <StatusPill tone={score > 0 ? "positive" : score < 0 ? "rose" : "amber"}>
                        Score {score > 0 ? "+" : ""}
                        {item.reaction.sentiment_score}
                      </StatusPill>
                      {wtp !== null && wtp !== undefined && (
                        <StatusPill tone="sky">WTP ${wtp}</StatusPill>
                      )}
                      <StatusPill tone="neutral">
                        {item.reaction.likelihood_to_recommend}/10
                      </StatusPill>
                    </div>
                  </article>
                </StaggerItem>
              );
            })}
          </StaggerGrid>
        )}

        <div className="fs-card-foot" style={{ flexWrap: "wrap" }}>
          <span className="fd-note fs-tabular">
            Showing{" "}
            {filteredReactions.length
              ? `${currentPage * PAGE_SIZE + 1}–${Math.min(
                  (currentPage + 1) * PAGE_SIZE,
                  filteredReactions.length,
                )}`
              : "0"}{" "}
            of {filteredReactions.length} reactions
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
