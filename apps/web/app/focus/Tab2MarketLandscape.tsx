import { Info, Zap } from "lucide-react";
import type { BaselineContext, DemographicMap } from "./types";

import { BaselineRing } from "./charts";
import {
  LiftCard,
  ShimmerBar,
  StatusPill,
} from "../motion-ui";

export default function Tab2MarketLandscape({
  demographicMap,
  baseline,
}: {
  demographicMap: DemographicMap | null;
  baseline: BaselineContext | null;
}) {
  if (!demographicMap || !baseline) {
    return (
      <LiftCard padding="md">
        <div className="fs-stack" style={{ gap: 12 }}>
          <p className="fd-note">Loading market data…</p>
          <ShimmerBar height={24} />
          <ShimmerBar height={24} width="82%" />
          <ShimmerBar height={80} />
        </div>
      </LiftCard>
    );
  }

  // Skip unknown values, ranges and dates instead of showing an invented gauge.
  const metric = (raw: string | null | undefined, min: number) => {
    if (!raw) return null;
    const values = raw.match(/[+-]?\d+(?:\.\d+)?/g);
    if (values?.length !== 1 || /unknown|unavailable|not reported/i.test(raw)) return null;
    const value = Number(values[0]);
    return value >= min && value <= 100 ? value : null;
  };
  const churnNum = metric(baseline.current_estimated_churn, 0);
  const npsNum = metric(baseline.current_estimated_nps, -100);


  return (
    <div className="fs-stack fFadeIn">
      <div className="fs-grid fs-grid-2">
        <LiftCard accent="rose" padding="md">
          <div className="fs-row" style={{ gap: 18, alignItems: "center" }}>
            {churnNum !== null && <BaselineRing
              pct={churnNum}
              color="#e11d48"
              track="#ffe4e6"
              label={`${churnNum}%`}
              textColor="var(--ink)"
            />}
            <div style={{ minWidth: 0 }}>
              <span className="fs-kicker" style={{ color: "var(--rose-ink)" }}>
                Estimated annual churn
              </span>
              <div
                className="fs-kpi-value"
                style={{ fontSize: 22, marginTop: 4 }}
              >
                {baseline.current_estimated_churn}
              </div>
            </div>
          </div>
          <div
            className="fs-callout"
            data-tone="rose"
            style={{ marginTop: "auto", paddingTop: 12 }}
          >
            <Info
              size={15}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>
              <strong>What this means:</strong> Share of customers expected to
              cancel or leave over the next year. Lower is better.
            </span>
          </div>
        </LiftCard>

        <LiftCard accent="emerald" padding="md">
          <div className="fs-row" style={{ gap: 18, alignItems: "center" }}>
            {npsNum !== null && <BaselineRing
              pct={(npsNum + 100) / 2}
              color="#059669"
              track="#d1fae5"
              label={`${npsNum > 0 ? "+" : ""}${npsNum}`}
              textColor="var(--ink)"
            />}
            <div style={{ minWidth: 0 }}>
              <span
                className="fs-kicker"
                style={{ color: "var(--emerald-ink)" }}
              >
                Estimated current NPS
              </span>
              <div
                className="fs-kpi-value"
                style={{ fontSize: 22, marginTop: 4 }}
              >
                {baseline.current_estimated_nps}
              </div>
            </div>
          </div>
          <div
            className="fs-callout"
            data-tone="emerald"
            style={{ marginTop: "auto", paddingTop: 12 }}
          >
            <Info
              size={15}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>
              <strong>What this means:</strong> Customer satisfaction and
              loyalty from -100 to +100. Higher means stronger advocacy.
            </span>
          </div>
        </LiftCard>
      </div>

      <LiftCard accent="amber" padding="md">
        <div className="fs-row" style={{ alignItems: "flex-start", gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "var(--radius-md)",
              background: "var(--amber-wash)",
              border: "1px solid var(--amber-line)",
              color: "var(--amber-ink)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Zap size={18} aria-hidden="true" />
          </div>
          <div style={{ minWidth: 0 }}>
            <span className="fs-kicker" style={{ color: "var(--amber-ink)" }}>
              Recent market moves
            </span>
            <p
              style={{
                marginTop: 6,
                fontSize: 14,
                lineHeight: 1.6,
                color: "var(--ink-2)",
              }}
            >
              {baseline.recent_market_moves}
            </p>
            {baseline.current_revenue_context && (
              <p className="fd-note" style={{ marginTop: 8 }}>
                <strong>Revenue context:</strong>{" "}
                {baseline.current_revenue_context}
              </p>
            )}
            {baseline.key_baseline_sources?.length > 0 && (
              <div className="fs-row fs-wrap" style={{ gap: 6, marginTop: 10 }}>
                {baseline.key_baseline_sources.map((src, idx) => (
                  <StatusPill key={idx} tone="neutral">
                    {src}
                  </StatusPill>
                ))}
              </div>
            )}
          </div>
        </div>
      </LiftCard>

      <div className="fs-grid fs-grid-2">
        <LiftCard accent="violet" padding="md">
          <div className="fs-card-head">
            <span className="fs-kicker" style={{ color: "var(--violet-ink)" }}>
              Behavioral segments
            </span>
            <StatusPill tone="violet">
              {demographicMap.behavioral_segments.length} segments
            </StatusPill>
          </div>
          <div className="fs-stack" style={{ gap: 10 }}>
            {demographicMap.behavioral_segments.map((segment, idx) => (
              <div
                key={idx}
                className="fs-card-flat fs-row"
                style={{ alignItems: "flex-start", gap: 10 }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "var(--violet)",
                    marginTop: 7,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 13.5,
                    lineHeight: 1.55,
                    color: "var(--ink-2)",
                  }}
                >
                  {segment}
                </span>
              </div>
            ))}
          </div>
        </LiftCard>

        <div className="fs-stack">
          <LiftCard accent="sky" padding="md">
            <span className="fs-kicker" style={{ color: "var(--sky-ink)" }}>
              Price sensitivity
            </span>
            <p
              style={{
                marginTop: 8,
                fontSize: 13.5,
                lineHeight: 1.6,
                color: "var(--ink-2)",
              }}
            >
              {demographicMap.price_sensitivity}
            </p>
          </LiftCard>

          <LiftCard accent="slate" padding="md">
            <span className="fs-kicker" style={{ color: "var(--muted)" }}>
              Geographic trends
            </span>
            <p
              style={{
                marginTop: 8,
                fontSize: 13.5,
                lineHeight: 1.6,
                color: "var(--ink-2)",
              }}
            >
              {demographicMap.geographic_trends}
            </p>
          </LiftCard>
        </div>
      </div>
    </div>
  );
}
