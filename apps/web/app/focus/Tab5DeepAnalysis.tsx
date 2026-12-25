import type { ReactNode } from "react";
import { BarChart3, MessageSquare, Users } from "lucide-react";
import type {
  BaselineContext,
  DiagnosticReport,
  MarketMetrics,
  SegmentClassification,
} from "./types";
import { cleanThemeLabel, voiceText } from "./format";
import { ChurnRing, NpsGauge } from "./charts";

const STATUS_LABELS: Record<string, string> = {
  critical_risk: "Critical Risk",
  at_risk: "At Risk",
  neutral: "Neutral",
  positive: "Positive",
  strong_positive: "Strong Positive",
};

const STATUS_ORDER = ["critical_risk", "at_risk", "neutral", "positive", "strong_positive"];

const STATUS_CLASS: Record<string, string> = {
  critical_risk: "fStatusCritical",
  at_risk: "fStatusAtRisk",
  neutral: "fStatusNeutral",
  positive: "fStatusPositive",
  strong_positive: "fStatusStrong",
};

function sentimentColor(val: number): string {
  return val > 0.2 ? "fTextEmerald" : val < -0.2 ? "fTextRose" : "fTextAmber";
}

function churnColor(val: number): string {
  return val > 0.3 ? "fTextRose" : val > 0.15 ? "fTextAmber" : "fTextEmerald";
}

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
    return <div className="fTabEmpty">Loading deep analysis...</div>;
  }

  const gm = metrics.global_metrics;
  const sm = metrics.segment_metrics || {};
  const sortedClassifications = [...diagnosticReport.segment_classifications].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );

  return (
    <div className="fTab fTabWide fFadeIn">
      {/* Zone 1: Situation Assessment */}
      <div className="fCard fDiagCard">
        <div className="fDiagBar" aria-hidden="true" />
        <div className="fDiagBody">
          <h2 className="fDiagTitle">Executive Diagnostic</h2>
          <p className="fDiagText">{diagnosticReport.situation_assessment}</p>

          <div className="fFindings">
            <p className="fBlockLabel">Key Findings</p>
            <div className="fFindingsList">
              {diagnosticReport.headline_findings.map((finding, idx) => (
                <div key={idx} className="fFindingRow">
                  <span className="fFindingIndex">{idx + 1}.</span>
                  <span className="fFindingChip">{finding}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Zone 2: Quantitative Indicators */}
      <div>
        <h2 className="fHeadingIcon">
          <BarChart3 size={20} className="fIconBlue" aria-hidden="true" />
          Quantitative Indicators
        </h2>

        <div className="fIndicatorsGrid">
          <div className="fCard fPlainCard fIndicatorCard fSpan2">
            <div className="fNpsHead">
              <div>
                <h3 className="fEyebrow fEyebrowMuted">Net Promoter Score</h3>
                <span
                  className={`fBigNumber ${
                    gm.net_promoter_score > 30
                      ? "fTextEmerald"
                      : gm.net_promoter_score > 0
                        ? "fTextAmber"
                        : "fTextRose"
                  }`}
                >
                  {gm.net_promoter_score > 0 ? "+" : ""}
                  {gm.net_promoter_score}
                </span>
              </div>
              {baseline?.current_estimated_nps && baseline.current_estimated_nps !== "UNKNOWN" && (
                <div className="fBaselineSide">
                  <p className="fTinyLabel">Baseline</p>
                  <p className="fBaselineVal">+{baseline.current_estimated_nps}</p>
                </div>
              )}
            </div>

            <NpsGauge nps={gm.net_promoter_score} />

            <p className="fIndicatorCopy">
              Measures overall customer advocacy. Scores above 30 indicate strong loyalty. Negative
              scores signal widespread dissatisfaction.
            </p>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Churn Risk Rate</h3>
            <div className="fChurnRow">
              <ChurnRing value={gm.churn_risk_rate} />
              <div>
                <p className="fChurnHeadline">
                  {(gm.churn_risk_rate * 100).toFixed(0)}% of existing users at risk
                </p>
                {baseline?.current_estimated_churn &&
                  baseline.current_estimated_churn !== "UNKNOWN" && (
                    <p className="fChurnBaseline">Baseline: {baseline.current_estimated_churn}</p>
                  )}
              </div>
            </div>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Market Polarization</h3>
            <div className="fPolarHead">
              <span
                className={`fBigNumber ${
                  gm.is_highly_polarized_bimodal ? "fTextRose" : "fTextEmerald"
                }`}
              >
                {gm.polarization_index_std_dev}
              </span>
              <span
                className={`fPillBadge ${
                  gm.is_highly_polarized_bimodal ? "fPillRose" : "fPillEmerald"
                }`}
              >
                {gm.is_highly_polarized_bimodal ? "Bimodal Split" : "Consensus"}
              </span>
            </div>
            {gm.is_highly_polarized_bimodal && (
              <div className="fPolarBar" aria-hidden="true">
                <div
                  className="fPolarPos"
                  style={{ width: `${(gm.sentiment_distribution?.positive || 0) * 100}%` }}
                />
                <div className="fPolarMid" />
                <div
                  className="fPolarNeg"
                  style={{ width: `${(gm.sentiment_distribution?.negative || 0) * 100}%` }}
                />
              </div>
            )}
            <p className="fIndicatorCopy">
              {gm.is_highly_polarized_bimodal
                ? "Your market is deeply divided — strong lovers and strong haters with little middle ground."
                : "Market response is relatively unified with moderate agreement across segments."}
            </p>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Loyalty Paradox</h3>
            <span
              className={`fBigNumber ${
                gm.loyalty_paradox_rate > 0.15
                  ? "fTextRose"
                  : gm.loyalty_paradox_rate > 0.05
                    ? "fTextAmber"
                    : "fTextEmerald"
              }`}
            >
              {(gm.loyalty_paradox_rate * 100).toFixed(0)}%
            </span>
            <p className="fIndicatorCopy">
              of your most loyal customers reacted negatively to this change.
            </p>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Income vs. Sentiment</h3>
            <div className="fPolarHead">
              <span className={`fBigNumber ${sentimentColor(gm.income_sentiment_correlation)}`}>
                {gm.income_sentiment_correlation > 0 ? "+" : ""}
                {gm.income_sentiment_correlation}
              </span>
              <span className="fMiniBadge">
                {correlationLabel(gm.income_sentiment_correlation)}{" "}
                {gm.income_sentiment_correlation > 0 ? "positive" : "negative"}
              </span>
            </div>
            <p className="fIndicatorCopy">
              {gm.income_sentiment_correlation > 0.3
                ? "Higher-income users respond more favorably. This change disproportionately alienates budget-conscious segments."
                : gm.income_sentiment_correlation < -0.3
                  ? "Lower-income users respond more favorably. Premium segments may see this as a downgrade."
                  : "Income has minimal influence on sentiment. Reactions are driven by factors other than affordability."}
            </p>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Revenue-Weighted Sentiment</h3>
            <span className={`fBigNumber ${sentimentColor(gm.revenue_weighted_sentiment)}`}>
              {gm.revenue_weighted_sentiment > 0 ? "+" : ""}
              {gm.revenue_weighted_sentiment}
            </span>
            <p className="fIndicatorCopy">
              {gm.revenue_weighted_sentiment > 0
                ? "Sentiment is positive when weighted by spending power — your highest-value customers are on board."
                : gm.revenue_weighted_sentiment < -0.1
                  ? "Even high-value customers are turning against this change — significant revenue risk."
                  : "Revenue-weighted sentiment is flat — high-value and low-value customers are reacting similarly."}
            </p>
          </div>

          <div className="fCard fPlainCard fIndicatorCard">
            <h3 className="fEyebrow fEyebrowMuted fMb3">Growth Signals</h3>
            <div className="fGrowthRow">
              <div>
                <p className="fTinyLabel">Acquisition</p>
                <span
                  className={`fGrowthNumber ${
                    gm.acquisition_potential > 0.05 ? "fTextEmerald" : "fTextDim"
                  }`}
                >
                  {(gm.acquisition_potential * 100).toFixed(0)}%
                </span>
              </div>
              <div className="fVDivider" />
              <div>
                <p className="fTinyLabel">Win-Back</p>
                <span
                  className={`fGrowthNumber ${gm.win_back_rate > 0.05 ? "fTextEmerald" : "fTextDim"}`}
                >
                  {(gm.win_back_rate * 100).toFixed(0)}%
                </span>
              </div>
            </div>
            <p className="fIndicatorCopy">
              {gm.acquisition_potential === 0 && gm.win_back_rate === 0
                ? "This change attracts no new customers and wins back no lapsed users."
                : `${(gm.acquisition_potential * 100).toFixed(0)}% of prospects would join, ${(gm.win_back_rate * 100).toFixed(0)}% of lapsed users would return.`}
            </p>
          </div>
        </div>
      </div>

      {/* Zone 3: Segment Risk Matrix */}
      <div>
        <h2 className="fHeadingIcon">
          <Users size={20} className="fIconBlue" aria-hidden="true" />
          Segment Risk Matrix
        </h2>

        <div className="fRiskGrid">
          {sortedClassifications.map((seg: SegmentClassification, idx: number) => {
            const style = STATUS_CLASS[seg.status] || "fStatusNeutral";
            const segMetrics = sm[seg.segment_name];
            return (
              <div key={idx} className={`fRiskCard ${style}`}>
                <div className="fRiskHead">
                  <h3 className="fRiskName">{seg.segment_name}</h3>
                  <span className="fRiskBadge">{STATUS_LABELS[seg.status] || seg.status}</span>
                </div>

                <p className="fRiskHeadline">{seg.headline}</p>

                {segMetrics && (
                  <div className="fRiskMetrics">
                    <div className="fRiskMetric">
                      <span className="fRiskMetricLabel">Size</span>
                      <span className="fRiskMetricVal">
                        {(segMetrics.size_percentage * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="fRiskMetric">
                      <span className="fRiskMetricLabel">Sentiment</span>
                      <span className={`fRiskMetricVal ${sentimentColor(segMetrics.avg_sentiment)}`}>
                        {segMetrics.avg_sentiment > 0 ? "+" : ""}
                        {segMetrics.avg_sentiment.toFixed(2)}
                      </span>
                    </div>
                    <div className="fRiskMetric">
                      <span className="fRiskMetricLabel">Churn</span>
                      <span className={`fRiskMetricVal ${churnColor(segMetrics.churn_rate)}`}>
                        {(segMetrics.churn_rate * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="fRiskMetric">
                      <span className="fRiskMetricLabel">WTP</span>
                      <span className="fRiskMetricVal">
                        {typeof segMetrics.median_willingness_to_pay === "number"
                          ? `$${segMetrics.median_willingness_to_pay.toFixed(2)}`
                          : segMetrics.median_willingness_to_pay}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Zone 4: Clustered Voices */}
      {voices && Object.keys(voices).length > 0 && (
        <div>
          <h2 className="fHeadingIcon">
            <MessageSquare size={20} className="fIconBlue" aria-hidden="true" />
            Dominant Market Themes
          </h2>
          <p className="fThemesSub">
            AI-clustered representative voices — each theme represents a distinct pattern of
            reasoning identified across the simulated population.
          </p>

          <div className="fThemesGrid">
            {Object.entries(voices).map(([theme, quote], idx) => (
              <div key={idx} className="fThemeCard">
                <div className="fThemeHead">
                  <span className="fThemeDot" />
                  <h3 className="fThemeName">{cleanThemeLabel(theme)}</h3>
                </div>
                <div className="fThemeQuote">
                  <span className="fQuoteMark fThemeMark" aria-hidden="true">
                    &quot;
                  </span>
                  <p className="fThemeQuoteText">{voiceText(quote)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {children}
    </div>
  );
}
