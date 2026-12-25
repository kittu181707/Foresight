"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Coins,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type {
  DiagnosticReport,
  PersonaArchetype,
  StrategicPlan,
  StrategicVerdict,
} from "./types";
import { stripQuotes } from "./format";
import {
  LiftCard,
  NumberTicker,
  ShimmerBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
  type Tone,
} from "../motion-ui";

const SEVERITY_TONE: Record<string, Tone> = {
  critical: "rose",
  high: "rose",
  medium: "amber",
  low: "positive",
};
const VERDICT_TONE: Record<StrategicVerdict, Tone> = {
  Proceed: "positive",
  Pivot: "violet",
  Abandon: "rose",
};
const STATUS_TONE: Record<string, Tone> = {
  critical_risk: "rose",
  at_risk: "amber",
  neutral: "neutral",
  positive: "cobalt",
  strong_positive: "positive",
};
const STATUS_LABELS: Record<string, string> = {
  critical_risk: "Critical risk",
  at_risk: "At risk",
  neutral: "Neutral",
  positive: "Positive",
  strong_positive: "Strong positive",
};

export function hasPivot(plan: StrategicPlan | null | undefined): boolean {
  const revised = plan?.revised_scenario;
  return Boolean(revised && revised !== "None" && revised !== '"None"');
}

export default function Tab6StrategicPlaybook({
  strategicPlan,
  diagnosticReport,
  personaCount,
  archetypes,
  voices,
  onPivot,
}: {
  strategicPlan: StrategicPlan | null;
  diagnosticReport: DiagnosticReport | null;
  personaCount: number;
  archetypes: PersonaArchetype[];
  voices: Record<string, string | string[]> | null;
  onPivot?: () => void;
}) {
  const [segmentIndex, setSegmentIndex] = useState(0);

  useEffect(() => {
    setSegmentIndex(0);
  }, [strategicPlan]);

  if (!strategicPlan) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Loading strategic playbook…</p>
          <ShimmerBar height={26} />
          <ShimmerBar height={140} />
        </div>
      </LiftCard>
    );
  }

  const verdict = strategicPlan.overall_strategy.strategic_verdict;
  const vTone = VERDICT_TONE[verdict] || "amber";
  const segmentCount = diagnosticReport?.segment_classifications?.length || 0;
  const themeCount = voices ? Object.keys(voices).length : 0;
  const segments = strategicPlan.segment_specific_advice || [];
  const safeIndex = Math.min(segmentIndex, Math.max(0, segments.length - 1));
  const pivotReady = hasPivot(strategicPlan);

  const getSegmentStatus = (segmentName: string) => {
    const match = diagnosticReport?.segment_classifications?.find(
      (item) => item.segment_name === segmentName,
    );
    return match?.status || "neutral";
  };

  const activeAdvice = segments[safeIndex];
  const activeStatus = activeAdvice
    ? getSegmentStatus(activeAdvice.segment_name)
    : "neutral";

  return (
    <div className="fs-stack fFadeIn">
      {/* Pipeline lineage strip */}
      <div className="fs-row fs-wrap" style={{ gap: 8 }}>
        <StatusPill tone="neutral">{personaCount} personas</StatusPill>
        <ArrowRight size={13} aria-hidden="true" style={{ color: "var(--muted-2)" }} />
        <StatusPill tone="neutral">{segmentCount} segments</StatusPill>
        <ArrowRight size={13} aria-hidden="true" style={{ color: "var(--muted-2)" }} />
        <StatusPill tone="neutral">{archetypes.length} archetypes</StatusPill>
        <ArrowRight size={13} aria-hidden="true" style={{ color: "var(--muted-2)" }} />
        <StatusPill tone="neutral">{themeCount} themes</StatusPill>
        <ArrowRight size={13} aria-hidden="true" style={{ color: "var(--muted-2)" }} />
        <StatusPill tone={vTone} dot>
          {verdict}
        </StatusPill>
      </div>

      {/* 4-column symmetrical KPI strip (Screenshot 2) */}
      <StaggerGrid cols={4} gap="md">
        <StaggerItem index={0}>
          <LiftCard
            accent={
              vTone === "positive"
                ? "emerald"
                : vTone === "rose"
                  ? "rose"
                  : "violet"
            }
            padding="md"
          >
            <span className="fs-kpi-label">Strategic verdict</span>
            <div className="fs-kpi-value" style={{ marginTop: 8, fontSize: 24 }}>
              {verdict}
            </div>
            <span className="fs-kpi-sub" style={{ marginTop: 4 }}>
              Overall playbook decision
            </span>
          </LiftCard>
        </StaggerItem>
        <StaggerItem index={1}>
          <LiftCard accent="cobalt" padding="md">
            <span className="fs-kpi-label">Metrics compared</span>
            <div className="fs-kpi-value" style={{ marginTop: 8 }}>
              <NumberTicker
                value={strategicPlan.delta_analysis.metrics_comparison.length}
              />
            </div>
            <span className="fs-kpi-sub" style={{ marginTop: 4 }}>
              Baseline vs simulated impact
            </span>
          </LiftCard>
        </StaggerItem>
        <StaggerItem index={2}>
          <LiftCard accent="amber" padding="md">
            <span className="fs-kpi-label">Segment playbooks</span>
            <div className="fs-kpi-value" style={{ marginTop: 8 }}>
              <NumberTicker value={segments.length} />
            </div>
            <span className="fs-kpi-sub" style={{ marginTop: 4 }}>
              Profit-optimized actions
            </span>
          </LiftCard>
        </StaggerItem>
        <StaggerItem index={3}>
          <LiftCard accent="emerald" padding="md">
            <span className="fs-kpi-label">Revised proposal</span>
            <div className="fs-kpi-value" style={{ marginTop: 8, fontSize: 22 }}>
              {pivotReady ? "Ready" : "Not needed"}
            </div>
            <span className="fs-kpi-sub" style={{ marginTop: 4 }}>
              {pivotReady ? "One-click pivot re-simulation" : "No pivot suggested"}
            </span>
          </LiftCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Executive verdict banner */}
      <div
        className="fs-banner-verdict"
        data-tone={vTone}
        style={{ flexDirection: "column", gap: 10 }}
      >
        <div className="fs-row fs-wrap" style={{ gap: 8 }}>
          <StatusPill tone={vTone} dot>
            {verdict}
          </StatusPill>
          <span className="fs-kicker" style={{ color: "var(--muted)" }}>
            Advisor recommendation
          </span>
        </div>
        <p style={{ fontSize: 16, fontWeight: 620, color: "var(--ink)", lineHeight: 1.4 }}>
          {stripQuotes(strategicPlan.advisor_message)}
        </p>
        <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--ink-2)" }}>
          {strategicPlan.overall_strategy.strategic_rationale}
        </p>
      </div>

      {/* Row 2: Baseline vs Simulated Impact | Revised Proposal */}
      <div className="fs-grid fs-grid-2">
        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Baseline vs. simulated impact</h3>
              <p className="fd-note">
                Key metrics compared against pre-change baseline
              </p>
            </div>
            <StatusPill tone="neutral">
              {strategicPlan.delta_analysis.metrics_comparison.length} metrics
            </StatusPill>
          </div>
          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Baseline → Simulated</th>
                  <th className="num">Delta</th>
                  <th>Severity</th>
                </tr>
              </thead>
              <tbody>
                {strategicPlan.delta_analysis.metrics_comparison.map(
                  (metric, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 600, color: "var(--ink)" }}>
                        {metric.metric}
                      </td>
                      <td className="fs-tabular" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                        {metric.current_baseline}{" "}
                        <ArrowRight
                          size={12}
                          aria-hidden="true"
                          style={{
                            display: "inline",
                            verticalAlign: "middle",
                            color: "var(--muted-2)",
                          }}
                        />{" "}
                        <strong>{metric.simulated_outcome}</strong>
                      </td>
                      <td className="num" style={{ fontWeight: 640, whiteSpace: "nowrap" }}>
                        {metric.delta}
                      </td>
                      <td>
                        <StatusPill
                          tone={SEVERITY_TONE[metric.severity] || "amber"}
                        >
                          {metric.severity}
                        </StatusPill>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <div
            className="fs-callout"
            data-tone="cobalt"
            style={{ marginTop: "auto", paddingTop: 12 }}
          >
            <span>
              <strong>Net assessment:</strong>{" "}
              {strategicPlan.delta_analysis.net_assessment}
            </span>
          </div>
        </LiftCard>

        <section
          className="fs-proposal-card"
          aria-label="Suggested pivot strategy"
        >
          <div className="fs-between" style={{ gap: 10 }}>
            <div className="fs-row" style={{ gap: 8 }}>
              <Sparkles
                size={17}
                aria-hidden="true"
                style={{ color: "var(--violet)" }}
              />
              <h3 style={{ fontSize: 16 }}>
                {pivotReady ? "Suggested pivot strategy" : "Key tradeoffs"}
              </h3>
            </div>
            <StatusPill tone={pivotReady ? "violet" : "neutral"}>
              {pivotReady ? "Draft" : verdict}
            </StatusPill>
          </div>

          {pivotReady ? (
            <>
              <div className="fs-proposal-tier">
                <div className="fs-between" style={{ marginBottom: 6 }}>
                  <StatusPill tone="violet">Revised scenario</StatusPill>
                  <span className="fd-note" style={{ fontSize: 12 }}>
                    Same company profile
                  </span>
                </div>
                <p
                  style={{
                    fontSize: 14,
                    lineHeight: 1.55,
                    color: "var(--ink)",
                  }}
                >
                  {stripQuotes(strategicPlan.revised_scenario)}
                </p>
              </div>
              {strategicPlan.overall_strategy.profit_optimization_notes && (
                <div className="fs-proposal-tier">
                  <b
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--muted)",
                      marginBottom: 4,
                    }}
                  >
                    Profit optimization note
                  </b>
                  <p style={{ fontSize: 13, color: "var(--ink-2)" }}>
                    {strategicPlan.overall_strategy.profit_optimization_notes}
                  </p>
                </div>
              )}
              <div className="fs-proposal-total">
                <span className="fd-note" style={{ fontSize: 12 }}>
                  Relaunches fresh simulation to compare outcomes.
                </span>
                <button
                  type="button"
                  onClick={onPivot}
                  className="primary fs-btn fs-btn-primary"
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Simulate This Strategy
                </button>
              </div>
            </>
          ) : (
            <div className="fs-stack" style={{ gap: 10, flex: 1 }}>
              {strategicPlan.overall_strategy.key_tradeoffs?.map(
                (tradeoff, idx) => (
                  <div
                    key={idx}
                    className="fs-proposal-tier fs-row"
                    style={{ alignItems: "flex-start", gap: 8 }}
                  >
                    <AlertTriangle
                      size={15}
                      aria-hidden="true"
                      style={{
                        color: "var(--amber)",
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    />
                    <span style={{ fontSize: 13, color: "var(--ink-2)" }}>
                      {tradeoff}
                    </span>
                  </div>
                ),
              )}
              {strategicPlan.overall_strategy.profit_optimization_notes && (
                <div className="fs-proposal-tier" style={{ marginTop: "auto" }}>
                  <b
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--muted)",
                      marginBottom: 4,
                    }}
                  >
                    Profit optimization note
                  </b>
                  <p style={{ fontSize: 13, color: "var(--ink-2)" }}>
                    {strategicPlan.overall_strategy.profit_optimization_notes}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Profit-optimized segment playbook */}
      {segments.length > 0 && (
        <LiftCard padding="md">
          <div className="fs-card-head" style={{ flexWrap: "wrap" }}>
            <div>
              <h3>Profit-optimized segment playbook</h3>
              <p className="fd-note">
                Tailored approach, margin rationale, and impact per segment
              </p>
            </div>
            <div className="fs-row" style={{ gap: 8 }}>
              <button
                type="button"
                className="fs-btn fs-btn-secondary fs-btn-sm"
                disabled={segmentIndex === 0}
                onClick={() => setSegmentIndex((i) => Math.max(0, i - 1))}
                aria-label="Previous segment"
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span className="fd-note fs-tabular">
                {safeIndex + 1} / {segments.length}
              </span>
              <button
                type="button"
                className="fs-btn fs-btn-secondary fs-btn-sm"
                disabled={segmentIndex >= segments.length - 1}
                onClick={() =>
                  setSegmentIndex((i) => Math.min(segments.length - 1, i + 1))
                }
                aria-label="Next segment"
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {activeAdvice && (
            <div
              className="fs-card-flat"
              style={{ marginBottom: 14, display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div className="fs-between fs-wrap" style={{ gap: 8 }}>
                <strong style={{ fontSize: 16, color: "var(--ink)" }}>
                  {activeAdvice.segment_name}
                </strong>
                <StatusPill tone={STATUS_TONE[activeStatus] || "neutral"}>
                  {STATUS_LABELS[activeStatus] || activeStatus}
                </StatusPill>
              </div>
              <div className="fs-grid fs-grid-2" data-gap="sm">
                <div>
                  <span className="fs-kpi-label">Recommended approach</span>
                  <p style={{ marginTop: 4, fontSize: 13.5, color: "var(--ink)" }}>
                    {activeAdvice.recommended_approach}
                  </p>
                </div>
                <div className="fs-callout" data-tone="amber">
                  <Coins
                    size={15}
                    aria-hidden="true"
                    style={{ flexShrink: 0, marginTop: 2 }}
                  />
                  <span>
                    <strong>Profit consideration:</strong>{" "}
                    {activeAdvice.profit_consideration}
                  </span>
                </div>
              </div>
              <div className="fs-grid fs-grid-2" data-gap="sm">
                <div>
                  <span className="fs-kpi-label">Current status</span>
                  <p className="fd-note" style={{ marginTop: 4 }}>
                    {activeAdvice.current_status_insight}
                  </p>
                </div>
                <div>
                  <span className="fs-kpi-label">Simulated impact</span>
                  <p className="fd-note" style={{ marginTop: 4 }}>
                    {activeAdvice.simulated_impact}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Segment</th>
                  <th>Status</th>
                  <th>Recommended approach</th>
                </tr>
              </thead>
              <tbody>
                {segments.map((seg, idx) => {
                  const s = getSegmentStatus(seg.segment_name);
                  return (
                    <tr
                      key={seg.segment_name}
                      style={{
                        cursor: "pointer",
                        background:
                          idx === safeIndex ? "var(--accent-wash)" : undefined,
                      }}
                      onClick={() => setSegmentIndex(idx)}
                    >
                      <td style={{ fontWeight: 620, color: "var(--ink)" }}>
                        {seg.segment_name}
                      </td>
                      <td>
                        <StatusPill tone={STATUS_TONE[s] || "neutral"}>
                          {STATUS_LABELS[s] || s}
                        </StatusPill>
                      </td>
                      <td style={{ fontSize: 13, color: "var(--ink-2)" }}>
                        {seg.recommended_approach}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </LiftCard>
      )}

      {/* Row 4: Tradeoffs when pivot card occupies top-right */}
      {pivotReady &&
        strategicPlan.overall_strategy.key_tradeoffs?.length > 0 && (
          <LiftCard accent="amber" padding="md">
            <h3 style={{ marginBottom: 10 }}>Key tradeoffs to consider</h3>
            <StaggerGrid cols={2} gap="sm">
              {strategicPlan.overall_strategy.key_tradeoffs.map(
                (tradeoff, idx) => (
                  <StaggerItem key={idx} index={idx}>
                    <div
                      className="fs-card-flat fs-row"
                      style={{ alignItems: "flex-start", gap: 8, height: "100%" }}
                    >
                      <AlertTriangle
                        size={15}
                        aria-hidden="true"
                        style={{
                          color: "var(--amber)",
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                      />
                      <span style={{ fontSize: 13, color: "var(--ink-2)" }}>
                        {tradeoff}
                      </span>
                    </div>
                  </StaggerItem>
                ),
              )}
            </StaggerGrid>
          </LiftCard>
        )}
    </div>
  );
}
