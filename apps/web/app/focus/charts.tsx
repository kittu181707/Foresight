"use client";

import { useState } from "react";
import { m, useReducedMotion } from "motion/react";
import type { PersonaArchetype } from "./types";
import { ARCHETYPE_COLORS } from "./format";
import {
  AnimatedDonut,
  MOTION_EASE,
  ToleranceGauge,
  type DonutSegment,
} from "../motion-ui";

const LIGHT_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#0284c7",
  "#0d9488",
  "#6366f1",
  "#ea580c",
  "#be185d",
];

function lightTrack(track: string): string {
  // Replace legacy dark hex tracks with crisp porcelain tint for light UI
  if (/^#(1|2|0)/.test(track.trim())) return "#e2e8f0";
  return track;
}

export function ArchetypeDonut({
  archetypes,
  totalPersonas,
  activeIndex,
  onHoverIndex,
  onSelectIndex,
}: {
  archetypes: PersonaArchetype[];
  totalPersonas: number;
  activeIndex?: number | null;
  onHoverIndex?: (idx: number | null) => void;
  onSelectIndex?: (idx: number) => void;
}) {
  const [internalActive, setInternalActive] = useState<string | null>(null);
  const activeId =
    activeIndex !== undefined
      ? activeIndex === null
        ? null
        : String(activeIndex)
      : internalActive;

  const segments: DonutSegment[] = archetypes.map((arch, idx) => ({
    id: String(idx),
    label: arch.archetype_name,
    value: Math.max(0, Number(arch.weight_percentage) || 0),
    color:
      LIGHT_COLORS[idx % LIGHT_COLORS.length] ||
      ARCHETYPE_COLORS[idx % ARCHETYPE_COLORS.length],
  }));

  const activeSlice =
    activeId !== null ? archetypes[Number(activeId)] : undefined;

  return (
    <div className="fDonutWrap">
      <AnimatedDonut
        segments={segments}
        size={188}
        strokeWidth={24}
        centerValue={
          activeSlice ? `${activeSlice.weight_percentage}%` : totalPersonas
        }
        centerLabel={
          activeSlice
            ? activeSlice.archetype_name.split(/\s+/).slice(0, 2).join(" ")
            : totalPersonas === 1
              ? "persona"
              : "personas"
        }
        activeId={activeId}
        onHover={(id) => {
          setInternalActive(id);
          onHoverIndex?.(id === null ? null : Number(id));
        }}
        onSelect={
          onSelectIndex ? (id) => onSelectIndex(Number(id)) : undefined
        }
        ariaLabel={`${totalPersonas} personas across ${archetypes.length} archetypes`}
      />
    </div>
  );
}

export function BaselineRing({
  pct,
  color,
  track,
  label,
  textColor,
}: {
  pct: number;
  color: string;
  track: string;
  label: string;
  textColor?: string;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, pct));
  const circumference = 2 * Math.PI * 34;
  const targetOffset = circumference - (circumference * clamped) / 100;
  const resolvedText =
    !textColor || /^#f(8|f|1)|^#ec/i.test(textColor.trim())
      ? "var(--ink)"
      : textColor;

  return (
    <div className="fRingBox">
      <svg
        className="fRingSvg"
        viewBox="0 0 80 80"
        aria-hidden="true"
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle
          cx="40"
          cy="40"
          r="34"
          fill="transparent"
          stroke={lightTrack(track)}
          strokeWidth="7"
        />
        <m.circle
          cx="40"
          cy="40"
          r="34"
          fill="transparent"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduced ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: 0.8, ease: MOTION_EASE }}
        />
      </svg>
      <span
        className="fRingLabel fs-tabular"
        style={{ color: resolvedText, fontWeight: 700 }}
      >
        {label}
      </span>
    </div>
  );
}

export function ChurnRing({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, value));
  const color = value > 0.3 ? "#e11d48" : value > 0.15 ? "#d97706" : "#059669";
  const circumference = 2 * Math.PI * 26;
  const targetOffset = circumference - circumference * clamped;

  return (
    <div className="fChurnRing">
      <svg
        className="fRingSvg"
        viewBox="0 0 64 64"
        aria-hidden="true"
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle
          cx="32"
          cy="32"
          r="26"
          fill="transparent"
          stroke="#e2e8f0"
          strokeWidth="6"
        />
        <m.circle
          cx="32"
          cy="32"
          r="26"
          fill="transparent"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduced ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: 0.78, ease: MOTION_EASE }}
        />
      </svg>
      <span className="fChurnRingValue fs-tabular" style={{ color }}>
        {(value * 100).toFixed(0)}%
      </span>
    </div>
  );
}

export function NpsGauge({ nps }: { nps: number }) {
  const safe = Number.isFinite(nps) ? Math.max(-100, Math.min(100, nps)) : 0;
  return (
    <ToleranceGauge
      value={safe}
      target={0}
      min={-100}
      max={100}
      tone={safe > 30 ? "positive" : safe > 0 ? "amber" : "rose"}
      leftLabel="-100 detractors"
      centerLabel="0"
      rightLabel="+100 promoters"
      ariaLabel={`Net Promoter Score ${safe}`}
    />
  );
}
