"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  GitCompare,
  LoaderCircle,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useFocus } from "./store";
import * as api from "./api";
import {
  compareOutcomes,
  errorMessage,
  formatDate,
  formatSigned,
  stripQuotes,
  truncate,
} from "./format";
import {
  DeltaBadge,
  ShimmerBar,
  SPRING_MODAL,
  StatusPill,
  type Tone,
} from "../motion-ui";
import type { MarketMetrics, RunDetail, RunSummary } from "./types";

function verdictTone(verdict: string | null | undefined): Tone {
  if (verdict === "Proceed") return "positive";
  if (verdict === "Abandon") return "rose";
  return "amber";
}

function RunRow({
  run,
  selected,
  selectionFull,
  onToggle,
  onOpen,
  onDelete,
  opening,
  deleting,
  pendingDelete,
  onAskDelete,
  onCancelDelete,
}: {
  run: RunSummary;
  selected: boolean;
  selectionFull: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onDelete: () => void;
  opening: boolean;
  deleting: boolean;
  pendingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
}) {
  const gm = run.global_metrics || {};
  const nps =
    typeof gm.net_promoter_score === "number" ? gm.net_promoter_score : null;
  const churn =
    typeof gm.churn_risk_rate === "number" ? gm.churn_risk_rate : null;

  return (
    <div className={`fRunRow ${selected ? "fRunSelected" : ""}`}>
      <label
        className="fRunCheck"
        title={
          selectionFull && !selected
            ? "Compare up to 3 simulations"
            : "Select for comparison"
        }
      >
        <input
          type="checkbox"
          checked={selected}
          disabled={selectionFull && !selected}
          onChange={onToggle}
          aria-label={`Select ${run.company_name || "simulation"} for comparison`}
        />
      </label>

      <div className="fRunInfo">
        <div className="fRunTitleRow">
          <h3 className="fRunCompany">
            {run.company_name || "Untitled simulation"}
          </h3>
          {run.verdict && (
            <StatusPill tone={verdictTone(run.verdict)} dot>
              {run.verdict}
            </StatusPill>
          )}
          {run.has_actuals && (
            <StatusPill
              tone="positive"
              icon={<Check size={11} aria-hidden="true" />}
            >
              Actuals recorded
            </StatusPill>
          )}
        </div>
        <p className="fRunScenario" title={run.scenario}>
          {truncate(stripQuotes(run.scenario), 200)}
        </p>
        <div className="fRunMeta">
          <span className="fRunMetaItem fs-tabular">
            <Clock size={12} aria-hidden="true" />
            {formatDate(run.created)}
          </span>
          <span className="fRunMetaItem fs-tabular">
            {run.persona_count} personas
          </span>
          {nps !== null && (
            <DeltaBadge
              label={`NPS ${formatSigned(nps)}`}
              tone={nps > 0 ? "positive" : nps < 0 ? "rose" : "amber"}
            />
          )}
          {churn !== null && (
            <span className="fRunMetaItem fs-tabular">
              Churn risk {(churn * 100).toFixed(0)}%
            </span>
          )}
          {run.parent_label && (
            <span className="fRunMetaItem fRunParentMeta" title={run.parent_label}>
              Pivot of {truncate(run.parent_label, 60)}
            </span>
          )}
        </div>
      </div>

      <div className="fRunActions">
        {pendingDelete ? (
          <>
            <button
              type="button"
              className="fSmallBtn fSmallBtnDanger"
              onClick={onDelete}
              disabled={deleting}
            >
              {deleting ? (
                <LoaderCircle size={14} className="fSpin" aria-hidden="true" />
              ) : (
                <Trash2 size={14} aria-hidden="true" />
              )}
              {deleting ? "Deleting…" : "Confirm delete"}
            </button>
            <button
              type="button"
              className="secondary fs-btn-sm"
              onClick={onCancelDelete}
              disabled={deleting}
            >
              Keep
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="primary fs-btn-sm"
              onClick={onOpen}
              disabled={opening}
            >
              {opening && (
                <LoaderCircle size={14} className="fSpin" aria-hidden="true" />
              )}
              {opening ? "Opening…" : "Open"}
            </button>
            <button
              type="button"
              className="fIconBtn fIconBtnDanger"
              onClick={onAskDelete}
              disabled={opening}
              aria-label={`Delete saved simulation for ${run.company_name || "simulation"}`}
              title="Delete saved simulation"
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function metricValue(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function CompareView({
  ids,
  onBack,
  onOpen,
  loadingRunId,
}: {
  ids: string[];
  onBack: () => void;
  onOpen: (id: string) => void;
  loadingRunId: string | null;
}) {
  const idsKey = ids.join(",");
  const [details, setDetails] = useState<RunDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const list = idsKey ? idsKey.split(",") : [];
    setBusy(true);
    setError(null);
    Promise.all(list.map((id) => api.getRun(id)))
      .then((result) => {
        if (cancelled) return;
        setDetails(result);
        setBusy(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setDetails(null);
        setError(errorMessage(err));
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey, nonce]);

  if (busy && !details) {
    return (
      <div className="fs-stack" role="status" aria-label="Loading simulations for comparison">
        <ShimmerBar height={20} width="40%" />
        <div className="fs-grid fs-grid-2">
          <ShimmerBar height={116} radius={12} />
          <ShimmerBar height={116} radius={12} />
        </div>
        <ShimmerBar height={220} radius={12} />
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="fEmptyState">
        <AlertTriangle size={22} className="fIconAmber" aria-hidden="true" />
        <p className="fEmptyTitle">
          Couldn&apos;t load the selected simulations
        </p>
        <p className="fEmptyText">
          {error || "One of the runs may have been deleted."}
        </p>
        <div className="fEmptyActions">
          <button
            type="button"
            className="primary fs-btn-sm"
            onClick={() => setNonce((n) => n + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
          <button type="button" className="secondary fs-btn-sm" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" />
            Back to saved list
          </button>
        </div>
      </div>
    );
  }

  function metricsOf(detail: RunDetail): MarketMetrics | null {
    const raw = detail.metrics as Partial<MarketMetrics> | null | undefined;
    if (
      raw &&
      typeof raw === "object" &&
      raw.global_metrics &&
      raw.segment_metrics
    ) {
      return raw as MarketMetrics;
    }
    return null;
  }

  const columns = details.map((detail) => ({
    detail,
    metrics: metricsOf(detail),
  }));

  function row(
    label: string,
    render: (column: (typeof columns)[number]) => ReactNode,
    hint?: string,
  ) {
    return (
      <tr key={label}>
        <th scope="row" title={hint}>
          {label}
        </th>
        {columns.map((column) => (
          <td key={column.detail.id}>{render(column)}</td>
        ))}
      </tr>
    );
  }

  function signedTone(value: number): Tone {
    return value > 0 ? "positive" : value < 0 ? "rose" : "amber";
  }

  function deltaTone(delta: number): Tone {
    const abs = Math.abs(delta);
    return abs <= 5 ? "positive" : abs <= 15 ? "amber" : "rose";
  }

  return (
    <div className="fCompare fs-stack">
      <div className="fCompareTop">
        <button type="button" className="secondary fs-btn-sm" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to saved list
        </button>
        <StatusPill tone="cobalt" className="fs-tabular">
          Comparing {details.length} simulations
        </StatusPill>
      </div>

      <div className="fCompareCards">
        {columns.map(({ detail }) => {
          const verdict =
            detail.strategic_plan?.overall_strategy?.strategic_verdict ?? null;
          return (
            <div key={detail.id} className="fCompareCard">
              <div className="fCompareCardHead">
                <div>
                  <h4 className="fCompareCompany">
                    {detail.company_name || "Untitled simulation"}
                  </h4>
                  <p className="fCompareDate fs-tabular">
                    {formatDate(detail.created)} ·{" "}
                    {detail.persona_count || detail.personas.length} personas
                  </p>
                </div>
                {verdict && (
                  <StatusPill tone={verdictTone(verdict)} dot>
                    {verdict}
                  </StatusPill>
                )}
              </div>
              <p className="fCompareScenario">
                {truncate(stripQuotes(detail.scenario), 260)}
              </p>
              {detail.parent_label && (
                <p className="fCompareParent">
                  Pivot of {truncate(detail.parent_label, 90)}
                </p>
              )}
              <button
                type="button"
                className="secondary fs-btn-sm"
                onClick={() => onOpen(detail.id)}
                disabled={loadingRunId === detail.id}
              >
                {loadingRunId === detail.id && (
                  <LoaderCircle size={14} className="fSpin" aria-hidden="true" />
                )}
                {loadingRunId === detail.id
                  ? "Opening…"
                  : "Open full dashboard"}
              </button>
            </div>
          );
        })}
      </div>

      <div className="fs-table-wrap">
        <table className="fs-table">
          <thead>
            <tr>
              <th scope="col">Indicator</th>
              {columns.map(({ detail }) => (
                <th key={detail.id} scope="col">
                  {truncate(detail.company_name || "Untitled", 34)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row("Strategic verdict", ({ detail }) => {
              const verdict =
                detail.strategic_plan?.overall_strategy?.strategic_verdict;
              return verdict ? (
                <StatusPill tone={verdictTone(verdict)} dot>
                  {verdict}
                </StatusPill>
              ) : (
                <span className="fTextDim">Not available</span>
              );
            })}
            {row("Simulated NPS", ({ metrics }) => {
              const value = metrics?.global_metrics?.net_promoter_score;
              return metricValue(value) ? (
                <DeltaBadge label={formatSigned(value)} tone={signedTone(value)} />
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row(
              "Simulated churn risk",
              ({ metrics }) => {
                const value = metrics?.global_metrics?.churn_risk_rate;
                return metricValue(value) ? (
                  <span className="fCompareValue fs-tabular">
                    {(value * 100).toFixed(1)}%
                  </span>
                ) : (
                  <span className="fTextDim">—</span>
                );
              },
              "Share of existing users predicted to reduce engagement or abandon.",
            )}
            {row("Market polarization", ({ metrics }) => {
              const value =
                metrics?.global_metrics?.polarization_index_std_dev;
              const bimodal =
                metrics?.global_metrics?.is_highly_polarized_bimodal;
              return metricValue(value) ? (
                <span className="fs-row fs-wrap">
                  <span className="fCompareValue fs-tabular">
                    {value.toFixed(2)}
                  </span>
                  <StatusPill tone={bimodal ? "rose" : "positive"}>
                    {bimodal ? "Bimodal" : "Consensus"}
                  </StatusPill>
                </span>
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Loyalty paradox", ({ metrics }) => {
              const value = metrics?.global_metrics?.loyalty_paradox_rate;
              return metricValue(value) ? (
                <span className="fCompareValue fs-tabular">
                  {(value * 100).toFixed(1)}%
                </span>
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Revenue-weighted sentiment", ({ metrics }) => {
              const value = metrics?.global_metrics?.revenue_weighted_sentiment;
              return metricValue(value) ? (
                <DeltaBadge
                  label={formatSigned(value, 2)}
                  tone={signedTone(value)}
                />
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Acquisition / win-back", ({ metrics }) => {
              const acq = metrics?.global_metrics?.acquisition_potential;
              const win = metrics?.global_metrics?.win_back_rate;
              return metricValue(acq) && metricValue(win) ? (
                <span className="fCompareValue fs-tabular">
                  {(acq * 100).toFixed(0)}% / {(win * 100).toFixed(0)}%
                </span>
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Baseline churn", ({ detail }) => (
              <span className="fCompareText">
                {detail.baseline?.current_estimated_churn || "—"}
              </span>
            ))}
            {row("Baseline NPS", ({ detail }) => (
              <span className="fCompareText">
                {detail.baseline?.current_estimated_nps || "—"}
              </span>
            ))}
            {row("Observed annual churn", ({ detail }) => {
              const value = detail.actuals?.observed_churn;
              return typeof value === "number" ? (
                <span className="fCompareValue fs-tabular">
                  {value.toFixed(1)}%
                </span>
              ) : (
                <span className="fTextDim">Not recorded</span>
              );
            })}
            {row("Observed NPS", ({ detail }) => {
              const value = detail.actuals?.observed_nps;
              return typeof value === "number" ? (
                <span className="fCompareValue fs-tabular">
                  {formatSigned(value)}
                </span>
              ) : (
                <span className="fTextDim">Not recorded</span>
              );
            })}
            {row("NPS vs observed", ({ detail, metrics }) => {
              const outcome = compareOutcomes(metrics, detail.actuals);
              return outcome.npsDelta !== null ? (
                <DeltaBadge
                  label={`${formatSigned(outcome.npsDelta)} pts`}
                  tone={deltaTone(outcome.npsDelta)}
                />
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Churn vs observed", ({ detail, metrics }) => {
              const outcome = compareOutcomes(metrics, detail.actuals);
              return outcome.churnDelta !== null ? (
                <DeltaBadge
                  label={`${formatSigned(outcome.churnDelta, 1)} pp`}
                  tone={deltaTone(outcome.churnDelta)}
                />
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Actuals notes / source", ({ detail }) => {
              const notes = String(detail.actuals?.notes ?? "").trim();
              return notes ? (
                <span className="fCompareText">{notes}</span>
              ) : (
                <span className="fTextDim">—</span>
              );
            })}
            {row("Parent simulation", ({ detail }) => (
              <span className="fCompareText">
                {detail.parent_label || (detail.parent_id ? "Yes" : "—")}
              </span>
            ))}
            {row("Created", ({ detail }) => (
              <span className="fCompareText fs-tabular">
                {formatDate(detail.created)}
              </span>
            ))}
            {row("Last updated", ({ detail }) => (
              <span className="fCompareText fs-tabular">
                {formatDate(detail.updated)}
              </span>
            ))}
          </tbody>
        </table>
      </div>

      <p className="fCompareFootnote">
        Simulated churn is the share of existing users predicted to reduce
        engagement or abandon; observed churn is your reported annual rate.
        Treat the comparison as directional.
      </p>
    </div>
  );
}

export default function HistoryPanel() {
  const {
    historyOpen,
    setHistoryOpen,
    runs,
    runsLoading,
    runsError,
    refreshRuns,
    loadingRunId,
    historyError,
    openRun,
    deletingId,
    deleteRunById,
    compareIds,
    toggleCompare,
    clearCompare,
  } = useFocus();
  const [comparing, setComparing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  useEffect(() => {
    if (!historyOpen) {
      setComparing(false);
      setPendingDelete(null);
    }
  }, [historyOpen]);

  useEffect(() => {
    if (comparing && compareIds.length < 2) setComparing(false);
  }, [comparing, compareIds.length]);

  useEffect(() => {
    if (!historyOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (comparing) setComparing(false);
      else setHistoryOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [historyOpen, comparing, setHistoryOpen]);

  const error = historyError || runsError;

  async function handleDelete(id: string) {
    setPendingDelete(null);
    await deleteRunById(id);
  }

  return (
    <AnimatePresence>
      {historyOpen && (
        <m.div
          className="fModalBackdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHistoryOpen(false);
          }}
        >
          <m.div
            className="fModal"
            role="dialog"
            aria-modal="true"
            aria-label="Saved simulations"
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={SPRING_MODAL}
          >
            <div className="fModalHead">
              <div>
                <h2 className="fModalTitle">Saved Simulations</h2>
                <p className="fModalSub">
                  {comparing
                    ? "Compare predictions, baselines and real-world outcomes side by side."
                    : "Every completed run is stored in this browser workspace. Select up to three to compare."}
                </p>
              </div>
              <div className="fModalHeadActions">
                {!comparing && (
                  <button
                    type="button"
                    className="fIconBtn"
                    onClick={() => void refreshRuns()}
                    disabled={runsLoading}
                    aria-label="Refresh saved simulations"
                    title="Refresh"
                  >
                    <RefreshCw
                      size={16}
                      className={runsLoading ? "fSpin" : ""}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  className="fIconBtn"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close saved simulations"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="fModalBody">
              {comparing ? (
                <CompareView
                  ids={compareIds}
                  onBack={() => setComparing(false)}
                  onOpen={(id) => void openRun(id)}
                  loadingRunId={loadingRunId}
                />
              ) : (
                <>
                  {error && (
                    <div className="fModalError" role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>{error}</span>
                      <button
                        type="button"
                        className="secondary fs-btn-sm"
                        onClick={() => void refreshRuns()}
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {runsLoading && runs.length === 0 && (
                    <div className="fs-stack" role="status" aria-label="Loading saved simulations">
                      <ShimmerBar height={76} radius={12} />
                      <ShimmerBar height={76} radius={12} />
                      <ShimmerBar height={76} radius={12} />
                    </div>
                  )}

                  {!runsLoading && runs.length === 0 && !runsError && (
                    <div className="fEmptyState">
                      <p className="fEmptyTitle">No saved simulations yet</p>
                      <p className="fEmptyText">
                        Finish a simulation and it will be saved here
                        automatically, ready to reopen or compare against other
                        runs.
                      </p>
                      <button
                        type="button"
                        className="primary fs-btn-sm"
                        onClick={() => setHistoryOpen(false)}
                      >
                        Start a simulation
                      </button>
                    </div>
                  )}

                  {runs.length > 0 && (
                    <div className="fHistoryList">
                      {runs.map((run) => (
                        <RunRow
                          key={run.id}
                          run={run}
                          selected={compareIds.includes(run.id)}
                          selectionFull={compareIds.length >= 3}
                          onToggle={() => toggleCompare(run.id)}
                          onOpen={() => void openRun(run.id)}
                          onDelete={() => void handleDelete(run.id)}
                          opening={loadingRunId === run.id}
                          deleting={deletingId === run.id}
                          pendingDelete={pendingDelete === run.id}
                          onAskDelete={() => setPendingDelete(run.id)}
                          onCancelDelete={() => setPendingDelete(null)}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {!comparing && runs.length > 0 && (
              <div className="fModalFoot">
                <div className="fCompareBar">
                  <span className="fCompareBarText fs-tabular">
                    {compareIds.length === 0
                      ? "Select 2–3 simulations to compare."
                      : `${compareIds.length} of 3 selected`}
                  </span>
                  {compareIds.length > 0 && (
                    <button
                      type="button"
                      className="fLinkBtn"
                      onClick={clearCompare}
                    >
                      Clear selection
                    </button>
                  )}
                  <Link
                    href="/?tab=saved"
                    className="fLinkBtn"
                    onClick={() => setHistoryOpen(false)}
                  >
                    Open Saved Projects →
                  </Link>
                </div>
                <button
                  type="button"
                  className="primary fs-btn-sm"
                  disabled={compareIds.length < 2}
                  onClick={() => setComparing(true)}
                >
                  <GitCompare size={15} aria-hidden="true" />
                  Compare selected
                  {compareIds.length > 0 ? ` (${compareIds.length})` : ""}
                </button>
              </div>
            )}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
