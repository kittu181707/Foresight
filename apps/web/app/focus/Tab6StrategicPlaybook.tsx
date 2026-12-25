"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Coins,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type {
  DiagnosticReport,
  PersonaArchetype,
  StrategicPlan,
  StrategicVerdict,
} from "./types";
import { stripQuotes } from "./format";

const SEVERITY_CLASS: Record<string, string> = {
  critical: "fSevCritical",
  high: "fSevHigh",
  medium: "fSevMedium",
  low: "fSevLow",
};

const VERDICT_CLASS: Record<StrategicVerdict, string> = {
  Proceed: "fVerdictProceed",
  Pivot: "fVerdictPivot",
  Abandon: "fVerdictAbandon",
};

const STATUS_CLASS: Record<string, string> = {
  critical_risk: "fStatusCritical",
  at_risk: "fStatusAtRisk",
  neutral: "fStatusNeutral",
  positive: "fStatusPositive",
  strong_positive: "fStatusStrong",
};

const STATUS_LABELS: Record<string, string> = {
  critical_risk: "Critical Risk",
  at_risk: "At Risk",
  neutral: "Neutral",
  positive: "Positive",
  strong_positive: "Strong Positive",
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
    return <div className="fTabEmpty">Loading strategic playbook...</div>;
  }

  const verdict = strategicPlan.overall_strategy.strategic_verdict;
  const verdictClass = VERDICT_CLASS[verdict] || "fVerdictPivot";
  const segmentCount = diagnosticReport?.segment_classifications?.length || 0;
  const themeCount = voices ? Object.keys(voices).length : 0;
  const segments = strategicPlan.segment_specific_advice || [];
  const safeIndex = Math.min(segmentIndex, Math.max(0, segments.length - 1));

  const getSegmentStatus = (segmentName: string) => {
    const match = diagnosticReport?.segment_classifications?.find(
      (item) => item.segment_name === segmentName,
    );
    return match?.status || "neutral";
  };

  const handleSegmentPrev = () => {
    if (segmentIndex > 0) setSegmentIndex(segmentIndex - 1);
  };
  const handleSegmentNext = () => {
    if (segmentIndex < segments.length - 1) setSegmentIndex(segmentIndex + 1);
  };

  const advice = segments[safeIndex];
  const segStatus = advice ? getSegmentStatus(advice.segment_name) : "neutral";

  return (
    <div className="fTab fTabWide fPlaybook fFadeIn">
      {/* Pipeline breadcrumb */}
      <div className="fBreadcrumb">
        <span className="fBreadcrumbStrong">{personaCount} personas</span>
        <span aria-hidden="true">→</span>
        <span className="fBreadcrumbStrong">{segmentCount} segments</span>
        <span aria-hidden="true">→</span>
        <span className="fBreadcrumbStrong">{archetypes.length} archetypes</span>
        <span aria-hidden="true">→</span>
        <span className="fBreadcrumbStrong">{themeCount} themes</span>
        <span aria-hidden="true">→</span>
        <span className={`fBreadcrumbVerdict ${verdictClass}Text`}>1 strategic verdict</span>
      </div>

      {/* Zone 1: The Verdict */}
      <div className={`fVerdictCard ${verdictClass}`}>
        <div className={`fVerdictGlow ${verdictClass}Glow`} aria-hidden="true" />
        <div className="fRelative">
          <div className="fVerdictHead">
            <span className="fVerdictBadge">{verdict}</span>
            <span className="fVerdictLabel">Strategic Verdict</span>
          </div>

          <p className="fAdvisorMessage">{stripQuotes(strategicPlan.advisor_message)}</p>

          <div className="fRationaleBox">
            <p className="fBlockLabel fMb2">Strategic Rationale</p>
            <p className="fRationaleText">{strategicPlan.overall_strategy.strategic_rationale}</p>
          </div>
        </div>
      </div>

      {/* Zone 2: Delta Analysis */}
      <div>
        <h2 className="fHeadingIcon">
          <TrendingUp size={20} className="fIconBlue" aria-hidden="true" />
          Baseline vs. Simulated Impact
        </h2>

        <div className="fCard fDeltaCard">
          {strategicPlan.delta_analysis.metrics_comparison.map((metric, idx) => {
            const severityClass = SEVERITY_CLASS[metric.severity] || "fSevMedium";
            const isLast =
              idx === strategicPlan.delta_analysis.metrics_comparison.length - 1;
            return (
              <div
                key={idx}
                className={`fDeltaRow ${isLast ? "" : "fDeltaRowBordered"}`}
              >
                <div className="fDeltaMetric">
                  <span>{metric.metric}</span>
                </div>

                <div className="fDeltaCompare">
                  <span className="fDeltaBaseline">{metric.current_baseline}</span>
                  <ArrowRight size={16} className="fDeltaArrow" aria-hidden="true" />
                  <span className="fDeltaOutcome">{metric.simulated_outcome}</span>
                </div>

                <div className="fDeltaRight">
                  <span className={`fDeltaValue ${severityClass}Text`}>{metric.delta}</span>
                  <span className={`fSeverityPill ${severityClass}`}>{metric.severity}</span>
                </div>
              </div>
            );
          })}

          <div className="fNetAssessment">
            <p className="fBlockLabel fMb2">Net Assessment</p>
            <p className="fSoftText">{strategicPlan.delta_analysis.net_assessment}</p>
          </div>
        </div>
      </div>

      {/* Zone 3: Segment Playbook Carousel */}
      <div>
        <div className="fPlaybookHead">
          <h2 className="fHeadingIcon fMb0">
            <ClipboardList size={20} className="fIconBlue" aria-hidden="true" />
            Profit-Optimized Segment Playbook
          </h2>
          <span className="fPlaybookCount">
            {safeIndex + 1} / {segments.length}
          </span>
        </div>

        {segments.length > 0 && advice && (
          <div className="fPlaybookCarousel">
            <div className="fCard fPlaybookCard">
              <div className="fPlaybookCardHead">
                <h3 className="fPlaybookSegName">{advice.segment_name}</h3>
                <span className={`fRiskBadge ${STATUS_CLASS[segStatus] || "fStatusNeutral"}`}>
                  {STATUS_LABELS[segStatus] || segStatus}
                </span>
              </div>

              <div className="fApproachBox">
                <p className="fApproachLabel">Recommended Approach</p>
                <p className="fApproachText">{advice.recommended_approach}</p>
              </div>

              <div className="fProfitBox">
                <Coins size={16} className="fAmberIcon" aria-hidden="true" />
                <div>
                  <p className="fProfitLabel">Profit Consideration</p>
                  <p className="fProfitText">{advice.profit_consideration}</p>
                </div>
              </div>

              <div className="fAdviceCols">
                <div>
                  <p className="fAdviceLabel">Current Status</p>
                  <p className="fAdviceText">{advice.current_status_insight}</p>
                </div>
                <div>
                  <p className="fAdviceLabel">Simulated Impact</p>
                  <p className="fAdviceText">{advice.simulated_impact}</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSegmentPrev}
              disabled={segmentIndex === 0}
              aria-label="Previous segment"
              className={`fCarouselArrow fCarouselPrev ${
                segmentIndex === 0 ? "fCarouselArrowHidden" : ""
              }`}
            >
              <svg className="fChevron" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleSegmentNext}
              disabled={segmentIndex === segments.length - 1}
              aria-label="Next segment"
              className={`fCarouselArrow fCarouselNext ${
                segmentIndex === segments.length - 1 ? "fCarouselArrowHidden" : ""
              }`}
            >
              <svg className="fChevron" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

        {segments.length > 1 && (
          <div className="fDotsRow">
            {segments.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Segment ${idx + 1}`}
                aria-current={idx === segmentIndex}
                onClick={() => setSegmentIndex(idx)}
                className={`fPageDot ${idx === segmentIndex ? "fPageDotActive" : ""}`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Zone 4: The Pivot Path */}
      {hasPivot(strategicPlan) && (
        <div className="fPivotCard">
          <div className="fPivotTopLine" aria-hidden="true" />
          <div className="fRelative">
            <div className="fPivotHead">
              <RefreshCw size={20} className="fIconBlue" aria-hidden="true" />
              <h2 className="fSectionTitle">Suggested Pivot Strategy</h2>
            </div>

            <p className="fPivotCopy">
              Based on the analysis above, Foresight has formulated an optimized alternative strategy.
              You can re-run the entire simulation with this revised scenario to compare outcomes.
            </p>

            <div className="fRevisedBox">
              <p className="fApproachLabel">Revised Scenario</p>
              <p className="fRevisedText">{stripQuotes(strategicPlan.revised_scenario)}</p>
            </div>

            <button type="button" onClick={onPivot} className="fPrimaryBtn fPivotBtn">
              <RefreshCw size={20} aria-hidden="true" />
              Simulate This Strategy
            </button>

            <p className="fPivotHint">
              This will launch a fresh simulation with the revised scenario against the same company
              profile.
            </p>
          </div>
        </div>
      )}

      {/* Zone 5: Key Tradeoffs */}
      {strategicPlan.overall_strategy.key_tradeoffs?.length > 0 && (
        <div className="fTradeoffs">
          <p className="fBlockLabel fMb4">Key Tradeoffs to Consider</p>
          <div className="fTradeoffList">
            {strategicPlan.overall_strategy.key_tradeoffs.map((tradeoff, idx) => (
              <div key={idx} className="fTradeoffRow">
                <AlertTriangle size={16} className="fAmberDimIcon" aria-hidden="true" />
                <p className="fSoftText">{tradeoff}</p>
              </div>
            ))}
          </div>

          {strategicPlan.overall_strategy.profit_optimization_notes && (
            <div className="fProfitNotes">
              <p className="fBlockLabel fMb2">Profit Optimization Note</p>
              <p className="fMutedBody">
                {strategicPlan.overall_strategy.profit_optimization_notes}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
