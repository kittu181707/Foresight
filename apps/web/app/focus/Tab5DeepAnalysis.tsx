import type { ReactNode } from "react";
import { AlertTriangle, MessageSquare } from "lucide-react";
import type {
  BaselineContext,
  DiagnosticReport,
  MarketMetrics,
  SegmentClassification,
} from "./types";
import { cleanThemeLabel, voiceText } from "./format";
import { ChurnRing, NpsGauge } from "./charts";
import {
  LiftCard,
  MiniMeter,
  NumberTicker,
  ShimmerBar,
  StaggerGrid,
  StaggerItem,
  StatusPill,
  type Tone,
} from "../motion-ui";

const STATUS_LABELS: Record<string, string> = {
  critical_risk: "Critical risk",
  at_risk: "At risk",
  neutral: "Neutral",
  positive: "Positive",
  strong_positive: "Strong positive",
};
const STATUS_ORDER = [
  "critical_risk",
  "at_risk",
  "neutral",
  "positive",
  "strong_positive",
];
const STATUS_TONE: Record<string, Tone> = {
  critical_risk: "rose",
  at_risk: "amber",
  neutral: "neutral",
  positive: "cobalt",
  strong_positive: "positive",
};

function correlationLabel(val: number): string {
  const abs = Math.abs(val);
  if (abs > 0.5) return "Strong";
  if (abs > 0.3) return "Moderate";
  return "Weak";
}

export default function Tab5DeepAnalysis({
  metrics,
  voices,
  diagnosticReport,
  baseline,
  children,
}: {
  metrics: MarketMetrics | null;
  voices: Record<string, string | string[]> | null;
  diagnosticReport: DiagnosticReport | null;
  baseline: BaselineContext | null;
  children?: ReactNode;
}) {
  if (!metrics || !diagnosticReport) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Loading deep analysis…</p>
          <ShimmerBar height={26} />
          <ShimmerBar height={160} />
        </div>
      </LiftCard>
    );
  }

  const gm = metrics.global_metrics;
  const sm = metrics.segment_metrics || {};
  const sortedClassifications = [
    ...diagnosticReport.segment_classifications,
  ].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
  const highestRisk = sortedClassifications.find(
    (s) => s.status === "critical_risk" || s.status === "at_risk",
  );
  const bannerTone: Tone =
    gm.churn_risk_rate > 0.3 || gm.net_promoter_score < 0
      ? "rose"
      : gm.is_highly_polarized_bimodal || gm.churn_risk_rate > 0.15
        ? "amber"
        : "positive";

  return (
    <div className="fs-stack fFadeIn">
      <div
        className="fs-banner-verdict"
        data-tone={bannerTone}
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
              background: "rgba(255,255,255,0.8)",
              border: "1px solid var(--line)",
              color:
                bannerTone === "positive"
                  ? "var(--emerald-ink)"
                  : bannerTone === "rose"
                    ? "var(--rose-ink)"
                    : "var(--amber-ink)",
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={20} aria-hidden="true" />
          </div>
          <div className="fs-grow">
            <div className="fs-row fs-wrap" style={{ gap: 8, marginBottom: 6 }}>
              <span className="fs-kicker" style={{ color: "var(--muted)" }}>
                Executive diagnostic
              </span>
              <StatusPill tone={bannerTone}>
                {gm.is_highly_polarized_bimodal ? "Polarized" : "Evaluated"}
              </StatusPill>
              <StatusPill tone="neutral">
                {sortedClassifications.length} segments
              </StatusPill>
            </div>
            <p
              style={{
                fontSize: 14.5,
                lineHeight: 1.55,
                color: "var(--ink)",
                fontWeight: 560,
              }}
            >
              {diagnosticReport.situation_assessment}
            </p>
            {diagnosticReport.headline_findings.length > 0 && (
              <div className="fs-row fs-wrap" style={{ gap: 6, marginTop: 10 }}>
                {diagnosticReport.headline_findings.map((finding, idx) => (
                  <StatusPill key={idx} tone="neutral">
                    {idx + 1}. {finding}
                  </StatusPill>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className="fs-kpi-strip"
          style={{
            width: "100%",
            boxShadow: "none",
            background: "rgba(255,255,255,0.85)",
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
            <div className="fs-kpi-value" style={{ fontSize: 21 }}>
              <NumberTicker value={gm.net_promoter_score} decimals={0} sign />
            </div>
            <span className="fd-note fs-tabular">
              {baseline?.current_estimated_nps &&
              baseline.current_estimated_nps !== "UNKNOWN"
                ? `from ${baseline.current_estimated_nps} baseline`
                : "simulated advocacy"}
            </span>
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
            <div className="fs-kpi-value" style={{ fontSize: 21 }}>
              <NumberTicker
                value={gm.churn_risk_rate * 100}
                decimals={0}
                suffix="%"
              />
            </div>
            <span className="fd-note">existing customers at risk</span>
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
            <div className="fs-kpi-value" style={{ fontSize: 21 }}>
              <NumberTicker
                value={gm.polarization_index_std_dev}
                decimals={2}
              />
            </div>
            <span className="fd-note">
              {gm.is_highly_polarized_bimodal ? "bimodal split" : "consensus"}
            </span>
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
            <div className="fs-kpi-value" style={{ fontSize: 21 }}>
              <NumberTicker
                value={gm.loyalty_paradox_rate * 100}
                decimals={0}
                suffix="%"
              />
            </div>
            <span className="fd-note">loyal users skeptical</span>
          </div>
        </div>
      </div>

      <div className="fs-stack">
        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Diagnostic signals</h3>
              <p className="fd-note">
                Quantitative indicators from weighted reactions
              </p>
            </div>
            <StatusPill tone="cobalt">Live run</StatusPill>
          </div>

          <div className="fs-grid fs-grid-2" data-gap="md" style={{ alignItems: "stretch" }}>
            <div className="fs-stack" style={{ gap: 14 }}>
              <div>
                <div className="fs-between" style={{ marginBottom: 6 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Net Promoter Score
                  </strong>
                  <span className="fs-tabular" style={{ fontSize: 13 }}>
                    <strong>
                      {gm.net_promoter_score > 0 ? "+" : ""}
                      {gm.net_promoter_score}
                    </strong>
                    {baseline?.current_estimated_nps &&
                      baseline.current_estimated_nps !== "UNKNOWN" && (
                        <span className="fd-note">
                          {" "}
                          (baseline: {baseline.current_estimated_nps})
                        </span>
                      )}
                  </span>
                </div>
                <NpsGauge nps={gm.net_promoter_score} />
              </div>

              <div className="fs-card-flat fs-row" style={{ gap: 16 }}>
                <ChurnRing value={gm.churn_risk_rate} />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Churn risk rate
                  </strong>
                  <p className="fd-note" style={{ marginTop: 2 }}>
                    {(gm.churn_risk_rate * 100).toFixed(0)}% of existing users at
                    risk
                    {baseline?.current_estimated_churn &&
                    baseline.current_estimated_churn !== "UNKNOWN"
                      ? ` · Baseline: ${baseline.current_estimated_churn}`
                      : ""}
                  </p>
                </div>
              </div>

              <div>
                <div className="fs-between" style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    Market polarization
                  </strong>
                  <StatusPill
                    tone={gm.is_highly_polarized_bimodal ? "rose" : "positive"}
                  >
                    {gm.polarization_index_std_dev} ·{" "}
                    {gm.is_highly_polarized_bimodal ? "Bimodal" : "Consensus"}
                  </StatusPill>
                </div>
                <MiniMeter
                  value={gm.polarization_index_std_dev}
                  max={1}
                  tone={gm.is_highly_polarized_bimodal ? "rose" : "positive"}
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
                    <strong>{(gm.loyalty_paradox_rate * 100).toFixed(0)}%</strong>{" "}
                    <span className="fd-note">loyal users negative</span>
                  </span>
                </div>
                <MiniMeter
                  value={gm.loyalty_paradox_rate * 100}
                  max={100}
                  tone={
                    gm.loyalty_paradox_rate > 0.15
                      ? "rose"
                      : gm.loyalty_paradox_rate > 0.05
                        ? "amber"
                        : "positive"
                  }
                  height={8}
                  ariaLabel="Loyalty paradox"
                />
              </div>
            </div>

            <div className="fs-grid fs-grid-2" data-gap="sm" style={{ alignContent: "stretch" }}>
              <div className="fs-card-flat" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <span className="fs-kpi-label">Acquisition potential</span>
                <div className="fs-kpi-value" style={{ fontSize: 22, marginTop: 6 }}>
                  {(gm.acquisition_potential * 100).toFixed(0)}%
                </div>
              </div>
              <div className="fs-card-flat" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <span className="fs-kpi-label">Win-back rate</span>
                <div className="fs-kpi-value" style={{ fontSize: 22, marginTop: 6 }}>
                  {(gm.win_back_rate * 100).toFixed(0)}%
                </div>
              </div>
              <div className="fs-card-flat" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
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
                <div className="fs-between" style={{ marginTop: 8 }}>
                  <strong
                    className="fs-tabular"
                    style={{ fontSize: 20, color: "var(--ink)" }}
                  >
                    {gm.income_sentiment_correlation > 0 ? "+" : ""}
                    {gm.income_sentiment_correlation}
                  </strong>
                  <StatusPill
                    tone={
                      gm.income_sentiment_correlation > 0.2
                        ? "positive"
                        : gm.income_sentiment_correlation < -0.2
                          ? "rose"
                          : "amber"
                    }
                  >
                    {correlationLabel(gm.income_sentiment_correlation)}
                  </StatusPill>
                </div>
              </div>
              <div className="fs-card-flat" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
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
                <div className="fs-between" style={{ marginTop: 8 }}>
                  <strong
                    className="fs-tabular"
                    style={{ fontSize: 20, color: "var(--ink)" }}
                  >
                    {gm.revenue_weighted_sentiment > 0 ? "+" : ""}
                    {gm.revenue_weighted_sentiment}
                  </strong>
                  <StatusPill
                    tone={
                      gm.revenue_weighted_sentiment > 0.1
                        ? "positive"
                        : gm.revenue_weighted_sentiment < -0.1
                          ? "rose"
                          : "amber"
                    }
                  >
                    {gm.revenue_weighted_sentiment > 0.1
                      ? "Positive"
                      : gm.revenue_weighted_sentiment < -0.1
                        ? "Negative"
                        : "Flat"}
                  </StatusPill>
                </div>
              </div>
            </div>
          </div>
        </LiftCard>

        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Segment classification</h3>
              <p className="fd-note">
                Where each archetype lands after weighting
              </p>
            </div>
            <StatusPill tone="neutral">
              {sortedClassifications.length} segments
            </StatusPill>
          </div>

          <div className="fs-table-wrap">
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Segment</th>
                  <th className="num">Size</th>
                  <th className="num">Sentiment</th>
                  <th className="num">Churn</th>
                  <th className="num">WTP</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {sortedClassifications.map(
                  (seg: SegmentClassification, idx: number) => {
                    const segMetrics = sm[seg.segment_name];
                    return (
                      <tr key={idx}>
                        <td>
                          <strong style={{ color: "var(--ink)", display: "block" }}>
                            {seg.segment_name}
                          </strong>
                          <span className="fd-note" style={{ fontSize: 11.5 }}>
                            {seg.headline}
                          </span>
                        </td>
                        <td className="num">
                          {segMetrics
                            ? `${(segMetrics.size_percentage * 100).toFixed(0)}%`
                            : "—"}
                        </td>
                        <td className="num">
                          {segMetrics
                            ? `${segMetrics.avg_sentiment > 0 ? "+" : ""}${segMetrics.avg_sentiment.toFixed(2)}`
                            : "—"}
                        </td>
                        <td className="num">
                          {segMetrics
                            ? `${(segMetrics.churn_rate * 100).toFixed(0)}%`
                            : "—"}
                        </td>
                        <td className="num">
                          {segMetrics
                            ? typeof segMetrics.median_willingness_to_pay ===
                              "number"
                              ? `$${segMetrics.median_willingness_to_pay.toFixed(0)}`
                              : segMetrics.median_willingness_to_pay
                            : "—"}
                        </td>
                        <td>
                          <StatusPill tone={STATUS_TONE[seg.status] || "neutral"}>
                            {STATUS_LABELS[seg.status] || seg.status}
                          </StatusPill>
                        </td>
                      </tr>
                    );
                  },
                )}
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
                <strong>{highestRisk.segment_name}</strong> carries the highest
                risk classification: {highestRisk.headline}
              </span>
            </div>
          )}
        </LiftCard>
      </div>

      {voices && Object.keys(voices).length > 0 && (
        <LiftCard padding="md">
          <div className="fs-card-head">
            <div>
              <h3>Dominant market themes</h3>
              <p className="fd-note">
                Clustered representative voices across the simulated population
              </p>
            </div>
            <StatusPill tone="violet">
              {Object.keys(voices).length} themes
            </StatusPill>
          </div>
          <StaggerGrid cols={2} gap="sm">
            {Object.entries(voices).map(([theme, quote], idx) => (
              <StaggerItem key={idx} index={idx}>
                <div className="fs-card-flat" style={{ height: "100%" }}>
                  <div className="fs-row" style={{ gap: 8, marginBottom: 6 }}>
                    <MessageSquare
                      size={14}
                      aria-hidden="true"
                      style={{ color: "var(--violet)", flexShrink: 0 }}
                    />
                    <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                      {cleanThemeLabel(theme)}
                    </strong>
                  </div>
                  <p
                    style={{
                      fontSize: 13,
                      lineHeight: 1.55,
                      color: "var(--ink-2)",
                      fontStyle: "italic",
                    }}
                  >
                    “{voiceText(quote)}”
                  </p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </LiftCard>
      )}

      {children}
    </div>
  );
}
