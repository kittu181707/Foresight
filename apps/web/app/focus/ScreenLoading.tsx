"use client";

import { useEffect, useState } from "react";

type IconKind = "scan" | "personas" | "metrics" | "strategy";

const PHASE_ORDER = ["Phase 1/4", "Phase 2/4", "Phase 3/4", "Phase 4/4"] as const;

const PHASE_DATA: Record<string, { title: string; tip: string; icon: IconKind }> = {
  "Phase 1/4": {
    title: "Building Your Focus Group",
    tip: "The focus simulator is generating your AI focus group - diverse personas modeled on real-world demographic data, not random profiles. Each archetype is weighted to reflect the actual composition of this company's customer base.",
    icon: "scan",
  },
  "Phase 2/4": {
    title: "Simulating Individual Reactions",
    tip: "Each persona independently evaluates your scenario based on their income, habits, and pain points — just like a real focus group participant. No two reactions are alike because no two customers are alike.",
    icon: "personas",
  },
  "Phase 3/4": {
    title: "Crunching Market Intelligence",
    tip: "We compute 14 market indicators including NPS, churn risk, loyalty paradox rate, and income-sentiment correlation. Simultaneously, we fetch your company's real-world baseline to ground our predictions in reality.",
    icon: "metrics",
  },
  "Phase 4/4": {
    title: "Generating Strategic Playbook",
    tip: "Our strategic advisor compares simulated outcomes against your company's current metrics to deliver profit-optimized, segment-specific recommendations — the kind of analysis that typically costs thousands from a consulting firm.",
    icon: "strategy",
  },
};

function getPhaseKey(phase: string): string {
  for (const key of PHASE_ORDER) {
    if (phase.startsWith(key)) return key;
  }
  return "Phase 1/4";
}

export default function ScreenLoading({ phase }: { phase: string }) {
  const [fadeIn, setFadeIn] = useState(false);
  const [prevPhaseKey, setPrevPhaseKey] = useState("");

  const phaseKey = getPhaseKey(phase);
  const data = PHASE_DATA[phaseKey] || PHASE_DATA["Phase 1/4"];

  useEffect(() => {
    if (phaseKey !== prevPhaseKey) {
      setFadeIn(false);
      const timeout = setTimeout(() => {
        setFadeIn(true);
        setPrevPhaseKey(phaseKey);
      }, 150);
      return () => clearTimeout(timeout);
    }
  }, [phaseKey, prevPhaseKey]);

  useEffect(() => {
    const timeout = setTimeout(() => setFadeIn(true), 100);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <div className="fLoading" role="status" aria-live="polite">
      <div className={`fLoadingIconArea ${fadeIn ? "fShown" : ""}`}>
        {data.icon === "scan" && <ScanAnimation />}
        {data.icon === "personas" && <PersonasAnimation />}
        {data.icon === "metrics" && <MetricsAnimation />}
        {data.icon === "strategy" && <StrategyAnimation />}
      </div>

      <div className="fPhaseDots" aria-hidden="true">
        {PHASE_ORDER.map((item, idx) => {
          const isActive = item === phaseKey;
          const isPast = PHASE_ORDER.indexOf(item) < PHASE_ORDER.indexOf(phaseKey as (typeof PHASE_ORDER)[number]);
          return (
            <div key={item} className="fPhaseDotGroup">
              <div
                className={`fPhaseDot ${isActive ? "fPhaseDotActive" : isPast ? "fPhaseDotPast" : ""}`}
              />
              {idx < PHASE_ORDER.length - 1 && (
                <div className={`fPhaseLine ${isPast ? "fPhaseLinePast" : ""}`} />
              )}
            </div>
          );
        })}
      </div>

      <div className={`fLoadingText ${fadeIn ? "fShown" : ""}`}>
        <h2 className="fLoadingTitle">{data.title}</h2>
        <p className="fLoadingTip">{data.tip}</p>
      </div>

      <p className="fLoadingPhasePill">{phase}</p>
      <p className="fLoadingHint">This usually takes 60–90 seconds. Do not close this window.</p>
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
              boxShadow: `0 0 ${8 + (i % 3) * 4}px rgba(59,130,246,${0.2 + (i % 4) * 0.1})`,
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
          <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#3B82F6" strokeWidth="1.5" opacity="0.4">
            <animate attributeName="opacity" values="0.2;0.6;0.2" dur="2s" repeatCount="indefinite" begin={`${begin}s`} />
          </line>
        ))}
        {dots.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="3" fill="#3B82F6" opacity="0.4" />
        ))}
        <circle cx="48" cy="48" r="6" fill="#3B82F6">
          <animate attributeName="r" values="5;8;5" dur="2s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.6;1;0.6" dur="2s" repeatCount="indefinite" />
        </circle>
      </svg>
    </div>
  );
}
