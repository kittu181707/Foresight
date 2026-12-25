"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import type { Actuals, ActualsInput, MarketMetrics } from "./types";
import {
  actualsEmpty,
  compareOutcomes,
  formatDate,
  formatSigned,
  validateActualsInput,
} from "./format";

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

  const input: ActualsInput = useMemo(
    () => ({
      observed_churn: parseField(churnText),
      observed_nps: parseField(npsText),
      notes,
    }),
    [churnText, npsText, notes],
  );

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

  const npsDeltaClass =
    outcomes.npsDelta === null
      ? ""
      : Math.abs(outcomes.npsDelta) <= 5
        ? "fTextEmerald"
        : Math.abs(outcomes.npsDelta) <= 15
          ? "fTextAmber"
          : "fTextRose";
  const churnDeltaClass =
    outcomes.churnDelta === null
      ? ""
      : Math.abs(outcomes.churnDelta) <= 5
        ? "fTextEmerald"
        : Math.abs(outcomes.churnDelta) <= 15
          ? "fTextAmber"
          : "fTextRose";

  const showCompare =
    outcomes.observedNps !== null ||
    outcomes.observedChurn !== null ||
    String(recordedNotes).trim().length > 0;

  return (
    <div className="fActuals">
      {hasRecorded && showCompare && (
        <div className="fOutcomeSummary">
          <div className="fOutcomeSummaryHead">
            <span className="fOutcomeRecorded">
              <CheckCircle2 size={15} aria-hidden="true" />
              Outcomes recorded
              {recordedAt ? ` · ${formatDate(recordedAt)}` : ""}
            </span>
            <span className="fOutcomeTag">Real-world check</span>
          </div>

          {(outcomes.observedNps !== null || outcomes.observedChurn !== null) && (
            <div className="fOutcomeGrid">
              {outcomes.observedNps !== null && (
                <div className="fOutcomeCell">
                  <p className="fOutcomeCellLabel">NPS · simulated vs observed</p>
                  <p className="fOutcomeCellValue">
                    <span className="fOutcomeSim">
                      {outcomes.simulatedNps === null
                        ? "—"
                        : formatSigned(outcomes.simulatedNps)}
                    </span>
                    <span className="fOutcomeArrow" aria-hidden="true">
                      →
                    </span>
                    <span className="fOutcomeObs">{formatSigned(outcomes.observedNps)}</span>
                  </p>
                  <p className="fOutcomeCellNote">
                    {outcomes.npsDelta === null ? (
                      "Simulated NPS unavailable."
                    ) : (
                      <>
                        Observed is{" "}
                        <strong className={npsDeltaClass}>
                          {formatSigned(outcomes.npsDelta)} pts
                        </strong>{" "}
                        {Math.abs(outcomes.npsDelta) <= 5
                          ? "from the simulation — well aligned."
                          : Math.abs(outcomes.npsDelta) <= 15
                            ? "from the simulation — directionally consistent."
                            : "from the simulation — treat simulated NPS as directional."}
                      </>
                    )}
                  </p>
                </div>
              )}

              {outcomes.observedChurn !== null && (
                <div className="fOutcomeCell">
                  <p className="fOutcomeCellLabel">Churn · simulated at-risk vs observed</p>
                  <p className="fOutcomeCellValue">
                    <span className="fOutcomeSim">
                      {outcomes.simulatedChurn === null
                        ? "—"
                        : `${outcomes.simulatedChurn.toFixed(1)}%`}
                    </span>
                    <span className="fOutcomeArrow" aria-hidden="true">
                      →
                    </span>
                    <span className="fOutcomeObs">
                      {outcomes.observedChurn.toFixed(1)}%
                    </span>
                  </p>
                  <p className="fOutcomeCellNote">
                    {outcomes.churnDelta === null ? (
                      "Simulated churn unavailable."
                    ) : (
                      <>
                        Observed churn is{" "}
                        <strong className={churnDeltaClass}>
                          {formatSigned(outcomes.churnDelta, 1)} pp
                        </strong>{" "}
                        {Math.abs(outcomes.churnDelta) <= 5
                          ? "from the simulated at-risk rate."
                          : Math.abs(outcomes.churnDelta) <= 15
                            ? "from the simulated at-risk rate."
                            : "from the simulated at-risk rate — revisit the churn drivers."}
                      </>
                    )}
                  </p>
                </div>
              )}
            </div>
          )}

          {(outcomes.observedNps !== null || outcomes.observedChurn !== null) && (
            <p className="fOutcomeCaveat">
              Simulated churn is the share of existing users predicted to reduce engagement or
              abandon; observed churn is your reported annual rate. Use the comparison
              directionally.
            </p>
          )}

          {String(recordedNotes).trim().length > 0 && (
            <div className="fOutcomeNotes">
              <p className="fOutcomeCellLabel">Notes / source</p>
              <p className="fOutcomeNotesText">{recordedNotes}</p>
            </div>
          )}
        </div>
      )}

      <form className="fActualsForm" onSubmit={submit}>
        {disabled && disabledHint && <p className="fActualsHint">{disabledHint}</p>}

        <div className="fActualsFields">
          <label className="fField fActualsField">
            <span className="fFieldLabel">Observed annual churn (%)</span>
            <input
              className="fInput"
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
          </label>

          <label className="fField fActualsField">
            <span className="fFieldLabel">Observed NPS</span>
            <input
              className="fInput"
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
          </label>
        </div>

        <label className="fField">
          <span className="fFieldLabel">Notes / data source</span>
          <textarea
            className="fInput fTextarea"
            rows={2}
            maxLength={1000}
            placeholder="e.g. 30-day post-launch cohort (n=1,240), Mixpanel + post-purchase survey"
            value={notes}
            disabled={disabled || busy}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>

        {(localError || error) && (
          <p className="fInlineError" role="alert">
            {localError || error}
          </p>
        )}
        {flash && !localError && !error && (
          <p className="fInlineSuccess" role="status">
            Outcome recorded — the simulation now has a real-world check.
          </p>
        )}

        <div className="fActualsActions">
          <button
            type="submit"
            className="fSmallBtn fSmallBtnPrimary"
            disabled={disabled || busy || actualsEmpty(input)}
          >
            {busy ? "Saving…" : hasRecorded ? "Update actuals" : "Save actuals"}
          </button>
          {hasRecorded && (
            <button
              type="button"
              className="fSmallBtn"
              onClick={clear}
              disabled={disabled || busy}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Clear actuals
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
