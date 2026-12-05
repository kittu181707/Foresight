import type { AlignmentScore } from "../types/api";
import { scoreColor, signedScore } from "./DecisionScoreBar";

const ZERO_Y = 60;
const TICKS = [{ y: 14, label: "+100" }, { y: ZERO_Y, label: "0" }, { y: 106, label: "−100" }];

export function DecisionScoreChart({ title, alignment }: { title: string; alignment: AlignmentScore }) {
  const scores = [
    { label: "Combined", value: alignment.combined_alignment_score },
    { label: "Customers", value: alignment.customer_score },
    { label: "Investors", value: alignment.investor_score },
  ].filter((score): score is { label: string; value: number } => score.value != null);
  const accessibleScores = scores.map(({ label, value }) => `${label} ${signedScore(value, 1)}`).join(", ");

  return (
    <svg className="decision-score-chart" viewBox="0 0 320 128" role="img" aria-label={`${title} score graph: ${accessibleScores}`}>
      {TICKS.map(({ y, label }) => (
        <g key={label} aria-hidden="true">
          <line x1="40" x2="310" y1={y} y2={y} stroke={label === "0" ? "#777e8a" : "#323840"} strokeDasharray={label === "0" ? undefined : "3 4"} />
          <text x="34" y={y + 3.5} textAnchor="end" className="decision-chart-tick">{label}</text>
        </g>
      ))}
      {scores.map(({ label, value }, index) => {
        const x = 40 + ((index + 0.5) * 270) / scores.length;
        const height = Math.max(1.5, Math.min(Math.abs(value), 100) * 0.46);
        return (
          <g key={label}>
            <rect x={x - 14} y={value >= 0 ? ZERO_Y - height : ZERO_Y} width="28" height={height} rx="2" fill={scoreColor(value)}>
              <title>{label}: {signedScore(value, 1)}</title>
            </rect>
            <text x={x} y="123" textAnchor="middle" className="decision-chart-label" aria-hidden="true">{label}</text>
          </g>
        );
      })}
    </svg>
  );
}
