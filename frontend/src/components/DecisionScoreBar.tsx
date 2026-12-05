export function signedScore(value: number, precision = 2) {
  return `${value > 0 ? "+" : ""}${value.toFixed(precision)}`;
}

export function DecisionScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const halfWidth = Math.min(Math.abs(value), 100) / 2;
  return (
    <div className="decision-score-bar">
      <span>{label}</span>
      <div aria-hidden="true" className="decision-score-track">
        <span className={`decision-score-fill ${color}`} style={{ left: `${value >= 0 ? 50 : 50 - halfWidth}%`, width: `${halfWidth}%` }} />
      </div>
      <span className="text-right font-semibold tabular-nums">{signedScore(value, 1)}</span>
    </div>
  );
}
