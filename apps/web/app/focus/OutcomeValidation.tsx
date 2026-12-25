"use client";

import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import ActualsForm from "./ActualsForm";
import { compareOutcomes, formatDate, formatSigned } from "./format";
import { useFocus } from "./store";
import { DeltaBadge, LiftCard, StatusPill, type Tone } from "../motion-ui";

function rowTone(churnDelta: number | null, npsDelta: number | null): {
  tone: Tone;
  label: string;
} {
  const vals = [churnDelta, npsDelta].filter((v): v is number => v !== null);
  if (!vals.length) return { tone: "neutral", label: "Recorded" };
  if (vals.every((v) => Math.abs(v) <= 5))
    return { tone: "positive", label: "Within tolerance" };
  if (vals.some((v) => Math.abs(v) > 15))
    return { tone: "rose", label: "Outside tolerance" };
  return { tone: "amber", label: "Review delta" };
}

export default function OutcomeValidation() {
  const {
    data,
    runId,
    runs,
    openRun,
    actuals,
    saveActuals,
    actualsBusy,
    actualsError,
  } = useFocus();

  const recordedRuns = runs.filter((r) => r.has_actuals && r.actuals);

  return (
    <div className="fs-stack" style={{ gap: 18 }}>
      <div className="fs-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="fs-kicker">VALIDATE · CLOSE THE LOOP</span>
          <h2 className="fs-row" style={{ gap: 9, margin: "4px 0 0" }}>
            <span
              className="fs-pill"
              data-tone="cobalt"
              style={{ padding: 7, borderRadius: 10 }}
              aria-hidden="true"
            >
              <CheckCircle2 size={18} />
            </span>
            <span>Outcome validation</span>
          </h2>
          <p className="fs-page-sub">
            Record what actually happened after launch and check how the
            simulation&apos;s indicators compare with the real world.
          </p>
        </div>
        <div className="fs-row fs-wrap" style={{ gap: 8 }}>
          {runId ? (
            <StatusPill tone="cobalt" dot>
              Run #{runId.slice(0, 8)}
            </StatusPill>
          ) : (
            <StatusPill tone="amber">Unsaved draft</StatusPill>
          )}
        </div>
      </div>

      <ActualsForm
        actuals={actuals}
        metrics={data.metrics}
        onSubmit={saveActuals}
        busy={actualsBusy}
        error={actualsError}
        disabled={!runId}
        disabledHint={
          !runId
            ? "Save this simulation to your workspace first, then record real-world outcomes here."
            : undefined
        }
      />

      {/* Full-width bottom table: Recorded actuals across saved runs */}
      <LiftCard padding="md">
        <div className="fs-card-head fs-wrap">
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Recorded actuals</h3>
            <p className="hint" style={{ margin: "3px 0 0" }}>
              All real-world outcomes saved across runs in this workspace
            </p>
          </div>
          <StatusPill tone="neutral">
            {recordedRuns.length} record{recordedRuns.length === 1 ? "" : "s"}
          </StatusPill>
        </div>

        {!recordedRuns.length ? (
          <div
            className="fs-card-flat"
            style={{ textAlign: "center", padding: "22px 16px" }}
          >
            <p className="hint" style={{ margin: 0 }}>
              No recorded actuals yet. Save observed churn, NPS, or notes above
              to build a calibration log.
            </p>
          </div>
        ) : (
          <div className="fs-table-wrap" tabIndex={0}>
            <table className="fs-table">
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>Run / Scenario</th>
                  <th className="num">Observed churn</th>
                  <th className="num">Observed NPS</th>
                  <th className="num">Churn delta</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {recordedRuns.map((r) => {
                  const cmp = compareOutcomes(
                    { global_metrics: r.global_metrics } as Parameters<
                      typeof compareOutcomes
                    >[0],
                    r.actuals,
                  );
                  const badge = rowTone(cmp.churnDelta, cmp.npsDelta);
                  const isCurrent = r.id === runId;
                  return (
                    <tr
                      key={r.id}
                      style={
                        isCurrent
                          ? { background: "var(--accent-wash)" }
                          : undefined
                      }
                    >
                      <td>
                        <strong style={{ color: "var(--ink)" }}>
                          {formatDate(r.actuals?.recorded_at || r.updated)}
                        </strong>
                        <span
                          className="hint fs-tabular"
                          style={{ display: "block", margin: "2px 0 0", fontSize: 11.5 }}
                        >
                          #{r.id.slice(0, 8)} · {r.persona_count} profiles
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => void openRun(r.id)}
                          style={{
                            textAlign: "left",
                            padding: 0,
                            fontWeight: 620,
                            color: "var(--ink)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <span>{r.company_name}</span>
                          <ArrowUpRight size={13} color="var(--accent)" />
                        </button>
                        <span
                          className="hint"
                          style={{
                            display: "block",
                            margin: "2px 0 0",
                            fontSize: 12,
                            maxWidth: 340,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {cmp.simulatedChurn !== null
                            ? `Sim ${cmp.simulatedChurn.toFixed(1)}% churn`
                            : r.scenario}
                          {cmp.simulatedNps !== null
                            ? ` · ${formatSigned(cmp.simulatedNps)} NPS`
                            : ""}
                        </span>
                      </td>
                      <td className="num">
                        {cmp.observedChurn !== null ? (
                          <strong>{cmp.observedChurn.toFixed(1)}%</strong>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="num">
                        {cmp.observedNps !== null ? (
                          <strong>{formatSigned(cmp.observedNps)}</strong>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="num">
                        {cmp.churnDelta !== null ? (
                          <DeltaBadge
                            value={cmp.churnDelta}
                            unit=" pts"
                            decimals={1}
                            tone={
                              Math.abs(cmp.churnDelta) <= 5
                                ? "positive"
                                : Math.abs(cmp.churnDelta) <= 15
                                  ? "amber"
                                  : "rose"
                            }
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <StatusPill tone={badge.tone}>{badge.label}</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="fs-card-foot fs-wrap" style={{ marginTop: 14 }}>
          <span className="hint" style={{ margin: 0, fontSize: 12 }}>
            Recorded actuals are stored separately on each saved run record,
            never mutating simulated results.
          </span>
        </div>
      </LiftCard>
    </div>
  );
}
