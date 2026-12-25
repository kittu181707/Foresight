"use client";

import { useState } from "react";
import type { PersonaArchetype } from "./types";
import { ARCHETYPE_COLORS } from "./format";

const VIEW = 240;
const CX = VIEW / 2;
const CY = VIEW / 2;
const OUTER = 90;
const INNER = 65;
const PADDING = 4;

function polar(cx: number, cy: number, radius: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function donutSlice(start: number, end: number, outer: number, inner: number): string {
  const large = end - start > 180 ? 1 : 0;
  const oStart = polar(CX, CY, outer, start);
  const oEnd = polar(CX, CY, outer, end);
  const iEnd = polar(CX, CY, inner, end);
  const iStart = polar(CX, CY, inner, start);
  return [
    `M ${oStart.x.toFixed(3)} ${oStart.y.toFixed(3)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${oEnd.x.toFixed(3)} ${oEnd.y.toFixed(3)}`,
    `L ${iEnd.x.toFixed(3)} ${iEnd.y.toFixed(3)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${iStart.x.toFixed(3)} ${iStart.y.toFixed(3)}`,
    "Z",
  ].join(" ");
}

export function ArchetypeDonut({
  archetypes,
  totalPersonas,
}: {
  archetypes: PersonaArchetype[];
  totalPersonas: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const weights = archetypes.map((a) => Math.max(0, Number(a.weight_percentage) || 0));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const gapDeg = (PADDING / ((OUTER + INNER) / 2)) * (180 / Math.PI);
  let cursor = 0;

  const slices = archetypes.map((arch, index) => {
    const fraction = total > 0 ? weights[index] / total : 0;
    const span = fraction * 360;
    const start = cursor + (archetypes.length > 1 ? gapDeg / 2 : 0);
    const end = cursor + span - (archetypes.length > 1 ? gapDeg / 2 : 0);
    cursor += span;
    return {
      arch,
      index,
      color: ARCHETYPE_COLORS[index % ARCHETYPE_COLORS.length],
      span,
      start,
      end: Math.max(start, end),
    };
  });
  const activeSlice = active !== null ? slices[active] : null;

  return (
    <div className="fDonutWrap" onMouseLeave={() => setActive(null)}>
      <svg
        className="fDonutSvg"
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        role="img"
        aria-label={`${totalPersonas} personas across ${archetypes.length} archetypes`}
      >
        <circle cx={CX} cy={CY} r={(OUTER + INNER) / 2} fill="none" stroke="#1A1A2E" strokeWidth={OUTER - INNER} />
        {slices.map((slice) => {
          if (slice.span <= 0) return null;
          const isFull = slice.span >= 359.99;
          const style = {
            filter: `drop-shadow(0px 0px 6px ${slice.color}80)`,
            opacity: active === null || active === slice.index ? 1 : 0.32,
            transition: "opacity 160ms ease",
          };
          if (isFull) {
            return (
              <circle
                key={slice.index}
                cx={CX}
                cy={CY}
                r={(OUTER + INNER) / 2}
                fill="none"
                stroke={slice.color}
                strokeWidth={OUTER - INNER}
                style={style}
                onMouseEnter={() => setActive(slice.index)}
              />
            );
          }
          return (
            <path
              key={slice.index}
              d={donutSlice(slice.start, slice.end, OUTER, INNER)}
              fill={slice.color}
              style={{ ...style, cursor: "pointer" }}
              onMouseEnter={() => setActive(slice.index)}
            />
          );
        })}
      </svg>
      <div className="fDonutCenter" aria-hidden={activeSlice ? "true" : undefined}>
        <span className="fDonutTotal">{totalPersonas}</span>
        <span className="fDonutLabel">Personas</span>
      </div>
      {activeSlice && (
        <div className="fDonutTip" role="status">
          <span
            className="fDot"
            style={{ background: activeSlice.color, boxShadow: `0 0 8px ${activeSlice.color}` }}
          />
          <span className="fDonutTipName">{activeSlice.arch.archetype_name}</span>
          <span className="fDonutTipVal">{activeSlice.arch.weight_percentage}%</span>
        </div>
      )}
    </div>
  );
}

// Oracus Tab 2 rings: 80x80, radius 36, circumference 226.
export function BaselineRing({
  pct,
  color,
  track,
  label,
  textColor = "#F8FAFC",
}: {
  pct: number;
  color: string;
  track: string;
  label: string;
  textColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="fRingBox">
      <svg className="fRingSvg fRingRotate" viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="transparent" stroke={track} strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r="36"
          fill="transparent"
          stroke={color}
          strokeWidth="6"
          strokeDasharray="226"
          strokeDashoffset={226 - (226 * clamped) / 100}
          style={{ filter: `drop-shadow(0 0 8px ${color}99)`, transition: "stroke-dashoffset 1s ease" }}
        />
      </svg>
      <span className="fRingLabel" style={{ color: textColor }}>
        {label}
      </span>
    </div>
  );
}

// Oracus Tab 5 churn ring: 64x64, radius 28, circumference 176.
export function ChurnRing({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(1, value));
  const color = value > 0.3 ? "#F43F5E" : value > 0.15 ? "#F59E0B" : "#10B981";
  return (
    <div className="fChurnRing">
      <svg className="fRingSvg fRingRotate" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" fill="transparent" stroke="#2A2A3E" strokeWidth="5" />
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="transparent"
          stroke={color}
          strokeWidth="5"
          strokeDasharray="176"
          strokeDashoffset={176 - 176 * clamped}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${color})`, transition: "stroke-dashoffset 1s ease" }}
        />
      </svg>
      <span className="fChurnRingValue" style={{ color }}>
        {(value * 100).toFixed(0)}%
      </span>
    </div>
  );
}

export function NpsGauge({ nps }: { nps: number }) {
  const position = Math.max(2, Math.min(98, ((nps + 100) / 200) * 100));
  return (
    <div className="fNpsGauge">
      <div className="fNpsTrack">
        <div className="fNpsCenterLine" />
        <div className="fNpsThumb" style={{ left: `calc(${position}% - 8px)` }} />
      </div>
      <div className="fNpsScale">
        <span className="fNpsNeg">-100</span>
        <span className="fNpsZero">0</span>
        <span className="fNpsPos">+100</span>
      </div>
    </div>
  );
}
