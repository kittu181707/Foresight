"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, Info, RotateCcw, Save } from "lucide-react";
import type { Actuals, ActualsInput, MarketMetrics } from "./types";
import {
  actualsEmpty,
  compareOutcomes,
  formatDate,
  formatSigned,
  validateActualsInput,
} from "./format";
import {
  DeltaBadge,
  LiftCard,
  StatusPill,
  ToleranceGauge,
  type AccentColor,
  type Tone,
} from "../motion-ui";

function toText(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function parseField(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  return Number(trimmed);
}

export function actualsToInput(actuals: Actuals | null | undefined): ActualsInput {
  return {
    observed_churn:
      typeof actuals?.observed_churn === "number" ? actuals.observed_churn : null,
    observed_nps: typeof actuals?.observed_nps === "number" ? actuals.observed_nps : null,
    notes: String(actuals?.notes ?? ""),
  };
}

function deltaTone(delta: number | null): Tone {
  if (delta === null) return "neutral";
  const abs = Math.abs(delta);
  if (abs <= 5) return "positive";
  if (abs <= 15) return "amber";
  return "rose";
}

function deltaLabel(delta: number | null): string {
  if (delta === null) return "Awaiting actual";
  const abs = Math.abs(delta);
  if (abs <= 5) return "Within ±5 pts";
  if (abs <= 15) return "Within ±15 pts";
  return "Outside tolerance";
}

export default function ActualsForm({
  actuals,
  metrics,
  onSubmit,
  busy = false,
  error = null,
  disabled = false,
  disabledHint,
}: {
  actuals: Actuals | null | undefined;
  metrics?: MarketMetrics | null;
  onSubmit: (input: ActualsInput) => Promise<boolean>;
  busy?: boolean;
  error?: string | null;
  disabled?: boolean;
  disabledHint?: string;
}) {
  const [churnText, setChurnText] = useState(toText(actuals?.observed_churn));
  const [npsText, setNpsText] = useState(toText(actuals?.observed_nps));
  const [notes, setNotes] = useState(String(actuals?.notes ?? ""));
  const [localError, setLocalError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  const recordedChurn = actuals?.observed_churn ?? null;
  const recordedNps = actuals?.observed_nps ?? null;
  const recordedNotes = actuals?.notes ?? "";
  const recordedAt = actuals?.recorded_at ?? null;

  useEffect(() => {
    setChurnText(toText(recordedChurn));
    setNpsText(toText(recordedNps));
    setNotes(recordedNotes);
  }, [recordedChurn, recordedNps, recordedNotes, recordedAt]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), 4000);
    return () => clearTimeout(timer);
  }, [flash]);

  const hasRecorded = Boolean(
    recordedChurn !== null ||
      recordedNps !== null ||
      String(recordedNotes).trim().length > 0,
  );

  const isDirty =
    churnText !== toText(recordedChurn) ||
    npsText !== toText(recordedNps) ||
    notes !== recordedNotes;

  const input: ActualsInput = useMemo(
    () => ({
      observed_churn: parseField(churnText),
      observed_nps: parseField(npsText),
      notes,
    }),
    [churnText, npsText, notes],
  );

  // Live preview falls back to saved actuals so the right card stays grounded in real data.
  const outcomes = useMemo(() => compareOutcomes(metrics, actuals), [metrics, actuals]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled || busy) return;
    setFlash(false);
    setLocalError(null);
    const problem = validateActualsInput(input);
    if (problem) {
      setLocalError(problem);
      return;
    }
    if (actualsEmpty(input)) {
      setLocalError("Enter observed churn, observed NPS, or a note before saving.");
      return;
    }
    const ok = await onSubmit({
      observed_churn: input.observed_churn,
      observed_nps: input.observed_nps,
      notes: input.notes.trim(),
    });
    if (ok) setFlash(true);
  }

  async function clear() {
    if (disabled || busy) return;
    setFlash(false);
    setLocalError(null);
    const ok = await onSubmit({ observed_churn: null, observed_nps: null, notes: "" });
    if (ok) {
      setChurnText("");
      setNpsText("");
      setNotes("");
    }
  }

  function discard() {
    setLocalError(null);
    setFlash(false);
    setChurnText(toText(recordedChurn));
    setNpsText(toText(recordedNps));
    setNotes(recordedNotes);
  }

  const churnTone = deltaTone(outcomes.churnDelta);
  const npsTone = deltaTone(outcomes.npsDelta);

  const measuredDeltas = [outcomes.churnDelta, outcomes.npsDelta].filter(
    (d): d is number => d !== null,
  );
  const overallTone: Tone = !measuredDeltas.length
    ? "neutral"
    : measuredDeltas.every((d) => Math.abs(d) <= 5)
      ? "positive"
      : measuredDeltas.some((d) => Math.abs(d) > 15)
        ? "rose"
        : "amber";
  const overallLabel = !measuredDeltas.length
    ? "Awaiting actuals"
    : overallTone === "positive"
      ? "Close match"
      : overallTone === "rose"
        ? "Outside tolerance"
        : "Directional match";
  const rightAccent: AccentColor =
    overallTone === "positive"
      ? "emerald"
      : overallTone === "rose"
        ? "rose"
        : overallTone === "amber"
          ? "amber"
          : "slate";

  const summaryText = !measuredDeltas.length
    ? "Save observed churn and/or NPS on the left to compare real-world results against this run’s simulated indicators."
    : overallTone === "positive"
      ? measuredDeltas.length === 2
        ? "Both indicators landed inside the ±5 point tolerance. The simulated cohort tracked real-world response closely."
        : "The recorded indicator landed inside the ±5 point tolerance of the simulation."
      : overallTone === "rose"
        ? "At least one recorded indicator diverged by more than 15 points from the simulation. Revisit the key assumptions and drivers."
        : "Recorded outcomes are directionally consistent with the simulation, with variance outside ±5 points.";

  return (
    <div className="fs-grid fs-grid-2" style={{ gap: 18 }}>
      {/* LEFT CARD: Record actuals */}
      <LiftCard accent="cobalt" padding="md">
        <div className="fs-card-head fs-wrap">
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Record actuals</h3>
            <p className="hint" style={{ margin: "3px 0 0" }}>
              Observed results from the pilot or launch — leave fields blank until known.
            </p>
          </div>
          {hasRecorded ? (
            <StatusPill tone="positive" dot>
              Saved{recordedAt ? ` ${formatDate(recordedAt)}` : ""}
            </StatusPill>
          ) : (
            <StatusPill tone="neutral">Not recorded</StatusPill>
          )}
        </div>

        <form
          className="fs-stack"
          style={{ gap: 14, flex: 1 }}
          onSubmit={submit}
        >
          {disabled && disabledHint && (
            <div className="fs-callout" data-tone="amber">
              <span>{disabledHint}</span>
            </div>
          )}

          <div className="fs-grid fs-grid-2" style={{ gap: 12, alignItems: "start" }}>
            <label style={{ margin: 0 }}>
              Observed annual churn (%)
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.1"
                placeholder="e.g. 12.5"
                value={churnText}
                disabled={disabled || busy}
                onChange={(event) => setChurnText(event.target.value)}
              />
              <span
                className="hint"
                style={{ display: "block", margin: "5px 0 0", fontSize: 12 }}
              >
                {outcomes.simulatedChurn !== null
                  ? `Simulation estimated ${outcomes.simulatedChurn.toFixed(1)}% at-risk churn.`
                  : "Simulated churn unavailable for this run."}
              </span>
            </label>

            <label style={{ margin: 0 }}>
              Observed NPS
              <input
                type="number"
                inputMode="numeric"
                min={-100}
                max={100}
                step="1"
                placeholder="e.g. +34"
                value={npsText}
                disabled={disabled || busy}
                onChange={(event) => setNpsText(event.target.value)}
              />
              <span
                className="hint"
                style={{ display: "block", margin: "5px 0 0", fontSize: 12 }}
              >
                {outcomes.simulatedNps !== null
                  ? `Simulation estimated ${formatSigned(outcomes.simulatedNps)} before launch.`
                  : "Simulated NPS unavailable for this run."}
              </span>
            </label>
          </div>

          <div className="fs-stack" style={{ gap: 4 }}>
            <label htmlFor="focus-actuals-notes" style={{ margin: 0 }}>
              Notes / data source
            </label>
            <textarea
              id="focus-actuals-notes"
              rows={3}
              maxLength={1000}
              placeholder="e.g. 30-day post-launch cohort (n=1,240), analytics + post-purchase survey"
              value={notes}
              disabled={disabled || busy}
              onChange={(event) => setNotes(event.target.value)}
            />
            <span
              className="hint fs-tabular"
              style={{ margin: 0, textAlign: "right", fontSize: 11.5 }}
            >
              {notes.length} / 1000
            </span>
          </div>

          <div className="fs-callout" data-tone="cobalt">
            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              Enter observed churn, observed NPS, or a note before saving.
              Recording actuals does not change the simulation — it stores
              reality beside it.
            </span>
          </div>

          {(localError || error) && (
            <div className="fs-callout" data-tone="rose" role="alert">
              <span>{localError || error}</span>
            </div>
          )}
          {flash && !localError && !error && (
            <div className="fs-callout" data-tone="emerald" role="status">
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Outcome recorded — the simulation now has a real-world check.
              </span>
            </div>
          )}

          <div className="fs-card-foot fs-wrap" style={{ gap: 8 }}>
            {hasRecorded ? (
              <button
                type="button"
                className="fs-btn fs-btn-ghost fs-btn-sm"
                style={{ color: "var(--rose-ink)" }}
                onClick={clear}
                disabled={disabled || busy}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Clear actuals
              </button>
            ) : (
              <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                Stored on this run record
              </span>
            )}
            <div className="fs-row fs-wrap" style={{ gap: 8 }}>
              {isDirty && (
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={discard}
                  disabled={disabled || busy}
                >
                  Discard
                </button>
              )}
              <button
                type="submit"
                className="primary fs-btn-sm"
                disabled={disabled || busy || actualsEmpty(input)}
              >
                <Save size={14} aria-hidden="true" />
                {busy ? "Saving…" : hasRecorded ? "Update actuals" : "Save actuals"}
              </button>
            </div>
          </div>
        </form>
      </LiftCard>

      {/* RIGHT CARD: Simulated vs actual */}
      <LiftCard accent={rightAccent} padding="md">
        <div className="fs-card-head fs-wrap">
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Simulated vs actual</h3>
            <p className="hint" style={{ margin: "3px 0 0" }}>
              Deltas and ±5 point tolerance check
            </p>
          </div>
          <StatusPill
            tone={overallTone}
            icon={overallTone === "positive" ? <CheckCircle2 size={13} /> : undefined}
            dot={overallTone !== "positive"}
          >
            {overallLabel}
          </StatusPill>
        </div>

        <div className="fs-stack" style={{ gap: 12, flex: 1 }}>
          {/* Churn tolerance row */}
          <div className="fs-val-row">
            <div className="fs-between fs-wrap" style={{ gap: 6 }}>
              <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                  Churn
                </strong>
                <StatusPill tone={churnTone}>{deltaLabel(outcomes.churnDelta)}</StatusPill>
              </div>
              <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                lower is better
              </span>
            </div>
            <div className="fs-val-metrics fs-wrap">
              <div className="fs-row" style={{ gap: 10 }}>
                <div>
                  <span className="hint" style={{ display: "block", margin: 0, fontSize: 11 }}>
                    Simulated
                  </span>
                  <strong style={{ fontSize: 20, color: "var(--ink)" }}>
                    {outcomes.simulatedChurn !== null
                      ? `${outcomes.simulatedChurn.toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>
                <span className="hint" style={{ margin: 0, fontSize: 16 }} aria-hidden="true">
                  →
                </span>
                <div>
                  <span className="hint" style={{ display: "block", margin: 0, fontSize: 11 }}>
                    Observed
                  </span>
                  <strong style={{ fontSize: 20, color: "var(--ink)" }}>
                    {outcomes.observedChurn !== null
                      ? `${outcomes.observedChurn.toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <span className="hint" style={{ display: "block", margin: "0 0 2px", fontSize: 11 }}>
                  Delta
                </span>
                {outcomes.churnDelta !== null ? (
                  <DeltaBadge
                    value={outcomes.churnDelta}
                    unit=" pts"
                    decimals={1}
                    tone={churnTone}
                  />
                ) : (
                  <StatusPill tone="neutral">—</StatusPill>
                )}
              </div>
            </div>
            <ToleranceGauge
              value={outcomes.observedChurn ?? outcomes.simulatedChurn ?? 0}
              target={outcomes.simulatedChurn ?? undefined}
              min={
                outcomes.simulatedChurn !== null
                  ? Math.max(0, outcomes.simulatedChurn - 15)
                  : 0
              }
              max={
                outcomes.simulatedChurn !== null
                  ? Math.min(100, outcomes.simulatedChurn + 15)
                  : 100
              }
              tolerance={outcomes.simulatedChurn !== null ? 5 : undefined}
              tone={outcomes.observedChurn !== null ? churnTone : "neutral"}
              leftLabel="−5 pts tolerance"
              centerLabel={
                outcomes.observedChurn !== null ? "observed" : "awaiting actual"
              }
              rightLabel="+5 pts"
              ariaLabel="Churn simulated vs observed tolerance gauge"
            />
          </div>

          {/* NPS tolerance row */}
          <div className="fs-val-row">
            <div className="fs-between fs-wrap" style={{ gap: 6 }}>
              <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                  Net promoter score
                </strong>
                <StatusPill tone={npsTone}>{deltaLabel(outcomes.npsDelta)}</StatusPill>
              </div>
              <span className="hint" style={{ margin: 0, fontSize: 11.5 }}>
                higher is better
              </span>
            </div>
            <div className="fs-val-metrics fs-wrap">
              <div className="fs-row" style={{ gap: 10 }}>
                <div>
                  <span className="hint" style={{ display: "block", margin: 0, fontSize: 11 }}>
                    Simulated
                  </span>
                  <strong style={{ fontSize: 20, color: "var(--ink)" }}>
                    {outcomes.simulatedNps !== null
                      ? formatSigned(outcomes.simulatedNps)
                      : "—"}
                  </strong>
                </div>
                <span className="hint" style={{ margin: 0, fontSize: 16 }} aria-hidden="true">
                  →
                </span>
                <div>
                  <span className="hint" style={{ display: "block", margin: 0, fontSize: 11 }}>
                    Observed
                  </span>
                  <strong style={{ fontSize: 20, color: "var(--ink)" }}>
                    {outcomes.observedNps !== null
                      ? formatSigned(outcomes.observedNps)
                      : "—"}
                  </strong>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <span className="hint" style={{ display: "block", margin: "0 0 2px", fontSize: 11 }}>
                  Delta
                </span>
                {outcomes.npsDelta !== null ? (
                  <DeltaBadge
                    value={outcomes.npsDelta}
                    unit=" pts"
                    decimals={0}
                    tone={npsTone}
                  />
                ) : (
                  <StatusPill tone="neutral">—</StatusPill>
                )}
              </div>
            </div>
            <ToleranceGauge
              value={outcomes.observedNps ?? outcomes.simulatedNps ?? 0}
              target={outcomes.simulatedNps ?? undefined}
              min={
                outcomes.simulatedNps !== null
                  ? Math.max(-100, outcomes.simulatedNps - 20)
                  : -100
              }
              max={
                outcomes.simulatedNps !== null
                  ? Math.min(100, outcomes.simulatedNps + 20)
                  : 100
              }
              tolerance={outcomes.simulatedNps !== null ? 5 : undefined}
              tone={outcomes.observedNps !== null ? npsTone : "neutral"}
              leftLabel="−5 pts tolerance"
              centerLabel={
                outcomes.observedNps !== null ? "observed" : "awaiting actual"
              }
              rightLabel="+5 pts"
              ariaLabel="NPS simulated vs observed tolerance gauge"
            />
          </div>

          {String(recordedNotes).trim().length > 0 && (
            <div className="fs-card-flat" style={{ padding: "10px 13px" }}>
              <span className="fs-kpi-label">Saved notes / source</span>
              <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--ink-2)" }}>
                {recordedNotes}
              </p>
            </div>
          )}

          <div
            className="fs-callout"
            data-tone={overallTone === "positive" ? "emerald" : overallTone}
            style={{ marginTop: "auto" }}
          >
            <span>
              <strong>{overallLabel}.</strong> {summaryText}
            </span>
          </div>

          <p className="hint" style={{ margin: 0, fontSize: 11.5 }}>
            Simulated churn is the share of existing users predicted to reduce
            engagement or abandon; observed churn is your reported annual rate.
            Use the comparison directionally.
          </p>
        </div>
      </LiftCard>
    </div>
  );
}
