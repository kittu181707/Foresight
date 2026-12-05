export function signedScore(value: number, precision = 2) {
  return `${value > 0 ? "+" : ""}${value.toFixed(precision)}`;
}

export function scoreColor(value: number) {
  return value < 0 ? "#fda4af" : value > 0 ? "#6ee7b7" : "#a1a1aa";
}

export function DecisionScoreBar({ label, value }: { label: string; value: number }) {
  const halfWidth = Math.min(Math.abs(value), 100) / 2;
  return (
    <div className="decision-score-bar">
      <span>{label}</span>
      <div aria-hidden="true" className="decision-score-track">
        <span className="decision-score-fill" style={{ backgroundColor: scoreColor(value), left: `${value >= 0 ? 50 : 50 - halfWidth}%`, width: `${halfWidth}%` }} />
      </div>
      <span className="text-right font-semibold tabular-nums" style={{ color: scoreColor(value) }}>{signedScore(value, 1)}</span>
    </div>
  );
}
