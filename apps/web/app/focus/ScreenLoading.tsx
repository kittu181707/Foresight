"use client";

import { AnimatePresence, m } from "motion/react";
import {
  LiftCard,
  MiniMeter,
  MOTION_EASE,
  NumberTicker,
  ShimmerBar,
  StatusPill,
} from "../motion-ui";

type IconKind = "scan" | "personas" | "metrics" | "strategy";

const PHASE_ORDER = [
  "Phase 1/4",
  "Phase 2/4",
  "Phase 3/4",
  "Phase 4/4",
] as const;

const PHASE_DATA: Record<
  string,
  { title: string; tip: string; icon: IconKind; pct: number }
> = {
  "Phase 1/4": {
    title: "Building Your Focus Group",
    tip: "The focus simulator is generating your AI focus group — diverse personas modeled on real-world demographic data, not random profiles. Each archetype is weighted to reflect the actual composition of this company's customer base.",
    icon: "scan",
    pct: 25,
  },
  "Phase 2/4": {
    title: "Simulating Individual Reactions",
    tip: "Each persona independently evaluates your scenario based on their income, habits, and pain points — just like a real focus group participant. No two reactions are alike because no two customers are alike.",
    icon: "personas",
    pct: 50,
  },
  "Phase 3/4": {
    title: "Crunching Market Intelligence",
    tip: "We compute 14 market indicators including NPS, churn risk, loyalty paradox rate, and income-sentiment correlation. Simultaneously, we fetch your company's real-world baseline to ground our predictions in reality.",
    icon: "metrics",
    pct: 75,
  },
  "Phase 4/4": {
    title: "Generating Strategic Playbook",
    tip: "Our strategic advisor compares simulated outcomes against your company's current metrics to deliver profit-optimized, segment-specific recommendations — the kind of analysis that typically costs thousands from a consulting firm.",
    icon: "strategy",
    pct: 95,
  },
};

function getPhaseKey(phase: string): string {
  for (const key of PHASE_ORDER) {
    if (phase.startsWith(key)) return key;
  }
  return "Phase 1/4";
}

export default function ScreenLoading({ phase }: { phase: string }) {
  const phaseKey = getPhaseKey(phase);
  const data = PHASE_DATA[phaseKey] || PHASE_DATA["Phase 1/4"];
  const currentIdx = PHASE_ORDER.indexOf(
    phaseKey as (typeof PHASE_ORDER)[number],
  );

  return (
    <div className="fScreen fCenterCol" role="status" aria-live="polite">
      <LiftCard accent="cobalt" padding="lg">
        <div className="fLoading">
          <AnimatePresence mode="wait">
            <m.div
              key={phaseKey}
              className="fLoadingIconArea fShown"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: MOTION_EASE }}
            >
              {data.icon === "scan" && <ScanAnimation />}
              {data.icon === "personas" && <PersonasAnimation />}
              {data.icon === "metrics" && <MetricsAnimation />}
              {data.icon === "strategy" && <StrategyAnimation />}
            </m.div>
          </AnimatePresence>

          <div className="fPhaseDots" aria-hidden="true">
            {PHASE_ORDER.map((item, idx) => {
              const isActive = item === phaseKey;
              const isPast = idx < currentIdx;
              return (
                <div key={item} className="fPhaseDotGroup">
                  <div
                    className={`fPhaseDot ${
                      isActive
                        ? "fPhaseDotActive"
                        : isPast
                          ? "fPhaseDotPast"
                          : ""
                    }`}
                  />
                  {idx < PHASE_ORDER.length - 1 && (
                    <div
                      className={`fPhaseLine ${isPast ? "fPhaseLinePast" : ""}`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <m.div
              key={phaseKey + "-text"}
              className="fLoadingText fShown"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: MOTION_EASE }}
            >
              <h2 className="fLoadingTitle">{data.title}</h2>
              <p className="fLoadingTip">{data.tip}</p>
            </m.div>
          </AnimatePresence>

          <div className="fs-stack" style={{ width: "min(440px, 100%)" }}>
            <div className="fs-between">
              <StatusPill tone="cobalt" dot>
                {phase}
              </StatusPill>
              <span className="meta fs-tabular">
                <NumberTicker value={data.pct} suffix="%" />
              </span>
            </div>
            <MiniMeter value={data.pct} max={100} tone="cobalt" height={8} />
            <ShimmerBar height={6} width="100%" radius={999} />
          </div>

          <p className="fLoadingHint">
            This usually takes 60–90 seconds. Do not close this window.
          </p>
        </div>
      </LiftCard>
    </div>
  );
}

function ScanAnimation() {
  return (
    <div className="fScan" aria-hidden="true">
      <div className="fScanRing1" />
      <div className="fScanRing2" />
      <div className="fScanRing3" />
      <div className="fScanDot" />
      <div className="fScanSweep" />
    </div>
  );
}

function PersonasAnimation() {
  return (
    <div className="fPersonaStage" aria-hidden="true">
      <div className="fPersonaGrid">
        {Array.from({ length: 16 }).map((_, i) => (
          <div
            key={i}
            className="fPersonaDot"
            style={{
              animationDelay: `${i * 150}ms`,
              opacity: 0.3 + (i % 4) * 0.2,
              boxShadow: `0 0 ${8 + (i % 3) * 4}px rgba(37,99,235,${0.2 + (i % 4) * 0.1})`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function MetricsAnimation() {
  return (
    <div className="fMetricBars" aria-hidden="true">
      {[40, 65, 30, 80, 55, 45, 70].map((height, i) => (
        <div
          key={i}
          className="fMetricBar"
          style={{
            height: `${height}%`,
            animationDelay: `${i * 200}ms`,
            opacity: 0.4 + (i % 3) * 0.2,
          }}
        />
      ))}
      <div className="fMetricBase" />
    </div>
  );
}

function StrategyAnimation() {
  const lines: [number, number, number, number, number][] = [
    [10, 10, 48, 48, 0],
    [86, 10, 48, 48, 0.3],
    [10, 86, 48, 48, 0.6],
    [86, 86, 48, 48, 0.9],
    [48, 5, 48, 48, 1.2],
    [48, 91, 48, 48, 1.5],
  ];
  const dots: [number, number][] = [
    [10, 10],
    [86, 10],
    [10, 86],
    [86, 86],
    [48, 5],
    [48, 91],
  ];
  return (
    <div className="fStrategyStage" aria-hidden="true">
      <svg width="96" height="96" viewBox="0 0 96 96" className="fStrategySvg">
        {lines.map(([x1, y1, x2, y2, begin], idx) => (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#2563eb"
            strokeWidth="1.5"
            opacity="0.4"
          >
            <animate
              attributeName="opacity"
              values="0.2;0.65;0.2"
              dur="2s"
              repeatCount="indefinite"
              begin={`${begin}s`}
            />
          </line>
        ))}
        {dots.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="3" fill="#7c3aed" opacity="0.5" />
        ))}
        <circle cx="48" cy="48" r="6" fill="#2563eb">
          <animate
            attributeName="r"
            values="5;8;5"
            dur="2s"
            repeatCount="indefinite"
          />
          <animate
            attributeName="opacity"
            values="0.6;1;0.6"
            dur="2s"
            repeatCount="indefinite"
          />
        </circle>
      </svg>
    </div>
  );
}
