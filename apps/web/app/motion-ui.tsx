"use client";

import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  animate,
  domMax,
  m,
  useReducedMotion,
} from "motion/react";

export type AccentColor =
  | "cobalt"
  | "violet"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "slate";

export type Tone =
  | "positive"
  | "amber"
  | "rose"
  | "cobalt"
  | "violet"
  | "sky"
  | "neutral";

export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

export const SPRING_TAB = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const SPRING_MODAL = {
  type: "spring" as const,
  stiffness: 340,
  damping: 30,
  mass: 0.9,
};

export const TONE_COLORS: Record<Tone, string> = {
  positive: "#10b981",
  amber: "#f59e0b",
  rose: "#f43f5e",
  cobalt: "#7346db",
  violet: "#7c3aed",
  sky: "#0ea5e9",
  neutral: "#94a3b8",
};

const TONE_STROKES: Record<Tone, string> = {
  positive: "#059669",
  amber: "#d97706",
  rose: "#e11d48",
  cobalt: "#7346db",
  violet: "#6d28d9",
  sky: "#0284c7",
  neutral: "#64748b",
};

const noopSubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** Wraps client root with reduced-motion config and domMax features (supports layoutId). */
export function MotionShell({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax}>{children}</LazyMotion>
    </MotionConfig>
  );
}

export interface NumberTickerProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  locale?: string;
  sign?: boolean;
  format?: (value: number) => string;
  className?: string;
  animateOnMount?: boolean;
}

/** Smooth count-up / numeric transition with tabular-nums and SSR-safe initial output. */
export function NumberTicker({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  duration = 0.65,
  locale = "en-US",
  sign = false,
  format,
  className = "",
  animateOnMount = false,
}: NumberTickerProps) {
  const reduced = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(safeValue);
  const prevRef = useRef(animateOnMount ? 0 : safeValue);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!Number.isFinite(safeValue)) {
      setDisplay(0);
      prevRef.current = 0;
      return;
    }
    const shouldSkipFirst = !animateOnMount && !mountedRef.current;
    mountedRef.current = true;
    if (reduced || shouldSkipFirst) {
      setDisplay(safeValue);
      prevRef.current = safeValue;
      return;
    }
    const from = prevRef.current;
    prevRef.current = safeValue;
    if (from === safeValue) {
      setDisplay(safeValue);
      return;
    }
    const controls = animate(from, safeValue, {
      duration,
      ease: MOTION_EASE,
      onUpdate(latest) {
        setDisplay(latest);
      },
    });
    return () => controls.stop();
  }, [safeValue, duration, reduced, animateOnMount]);

  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    [locale, decimals],
  );

  const text = format
    ? format(display)
    : `${sign && display > 0 ? "+" : ""}${formatter.format(display)}`;

  return (
    <span className={`fs-tabular ${className}`.trim()}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
  disabled?: boolean;
  controls?: string;
  tabId?: string;
}

export interface SharedTabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  layoutId?: string;
  className?: string;
  rightSlot?: React.ReactNode;
}

/** Accessible horizontal tab bar with spring layoutId cobalt underline. */
export function SharedTabs({
  items,
  value,
  onChange,
  ariaLabel = "Tabs",
  layoutId,
  className = "",
  rightSlot,
}: SharedTabsProps) {
  const autoId = useId();
  const barLayoutId = layoutId ?? `fs-tab-underline-${autoId}`;
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: React.KeyboardEvent, idx: number) {
    const enabled = items
      .map((item, i) => ({ item, i }))
      .filter((x) => !x.item.disabled);
    if (!enabled.length) return;
    const pos = enabled.findIndex((x) => x.i === idx);
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = enabled[(pos + 1) % enabled.length].i;
    else if (e.key === "ArrowLeft")
      nextIdx = enabled[(pos - 1 + enabled.length) % enabled.length].i;
    else if (e.key === "Home") nextIdx = enabled[0].i;
    else if (e.key === "End") nextIdx = enabled[enabled.length - 1].i;
    if (nextIdx !== null) {
      e.preventDefault();
      btnRefs.current[nextIdx]?.focus();
      onChange(items[nextIdx].id);
    }
  }

  return (
    <div className={`fs-tabs-bar ${className}`.trim()}>
      <div className="fs-tabs" role="tablist" aria-label={ariaLabel}>
        {items.map((item, idx) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={item.tabId}
              aria-selected={active}
              aria-controls={item.controls}
              tabIndex={active ? 0 : -1}
              disabled={item.disabled}
              className="fs-tab"
              data-active={active || undefined}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {item.icon ? <span className="fs-tab-icon">{item.icon}</span> : null}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== "" ? (
                <span className="fs-tab-badge fs-tabular">{item.badge}</span>
              ) : null}
              {active ? (
                <m.span
                  layoutId={barLayoutId}
                  className="fs-tab-underline"
                  transition={SPRING_TAB}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>
      {rightSlot ? <div className="fs-tabs-right">{rightSlot}</div> : null}
    </div>
  );
}

export interface TabPanelProps {
  activeKey: string;
  children: React.ReactNode;
  className?: string;
  role?: string;
  ariaLabelledBy?: string;
  panelId?: string;
}

/** Subtle cross-fade container for tab content transitions. */
export function TabPanel({
  activeKey,
  children,
  className = "",
  role = "tabpanel",
  ariaLabelledBy,
  panelId,
}: TabPanelProps) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={activeKey}
        role={role}
        id={panelId}
        aria-labelledby={ariaLabelledBy}
        className={className}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, y: -4 }}
        transition={{ duration: 0.2, ease: MOTION_EASE }}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}

export interface PillItem {
  id: string;
  label: string;
  count?: number | string;
  tone?: Tone;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SlidingPillsProps {
  items: PillItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  layoutId?: string;
  size?: "sm" | "md";
  variant?: "segmented" | "chips";
  className?: string;
}

/** Segmented control or filter pill group with spring layoutId active background. */
export function SlidingPills({
  items,
  value,
  onChange,
  ariaLabel = "Filter options",
  layoutId,
  size = "md",
  variant = "segmented",
  className = "",
}: SlidingPillsProps) {
  const autoId = useId();
  const pillLayoutId = layoutId ?? `fs-pill-${autoId}`;

  return (
    <div
      className={`fs-seg-pills ${className}`.trim()}
      data-size={size}
      data-variant={variant}
      role="group"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            className="fs-seg-pill"
            data-active={active || undefined}
            data-tone={item.tone}
            aria-pressed={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
          >
            {active ? (
              <m.span
                layoutId={pillLayoutId}
                className="fs-seg-pill-bg"
                transition={SPRING_TAB}
                aria-hidden="true"
              />
            ) : null}
            <span className="fs-seg-pill-label">
              {item.icon ? <span className="fs-seg-pill-icon">{item.icon}</span> : null}
              <span>{item.label}</span>
              {item.count !== undefined && item.count !== "" ? (
                <span className="fs-seg-pill-count fs-tabular">{item.count}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface SpringModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  size?: "md" | "lg" | "xl";
  ariaLabel?: string;
  className?: string;
}

/** Accessible backdrop-blur modal dialog with AnimatePresence spring enter/exit, ESC close, and scroll lock. */
export function SpringModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  headerRight,
  footer,
  children,
  size = "lg",
  ariaLabel,
  className = "",
}: SpringModalProps) {
  const isClient = useIsClient();
  const reduced = useReducedMotion();
  const titleId = useId();

  useEffect(() => {
    if (!open || !isClient) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, isClient]);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <m.div
          className="fs-modal-backdrop"
          initial={reduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={!title ? ariaLabel : undefined}
            className={`fs-modal ${className}`.trim()}
            data-size={size}
            initial={
              reduced
                ? { opacity: 1, scale: 1, y: 0 }
                : { opacity: 0, scale: 0.96, y: 14 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reduced
                ? undefined
                : { opacity: 0, scale: 0.97, y: 10, transition: { duration: 0.15 } }
            }
            transition={SPRING_MODAL}
          >
            {title || headerRight ? (
              <div className="fs-modal-head">
                <div className="fs-modal-head-left">
                  {icon ? <span className="fs-modal-icon">{icon}</span> : null}
                  <div>
                    {title ? (
                      <h2 id={titleId} className="fs-modal-title">
                        {title}
                      </h2>
                    ) : null}
                    {subtitle ? <p className="fs-modal-sub">{subtitle}</p> : null}
                  </div>
                </div>
                <div className="fs-modal-head-right">
                  {headerRight}
                  <button
                    type="button"
                    className="fs-modal-close"
                    onClick={onClose}
                    aria-label="Close dialog"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            ) : null}
            <div className="fs-modal-body">{children}</div>
            {footer ? <div className="fs-modal-foot">{footer}</div> : null}
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

export interface LiftCardProps {
  children: React.ReactNode;
  accent?: AccentColor;
  padding?: "none" | "sm" | "md" | "lg";
  interactive?: boolean;
  as?: "div" | "article" | "section";
  className?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}

/** Elevated white SaaS card with optional 3px top accent bar and symmetric flex-column height. */
export function LiftCard({
  children,
  accent,
  padding = "md",
  interactive = false,
  as = "div",
  className = "",
  onClick,
  style,
}: LiftCardProps) {
  const Tag = as;
  return (
    <Tag
      className={`fs-card fs-lift-card ${accent ? "fs-card-accent" : ""} ${className}`.trim()}
      data-accent={accent}
      data-pad={padding}
      data-interactive={interactive || Boolean(onClick) || undefined}
      onClick={onClick}
      style={style}
    >
      {children}
    </Tag>
  );
}

export interface StaggerGridProps {
  children: React.ReactNode;
  cols?: 2 | 3 | 4 | "auto";
  gap?: "sm" | "md" | "lg";
  className?: string;
  style?: React.CSSProperties;
}

/** Responsive stretch-aligned grid for symmetric card rows. */
export function StaggerGrid({
  children,
  cols = "auto",
  gap = "md",
  className = "",
  style,
}: StaggerGridProps) {
  const colClass =
    cols === 2
      ? "fs-grid-2"
      : cols === 3
        ? "fs-grid-3"
        : cols === 4
          ? "fs-grid-4"
          : "fs-grid-auto";
  return (
    <div
      className={`fs-grid ${colClass} ${className}`.trim()}
      data-gap={gap}
      style={style}
    >
      {children}
    </div>
  );
}

export interface StaggerItemProps {
  children: React.ReactNode;
  index?: number;
  className?: string;
}

/** Subtle 40ms staggered reveal capped at 6 cards with zero layout shift. */
export function StaggerItem({
  children,
  index = 0,
  className = "",
}: StaggerItemProps) {
  const reduced = useReducedMotion();
  const delay = Math.min(Math.max(index, 0), 6) * 0.04;
  return (
    <m.div
      className={`fs-stagger-item ${className}`.trim()}
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay, ease: MOTION_EASE }}
    >
      {children}
    </m.div>
  );
}

export interface StatusPillProps {
  tone?: Tone;
  dot?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Semantic colored pill badge matching Foresight's chromatic system. */
export function StatusPill({
  tone = "neutral",
  dot = false,
  icon,
  children,
  className = "",
}: StatusPillProps) {
  return (
    <span className={`fs-pill ${className}`.trim()} data-tone={tone}>
      {dot ? <span className="fs-pill-dot" aria-hidden="true" /> : null}
      {icon ? <span className="fs-pill-icon">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}

export interface DeltaBadgeProps {
  value?: number;
  label?: string;
  unit?: string;
  tone?: Tone;
  invert?: boolean;
  decimals?: number;
  className?: string;
}

/** Compact delta pill (e.g. +13 pts, -5 pts) colored automatically or explicitly. */
export function DeltaBadge({
  value,
  label,
  unit = "",
  tone,
  invert = false,
  decimals = 0,
  className = "",
}: DeltaBadgeProps) {
  let resolvedTone: Tone = tone ?? "neutral";
  if (!tone && value !== undefined) {
    const dir = invert ? -value : value;
    resolvedTone = dir > 0 ? "positive" : dir < 0 ? "rose" : "neutral";
  }
  const formatted =
    label ??
    (value !== undefined
      ? `${value > 0 ? "+" : ""}${value.toFixed(decimals)}${unit}`
      : "");
  return (
    <span className={`fs-delta fs-tabular ${className}`.trim()} data-tone={resolvedTone}>
      {formatted}
    </span>
  );
}

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color?: string;
  tone?: Tone;
}

export interface AnimatedDonutProps {
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
  centerValue?: React.ReactNode;
  centerLabel?: React.ReactNode;
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string) => void;
  className?: string;
  ariaLabel?: string;
}

/** Zero-dependency SVG radial donut chart with animated strokeDashoffset and hover/select sync. */
export function AnimatedDonut({
  segments,
  size = 180,
  strokeWidth = 22,
  centerValue,
  centerLabel,
  activeId = null,
  onHover,
  onSelect,
  className = "",
  ariaLabel = "Breakdown chart",
}: AnimatedDonutProps) {
  const reduced = useReducedMotion();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  let offset = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((seg) => {
      const fraction = total > 0 ? seg.value / total : 0;
      const gap = total > 0 && segments.filter((x) => x.value > 0).length > 1 ? 2.5 : 0;
      const dashLen = Math.max(0, fraction * circumference - gap);
      const startOffset = offset;
      offset += fraction * circumference;
      return {
        ...seg,
        dashLen,
        startOffset,
        fillColor: seg.color ?? TONE_COLORS[seg.tone ?? "cobalt"],
      };
    });

  return (
    <div
      className={`fs-donut-wrap ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={ariaLabel}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e8edf6"
          strokeWidth={strokeWidth}
        />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {arcs.map((arc, i) => {
            const isHighlighted = activeId === arc.id;
            const isDimmed = activeId !== null && activeId !== arc.id;
            return (
              <m.circle
                key={arc.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.fillColor}
                strokeWidth={isHighlighted ? strokeWidth + 4 : strokeWidth}
                strokeLinecap="butt"
                strokeDasharray={`${arc.dashLen} ${circumference}`}
                strokeDashoffset={-arc.startOffset}
                initial={
                  reduced
                    ? false
                    : { strokeDasharray: `0 ${circumference}`, opacity: 0.25 }
                }
                animate={{
                  strokeDasharray: `${arc.dashLen} ${circumference}`,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                transition={{
                  duration: 0.72,
                  delay: Math.min(i * 0.06, 0.3),
                  ease: MOTION_EASE,
                }}
                className="fs-donut-arc"
                style={{ cursor: onSelect || onHover ? "pointer" : "default" }}
                onMouseEnter={() => onHover?.(arc.id)}
                onMouseLeave={() => onHover?.(null)}
                onFocus={() => onHover?.(arc.id)}
                onBlur={() => onHover?.(null)}
                onClick={() => onSelect?.(arc.id)}
                tabIndex={onSelect ? 0 : undefined}
                role={onSelect ? "button" : undefined}
                aria-label={`${arc.label}: ${arc.value}`}
              />
            );
          })}
        </g>
      </svg>
      {(centerValue !== undefined || centerLabel !== undefined) && (
        <div className="fs-donut-center">
          {centerValue !== undefined ? (
            <strong className="fs-donut-value fs-tabular">{centerValue}</strong>
          ) : null}
          {centerLabel !== undefined ? (
            <span className="fs-donut-label">{centerLabel}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}

export interface StackedSegment {
  id: string;
  label: string;
  value: number;
  color?: string;
  tone?: Tone;
}

export interface StackedSentimentBarProps {
  segments: StackedSegment[];
  total?: number;
  height?: number;
  showTooltip?: boolean;
  onSelect?: (id: string) => void;
  className?: string;
  ariaLabel?: string;
}

/** 100% horizontal stacked sentiment bar with animated scaleX segments and hover tooltip. */
export function StackedSentimentBar({
  segments,
  total,
  height = 10,
  showTooltip = true,
  onSelect,
  className = "",
  ariaLabel = "Sentiment distribution",
}: StackedSentimentBarProps) {
  const reduced = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const sum = total ?? segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const active = segments.find((s) => s.id === hoveredId) ?? null;

  return (
    <div
      className={`fs-stacked-wrap ${className}`.trim()}
      onMouseLeave={() => setHoveredId(null)}
    >
      <div
        className="fs-stacked-bar"
        style={{ height }}
        role="img"
        aria-label={ariaLabel}
      >
        {segments
          .filter((s) => s.value > 0)
          .map((seg, idx) => {
            const pct = sum > 0 ? (seg.value / sum) * 100 : 0;
            const bg = seg.color ?? TONE_COLORS[seg.tone ?? "neutral"];
            return (
              <m.button
                key={seg.id}
                type="button"
                className="fs-stacked-seg"
                style={{
                  width: `${pct}%`,
                  backgroundColor: bg,
                  transformOrigin: "left center",
                  opacity: hoveredId && hoveredId !== seg.id ? 0.45 : 1,
                  cursor: onSelect ? "pointer" : "default",
                }}
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.58,
                  delay: Math.min(idx * 0.05, 0.25),
                  ease: MOTION_EASE,
                }}
                onMouseEnter={() => setHoveredId(seg.id)}
                onFocus={() => setHoveredId(seg.id)}
                onBlur={() => setHoveredId(null)}
                onClick={() => onSelect?.(seg.id)}
                aria-label={`${seg.label}: ${seg.value} (${Math.round(pct)}%)`}
                tabIndex={onSelect ? 0 : -1}
              />
            );
          })}
      </div>
      {showTooltip && active && sum > 0 ? (
        <div className="fs-stacked-tooltip fs-tabular" role="tooltip">
          <span
            className="fs-stacked-tooltip-dot"
            style={{
              backgroundColor: active.color ?? TONE_COLORS[active.tone ?? "neutral"],
            }}
          />
          <strong>{active.label}</strong>
          <span>
            {active.value} · {Math.round((active.value / sum) * 100)}%
          </span>
        </div>
      ) : null}
    </div>
  );
}

export interface SparkMeterProps {
  values: number[];
  color?: string;
  tone?: Tone;
  width?: number;
  height?: number;
  showDot?: boolean;
  showArea?: boolean;
  className?: string;
  ariaLabel?: string;
}

/** Data-driven inline SVG sparkline with pathLength draw animation (never fabricates fake series). */
export function SparkMeter({
  values,
  color,
  tone = "positive",
  width = 112,
  height = 36,
  showDot = true,
  showArea = true,
  className = "",
  ariaLabel = "Trend sparkline",
}: SparkMeterProps) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const stroke = color ?? TONE_STROKES[tone];
  const valid = values.filter((v) => Number.isFinite(v));

  if (valid.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`fs-spark ${className}`.trim()}
        role="img"
        aria-label={ariaLabel}
      >
        <line
          x1={4}
          y1={height / 2}
          x2={width - 4}
          y2={height / 2}
          stroke="#cbd5e1"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const span = max - min || 1;
  const padX = 5;
  const padY = 6;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const pts = valid.map((v, i) => ({
    x: padX + (i / (valid.length - 1)) * innerW,
    y: padY + innerH - ((v - min) / span) * innerH,
  }));

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const last = pts[pts.length - 1];
  const first = pts[0];
  const areaPath = `${linePath} L${last.x.toFixed(1)},${height - 2} L${first.x.toFixed(1)},${height - 2} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`fs-spark ${className}`.trim()}
      role="img"
      aria-label={ariaLabel}
    >
      {showArea ? (
        <>
          <defs>
            <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#spark-${uid})`} />
        </>
      ) : null}
      <m.path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.7, ease: MOTION_EASE }}
      />
      {showDot ? (
        <m.circle
          cx={last.x}
          cy={last.y}
          r={3.2}
          fill={stroke}
          stroke="#ffffff"
          strokeWidth={1.5}
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, delay: 0.55 }}
        />
      ) : null}
    </svg>
  );
}

export interface BaselineLeverBarProps {
  value: number;
  baseline: number;
  min?: number;
  max?: number;
  label?: React.ReactNode;
  valueLabel?: React.ReactNode;
  deltaLabel?: React.ReactNode;
  tone?: "auto" | Tone;
  className?: string;
}

/** Horizontal lever bar with crisp baseline hairline tick and positive/negative delta band. */
export function BaselineLeverBar({
  value,
  baseline,
  min = 0,
  max = 100,
  label,
  valueLabel,
  deltaLabel,
  tone = "auto",
  className = "",
}: BaselineLeverBarProps) {
  const reduced = useReducedMotion();
  const span = Math.max(max - min, 1);
  const clampPct = (v: number) => Math.max(0, Math.min(100, ((v - min) / span) * 100));
  const basePct = clampPct(baseline);
  const valPct = clampPct(value);
  const delta = value - baseline;
  const resolvedTone: Tone =
    tone === "auto" ? (delta >= 0 ? "positive" : "rose") : tone;
  const fillLeft = Math.min(basePct, valPct);
  const fillWidth = Math.abs(valPct - basePct);
  const baseBarWidth = Math.min(basePct, valPct);

  return (
    <div className={`fs-lever ${className}`.trim()}>
      {label || valueLabel || deltaLabel ? (
        <div className="fs-lever-head">
          <div className="fs-lever-title">
            {label ? <span className="fs-lever-label">{label}</span> : null}
            {deltaLabel !== undefined ? (
              <DeltaBadge
                label={typeof deltaLabel === "string" ? deltaLabel : undefined}
                value={typeof deltaLabel === "string" ? undefined : delta}
                tone={resolvedTone}
              />
            ) : (
              <DeltaBadge value={delta} unit=" pts" tone={resolvedTone} />
            )}
          </div>
          <span className="fs-lever-val fs-tabular">
            {valueLabel ?? `${Math.round(value)}%`}
          </span>
        </div>
      ) : null}
      <div className="fs-lever-track">
        <div
          className="fs-lever-base"
          style={{ width: `${baseBarWidth}%` }}
        />
        {fillWidth > 0 ? (
          <m.div
            className="fs-lever-delta"
            data-tone={resolvedTone}
            style={{
              left: `${fillLeft}%`,
              width: `${fillWidth}%`,
              transformOrigin: delta >= 0 ? "left center" : "right center",
            }}
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.6, ease: MOTION_EASE }}
          />
        ) : null}
        <span
          className="fs-lever-tick"
          style={{ left: `${basePct}%` }}
          title={`Baseline ${baseline}`}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

export interface ToleranceGaugeProps {
  value: number;
  target?: number;
  min?: number;
  max?: number;
  tolerance?: number;
  tone?: "auto" | Tone;
  leftLabel?: string;
  centerLabel?: string;
  rightLabel?: string;
  showTargetTick?: boolean;
  className?: string;
  ariaLabel?: string;
}

/** Horizontal range/tolerance track for NPS (-100..+100) or Outcome Validation (±pts) with animated pin. */
export function ToleranceGauge({
  value,
  target,
  min = 0,
  max = 100,
  tolerance,
  tone = "auto",
  leftLabel,
  centerLabel,
  rightLabel,
  showTargetTick = true,
  className = "",
  ariaLabel = "Tolerance gauge",
}: ToleranceGaugeProps) {
  const reduced = useReducedMotion();
  const span = Math.max(max - min, 1);
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - min) / span) * 100));
  const pinPct = pct(value);
  const hasTarget = target !== undefined && Number.isFinite(target);
  const targetPct = hasTarget ? pct(target) : null;
  const bandStart =
    hasTarget && tolerance !== undefined ? pct(target - tolerance) : null;
  const bandEnd =
    hasTarget && tolerance !== undefined ? pct(target + tolerance) : null;
  const inTolerance =
    hasTarget && tolerance !== undefined
      ? Math.abs(value - target) <= tolerance
      : true;
  const resolvedTone: Tone =
    tone === "auto"
      ? hasTarget && tolerance !== undefined
        ? inTolerance
          ? "positive"
          : "amber"
        : "cobalt"
      : tone;

  return (
    <div className={`fs-gauge ${className}`.trim()} role="img" aria-label={ariaLabel}>
      <div className="fs-gauge-track">
        {bandStart !== null && bandEnd !== null ? (
          <div
            className="fs-gauge-band"
            style={{
              left: `${bandStart}%`,
              width: `${Math.max(0, bandEnd - bandStart)}%`,
            }}
          />
        ) : (
          <m.div
            className="fs-gauge-fill"
            data-tone={resolvedTone}
            style={{ width: `${pinPct}%`, transformOrigin: "left center" }}
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.65, ease: MOTION_EASE }}
          />
        )}
        {showTargetTick && targetPct !== null ? (
          <span
            className="fs-gauge-target"
            style={{ left: `${targetPct}%` }}
            aria-hidden="true"
          />
        ) : null}
        <m.span
          className="fs-gauge-pin"
          data-tone={resolvedTone}
          initial={reduced ? false : { left: `${targetPct ?? 0}%`, opacity: 0.4 }}
          animate={{ left: `${pinPct}%`, opacity: 1 }}
          transition={{ duration: 0.65, ease: MOTION_EASE }}
        />
      </div>
      {(leftLabel || centerLabel || rightLabel) && (
        <div className="fs-gauge-labels fs-tabular">
          <span>{leftLabel ?? ""}</span>
          <span>{centerLabel ?? ""}</span>
          <span>{rightLabel ?? ""}</span>
        </div>
      )}
    </div>
  );
}

export interface MiniMeterProps {
  value: number;
  max?: number;
  tone?: Tone;
  color?: string;
  height?: number;
  width?: number | string;
  className?: string;
  ariaLabel?: string;
}

/** Compact horizontal meter bar for Price Experiments weighted intent and Reaction Themes mentions. */
export function MiniMeter({
  value,
  max = 100,
  tone = "cobalt",
  color,
  height = 7,
  width = "100%",
  className = "",
  ariaLabel,
}: MiniMeterProps) {
  const reduced = useReducedMotion();
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const fill = color ?? TONE_COLORS[tone];
  return (
    <div
      className={`fs-mini-meter ${className}`.trim()}
      style={{ height, width }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-label={ariaLabel}
    >
      <m.div
        className="fs-mini-meter-fill"
        style={{
          width: `${pct}%`,
          backgroundColor: fill,
          transformOrigin: "left center",
        }}
        initial={reduced ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.58, ease: MOTION_EASE }}
      />
    </div>
  );
}

/** Subtle radial-masked drifting dot/grid wash for landing hero (static under prefers-reduced-motion). */
export function DriftGridBackdrop({
  children,
  className = "",
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`fs-drift-bg ${className}`.trim()}>
      <div className="fs-drift-grid" aria-hidden="true" />
      <div className="fs-drift-orbs" aria-hidden="true">
        <span className="fs-drift-orb fs-drift-orb-a" />
        <span className="fs-drift-orb fs-drift-orb-b" />
        <span className="fs-drift-orb fs-drift-orb-c" />
      </div>
      <div className="fs-drift-content">{children}</div>
    </div>
  );
}

/** Shared gradient shimmer skeleton for active simulations and loading panels. */
export function ShimmerBar({
  height = 14,
  width = "100%",
  radius = 8,
  className = "",
  label,
}: {
  height?: number;
  width?: number | string;
  radius?: number;
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={`fs-shimmer ${className}`.trim()}
      style={{ height, width, borderRadius: radius }}
      aria-label={label}
      aria-hidden={!label}
    />
  );
}

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #2563eb 0%, #6366f1 100%)",
  "linear-gradient(135deg, #7c3aed 0%, #ec4899 100%)",
  "linear-gradient(135deg, #059669 0%, #0d9488 100%)",
  "linear-gradient(135deg, #d97706 0%, #f97316 100%)",
  "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)",
  "linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)",
];

function hashName(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Deterministic colorful gradient initials circle for synthetic profiles and users. */
export function AvatarInitials({
  name,
  size = "md",
  className = "",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const bg = AVATAR_GRADIENTS[hashName(name || "?") % AVATAR_GRADIENTS.length];
  return (
    <span
      className={`fs-avatar ${className}`.trim()}
      data-size={size}
      style={{ background: bg }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
