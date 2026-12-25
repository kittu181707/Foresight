"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Download,
  GitBranch,
  History,
  Info,
} from "lucide-react";
import { date, request } from "./model";
import type { Run } from "./market";
import {
  DeltaBadge,
  ShimmerBar,
  SlidingPills,
  SpringModal,
  StatusPill,
  type Tone,
} from "./motion-ui";

type MarketSummary = {
  id: string;
  state: string;
  created: string;
  behavior?: string | null;
  competitor?: string | null;
};

type IndicatorRow = Record<string, number | string | null>;

type LoadedRun = {
  run?: Run;
  indicators?: IndicatorRow[] | null;
  error?: string;
};

type ModalProps = {
  projectId: string;
  open: boolean;
  onClose: () => void;
  currentRunId?: string;
  onSelectRun?: (runId: string) => void;
};

function shortHash(id: string) {
  return "#" + id.slice(0, 8);
}

function stateTone(state: string): Tone {
  if (state === "complete") return "positive";
  if (state === "running" || state === "queued") return "cobalt";
  if (state === "partial" || state === "paused" || state === "ready")
    return "amber";
  if (state === "failed" || state === "cancelled") return "rose";
  return "neutral";
}

function recommendationLabel(run?: Run, summary?: MarketSummary): string {
  const rec = run?.data.advice?.recommendation?.trim();
  if (rec) return rec;
  if (run?.analysis.verdict) {
    const v = run.analysis.verdict;
    if (v.length <= 22) return v;
    if (/no clear|inconclusive|tie/i.test(v)) return "Inconclusive";
    if (/exceed|infeasible/i.test(v)) return "Constrained";
    if (/ahead|lead|win|clear/i.test(v)) return "Leader found";
  }
  return summary?.state ?? run?.state ?? "Unknown";
}

function recommendationTone(label: string): Tone {
  const low = label.toLowerCase();
  if (low.includes("proceed") || low.includes("complete") || low.includes("leader"))
    return "positive";
  if (low.includes("pivot") || low.includes("conditional") || low.includes("constrain"))
    return "amber";
  if (low.includes("stop") || low.includes("reject") || low.includes("fail"))
    return "rose";
  if (low.includes("run") || low.includes("queue")) return "cobalt";
  return "neutral";
}

function runTitle(summary: MarketSummary, loaded?: LoadedRun): string {
  const run = loaded?.run;
  const offer = run?.data.snapshot.offer?.trim();
  if (summary.competitor?.trim()) {
    return `${summary.behavior ?? "study"} vs ${summary.competitor.trim()}`;
  }
  if (run?.data.previous?.offer) return run.data.previous.offer + " (pivot)";
  if (offer) return offer;
  return `${summary.behavior ? summary.behavior[0].toUpperCase() + summary.behavior.slice(1) : "Market"} simulation`;
}

function pickArm(loaded?: LoadedRun): {
  arm: number;
  row: IndicatorRow | null;
  offerName: string;
} {
  const run = loaded?.run;
  const rows = loaded?.indicators;
  if (!run || !rows || !rows.length) {
    return { arm: 0, row: null, offerName: "—" };
  }
  const winner = run.analysis?.winner;
  const chosenArm =
    winner != null && rows[winner]
      ? winner
      : rows.length > 1
        ? rows.reduce((best, r, idx) => {
            if (idx === 0) return best;
            const bv = Number(rows[best]?.weighted ?? -Infinity);
            const rv = Number(r?.weighted ?? -Infinity);
            return rv > bv ? idx : best;
          }, 1)
        : 0;
  const row = rows[chosenArm] ?? rows[0];
  const offerName = String(
    row?.offer ?? run.data.snapshot.rows[chosenArm]?.name ?? "Offer " + (chosenArm + 1),
  );
  return { arm: chosenArm, row, offerName };
}

function numVal(row: IndicatorRow | null, key: string): number | null {
  const v = row?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function fmtNum(v: number | null, suffix = "", places = 1, sign = false) {
  if (v === null) return "—";
  const prefix = sign && v > 0 ? "+" : "";
  return (
    prefix +
    v.toLocaleString(undefined, { maximumFractionDigits: places }) +
    suffix
  );
}

function fmtMoney(v: number | null, currency: string | null) {
  if (v === null) return "—";
  return [currency, v.toLocaleString(undefined, { maximumFractionDigits: 2 })]
    .filter(Boolean)
    .join(" ");
}

function escapeCsv(x: string | number | null): string {
  if (typeof x === "number") return String(x);
  const v = x ?? "";
  return (
    '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"'
  );
}

export default function SimulationsModal({
  projectId,
  open,
  onClose,
  currentRunId,
  onSelectRun,
}: ModalProps) {
  const [mode, setMode] = useState<"compare" | "all">("compare");
  const [list, setList] = useState<MarketSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [cache, setCache] = useState<Record<string, LoadedRun>>({});

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingList(true);
    setListError("");
    request<MarketSummary[]>(`/${projectId}/market`)
      .then((rows) => {
        if (!active) return;
        const sorted = [...rows].sort((a, b) =>
          b.created.localeCompare(a.created),
        );
        setList(sorted);
        setSelected((prev) => {
          const validPrev = prev.filter((id) =>
            sorted.some((r) => r.id === id),
          );
          if (validPrev.length) return validPrev.slice(0, 2);
          if (sorted.length >= 2) return [sorted[0].id, sorted[1].id];
          if (sorted.length === 1) return [sorted[0].id];
          return [];
        });
      })
      .catch((e) => {
        if (active)
          setListError(
            e instanceof Error ? e.message : "Could not load saved runs.",
          );
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [open, projectId]);

  useEffect(() => {
    if (!open) return;
    const toFetch = selected.filter((id) => !cache[id]);
    if (!toFetch.length) return;
    let active = true;
    for (const id of toFetch) {
      Promise.all([
        request<Run>(`/${projectId}/market/${encodeURIComponent(id)}`),
        request<IndicatorRow[]>(
          `/${projectId}/market/${encodeURIComponent(id)}/indicators`,
        ).catch(() => null),
      ])
        .then(([run, indicators]) => {
          if (!active) return;
          setCache((old) => ({ ...old, [id]: { run, indicators } }));
        })
        .catch((e) => {
          if (!active) return;
          setCache((old) => ({
            ...old,
            [id]: {
              error: e instanceof Error ? e.message : "Failed to load run.",
            },
          }));
        });
    }
    return () => {
      active = false;
    };
  }, [open, projectId, selected, cache]);

  function toggleRun(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  function openRun(id: string) {
    if (onSelectRun) {
      onSelectRun(id);
    } else {
      window.dispatchEvent(
        new CustomEvent("foresight-select-run", { detail: id }),
      );
    }
    onClose();
    document.getElementById("market")?.scrollIntoView({ behavior: "smooth" });
  }

  const runASummary = list.find((r) => r.id === selected[0]);
  const runBSummary = list.find((r) => r.id === selected[1]);
  const runALoaded = selected[0] ? cache[selected[0]] : undefined;
  const runBLoaded = selected[1] ? cache[selected[1]] : undefined;
  const armA = pickArm(runALoaded);
  const armB = pickArm(runBLoaded);

  const metrics = useMemo(() => {
    const a = armA.row;
    const b = armB.row;
    const currA = typeof a?.wtpCurrency === "string" ? a.wtpCurrency : null;
    const currB = typeof b?.wtpCurrency === "string" ? b.wtpCurrency : null;
    const sameCurr = Boolean(currA && currB && currA === currB);
    const recA = recommendationLabel(runALoaded?.run, runASummary);
    const recB = recommendationLabel(runBLoaded?.run, runBSummary);

    const defs: {
      key: string;
      label: string;
      aVal: number | null;
      bVal: number | null;
      unit: string;
      decimals: number;
      invert?: boolean;
      money?: boolean;
      sign?: boolean;
    }[] = [
      {
        key: "weighted",
        label: "Weighted positive share",
        aVal: numVal(a, "weighted"),
        bVal: numVal(b, "weighted"),
        unit: "%",
        decimals: 1,
      },
      {
        key: "recommendation",
        label: "Net promoter score",
        aVal: numVal(a, "recommendation"),
        bVal: numVal(b, "recommendation"),
        unit: "",
        decimals: 1,
        sign: true,
      },
      {
        key: "churnRisk",
        label: "Churn risk",
        aVal: numVal(a, "churnRisk"),
        bVal: numVal(b, "churnRisk"),
        unit: "%",
        decimals: 1,
        invert: true,
      },
      {
        key: "flight",
        label: "Flight risk",
        aVal: numVal(a, "flight"),
        bVal: numVal(b, "flight"),
        unit: "%",
        decimals: 1,
        invert: true,
      },
      {
        key: "polarization",
        label: "Polarization (SD)",
        aVal: numVal(a, "polarization"),
        bVal: numVal(b, "polarization"),
        unit: "",
        decimals: 2,
        invert: true,
      },
      {
        key: "meanWtp",
        label: "Mean WTP",
        aVal: numVal(a, "meanWtp"),
        bVal: numVal(b, "meanWtp"),
        unit: sameCurr && currA ? " " + currA : "",
        decimals: 2,
        money: true,
      },
    ];

    return {
      defs,
      currA,
      currB,
      sameCurr,
      recA,
      recB,
    };
  }, [armA.row, armB.row, runALoaded?.run, runBLoaded?.run, runASummary, runBSummary]);

  const changeInsight = useMemo(() => {
    if (!runALoaded?.run || !runBLoaded?.run) return "";
    const parts: string[] = [];
    const wA = numVal(armA.row, "weighted");
    const wB = numVal(armB.row, "weighted");
    if (wA !== null && wB !== null) {
      const diff = wB - wA;
      parts.push(
        Math.abs(diff) < 0.05
          ? `Weighted positive share held steady at ${wB.toFixed(1)}%.`
          : `Weighted positive share ${diff > 0 ? "rose" : "fell"} by ${Math.abs(diff).toFixed(1)} pts (${wA.toFixed(1)}% → ${wB.toFixed(1)}%).`,
      );
    }
    const cA = numVal(armA.row, "churnRisk");
    const cB = numVal(armB.row, "churnRisk");
    if (cA !== null && cB !== null) {
      const diff = cB - cA;
      if (Math.abs(diff) >= 0.1) {
        parts.push(
          `Churn risk moved ${diff > 0 ? "+" : ""}${diff.toFixed(1)} pts.`,
        );
      }
    }
    if (runBLoaded.run.data.previous?.id === runALoaded.run.id) {
      parts.push("Run B is a direct pivot built from Run A's audience.");
    } else if (runALoaded.run.data.previous?.id === runBLoaded.run.id) {
      parts.push("Run A is a direct pivot built from Run B's audience.");
    } else if (runBLoaded.run.data.recovery?.parent === runALoaded.run.id) {
      parts.push("Run B recovers missing responses from Run A.");
    }
    if (runALoaded.run.data.design.behavior !== runBLoaded.run.data.design.behavior) {
      parts.push(
        `Behavior changed from ${runALoaded.run.data.design.behavior ?? "purchase"} to ${runBLoaded.run.data.design.behavior ?? "purchase"}.`,
      );
    }
    if (!parts.length) {
      parts.push(
        `Comparing ${armA.offerName} in ${shortHash(runALoaded.run.id)} against ${armB.offerName} in ${shortHash(runBLoaded.run.id)}.`,
      );
    }
    return parts.join(" ");
  }, [runALoaded, runBLoaded, armA, armB]);

  const lineage = useMemo(() => {
    const chain: string[] = [];
    const push = (id?: string | null) => {
      if (id && !chain.includes(id)) chain.push(id);
    };
    push(runALoaded?.run?.data.previous?.id);
    push(runALoaded?.run?.data.recovery?.parent);
    push(selected[0]);
    push(runBLoaded?.run?.data.previous?.id);
    push(runBLoaded?.run?.data.recovery?.parent);
    push(selected[1]);
    return chain;
  }, [selected, runALoaded, runBLoaded]);

  function exportCsv() {
    if (!runASummary) return;
    const head = ["Metric", `Run A (${shortHash(runASummary.id)})`];
    if (runBSummary) head.push(`Run B (${shortHash(runBSummary.id)})`, "Delta");
    const rows: (string | number | null)[][] = metrics.defs.map((m) => {
      const aText = m.money
        ? fmtMoney(m.aVal, metrics.currA)
        : fmtNum(m.aVal, m.unit, m.decimals, m.sign);
      if (!runBSummary) return [m.label, aText];
      const bText = m.money
        ? fmtMoney(m.bVal, metrics.currB)
        : fmtNum(m.bVal, m.unit, m.decimals, m.sign);
      const delta =
        m.aVal !== null && m.bVal !== null && (!m.money || metrics.sameCurr)
          ? (m.bVal - m.aVal).toFixed(m.decimals)
          : "—";
      return [m.label, aText, bText, delta];
    });
    rows.push([
      "Recommendation",
      metrics.recA,
      ...(runBSummary ? [metrics.recB, ""] : []),
    ]);
    const csv = [head, ...rows]
      .map((r) => r.map(escapeCsv).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `foresight-compare-${runASummary.id.slice(0, 8)}${runBSummary ? "-vs-" + runBSummary.id.slice(0, 8) : ""}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      size="xl"
      icon={<History size={18} aria-hidden />}
      title="Saved simulations"
      subtitle={`${list.length} run${list.length === 1 ? "" : "s"} in this project · select up to two to compare`}
      headerRight={
        <SlidingPills
          layoutId="sim-modal-tabs"
          size="sm"
          ariaLabel="Simulation modal view"
          value={mode}
          onChange={(v) => setMode(v as "compare" | "all")}
          items={[
            { id: "compare", label: "Compare" },
            { id: "all", label: "All runs", count: list.length },
          ]}
        />
      }
      footer={
        <>
          <div className="fs-lineage-row">
            {lineage.length > 0 ? (
              <>
                <span className="meta">Lineage</span>
                {lineage.map((id, idx) => (
                  <span key={id} className="fs-row">
                    {idx > 0 && <span className="meta">→</span>}
                    <span
                      className="fs-lineage-chip"
                      data-active={selected.includes(id) || undefined}
                    >
                      {shortHash(id)}
                    </span>
                  </span>
                ))}
              </>
            ) : (
              <span className="meta">
                Runs are saved automatically inside this browser workspace.
              </span>
            )}
          </div>
          <div className="fs-row fs-wrap">
            {selected[0] && (
              <button
                type="button"
                className="secondary fs-btn-sm"
                onClick={() => openRun(selected[0])}
              >
                Open Run A
              </button>
            )}
            {selected[1] && (
              <button
                type="button"
                className="primary fs-btn-sm"
                onClick={() => openRun(selected[1])}
              >
                Open Run B <ArrowRight aria-hidden />
              </button>
            )}
          </div>
        </>
      }
    >
      {listError ? (
        <div className="fs-callout" data-tone="rose" role="alert">
          <AlertCircle size={16} aria-hidden />
          <span>{listError}</span>
        </div>
      ) : loadingList ? (
        <div className="fs-stack">
          <ShimmerBar height={20} width="45%" label="Loading saved runs" />
          <div className="fs-grid fs-grid-2">
            <ShimmerBar height={120} radius={12} />
            <ShimmerBar height={120} radius={12} />
          </div>
          <ShimmerBar height={210} radius={12} />
        </div>
      ) : !list.length ? (
        <div className="empty">
          <History size={18} aria-hidden />
          <span>No simulations saved yet. Run a virtual market study to compare results here.</span>
        </div>
      ) : mode === "all" ? (
        <div className="fs-table-wrap">
          <table className="fs-table">
            <thead>
              <tr>
                <th>Run</th>
                <th>Study</th>
                <th>Status</th>
                <th>Created</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((row) => {
                const loaded = cache[row.id];
                const isSel = selected.includes(row.id);
                return (
                  <tr key={row.id}>
                    <td>
                      <span className="fs-lineage-chip">
                        {shortHash(row.id)}
                      </span>
                    </td>
                    <td>
                      <strong>{runTitle(row, loaded)}</strong>
                      {loaded?.run && (
                        <div className="meta">
                          {loaded.run.analysis.profiles} profiles ·{" "}
                          {loaded.run.data.snapshot.rows.length} offers
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusPill tone={stateTone(row.state)} dot>
                        {row.state}
                      </StatusPill>
                    </td>
                    <td>{date(row.created)}</td>
                    <td className="num">
                      <div className="fs-row" style={{ justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="secondary fs-btn-sm"
                          onClick={() => {
                            toggleRun(row.id);
                            setMode("compare");
                          }}
                        >
                          {isSel ? "Selected" : "Compare"}
                        </button>
                        <button
                          type="button"
                          className="primary fs-btn-sm"
                          onClick={() => openRun(row.id)}
                        >
                          Open
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="fs-modal-split">
          <div className="fs-stack">
            <div className="fs-between">
              <span className="fs-sidebar-label" style={{ padding: 0 }}>
                Runs
              </span>
              <span className="meta">{selected.length} selected</span>
            </div>
            <div className="fs-stack" style={{ gap: 10 }}>
              {list.map((row) => {
                const checked = selected.includes(row.id);
                const loaded = cache[row.id];
                const rec = recommendationLabel(loaded?.run, row);
                const slot = selected.indexOf(row.id);
                const parentId =
                  loaded?.run?.data.previous?.id ??
                  loaded?.run?.data.recovery?.parent;
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="fs-run-item"
                    data-selected={checked || undefined}
                    aria-pressed={checked}
                    onClick={() => toggleRun(row.id)}
                  >
                    <div className="fs-between">
                      <div className="fs-row" style={{ minWidth: 0 }}>
                        <StatusPill
                          tone={checked ? "cobalt" : "neutral"}
                          icon={checked ? <Check aria-hidden /> : undefined}
                        >
                          {slot === 0 ? "A" : slot === 1 ? "B" : "Pick"}
                        </StatusPill>
                        <strong className="fs-truncate">
                          {runTitle(row, loaded)}
                        </strong>
                      </div>
                      {row.id === currentRunId && (
                        <StatusPill tone="sky">Current</StatusPill>
                      )}
                    </div>
                    <div className="meta fs-tabular">
                      {date(row.created)}
                      {loaded?.run
                        ? ` · ${loaded.run.analysis.profiles} profiles`
                        : ""}
                    </div>
                    <div className="fs-row fs-wrap">
                      <StatusPill tone={recommendationTone(rec)} dot>
                        {rec}
                      </StatusPill>
                      <span className="fs-lineage-chip">
                        {shortHash(row.id)}
                      </span>
                      {parentId && (
                        <span className="fs-lineage-chip">
                          <GitBranch
                            size={11}
                            aria-hidden
                          />{" "}
                          {shortHash(parentId)} → {shortHash(row.id)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="fs-stack">
            <div className="fs-between fs-wrap">
              <div>
                <h3>
                  {selected.length === 2
                    ? "Compare 2 selected runs"
                    : selected.length === 1
                      ? "Selected run summary"
                      : "Select a run to inspect"}
                </h3>
                <p className="hint">
                  Metrics reflect each run&apos;s winning or primary variant from{" "}
                  <code>/indicators</code>.
                </p>
              </div>
              {selected.length > 0 && (
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={exportCsv}
                >
                  <Download aria-hidden />
                  Export comparison
                </button>
              )}
            </div>

            {selected.length === 0 ? (
              <div className="empty">Pick one or two runs on the left.</div>
            ) : (
              <>
                <div className="fs-run-compare-grid">
                  {selected.map((id, idx) => {
                    const summary = list.find((r) => r.id === id)!;
                    const loaded = cache[id];
                    const run = loaded?.run;
                    const arm = idx === 0 ? armA : armB;
                    const rec = recommendationLabel(run, summary);
                    return (
                      <div
                        key={id}
                        className="fs-run-compare-card"
                        data-active={id === currentRunId || undefined}
                      >
                        <div className="fs-between">
                          <div className="fs-row">
                            <StatusPill tone={idx === 0 ? "cobalt" : "violet"}>
                              {idx === 0 ? "Run A" : "Run B"}
                            </StatusPill>
                            {run?.data.previous && (
                              <StatusPill tone="amber">Pivot</StatusPill>
                            )}
                            {run?.data.recovery && (
                              <StatusPill tone="sky">Recovery</StatusPill>
                            )}
                          </div>
                          <span className="meta fs-tabular">
                            {date(summary.created)}
                          </span>
                        </div>
                        <strong>{runTitle(summary, loaded)}</strong>
                        {loaded?.error ? (
                          <span className="caution">{loaded.error}</span>
                        ) : !run ? (
                          <ShimmerBar height={18} width="75%" />
                        ) : (
                          <>
                            <span className="meta fs-tabular">
                              {run.analysis.profiles} profiles ·{" "}
                              {run.data.snapshot.rows.length} offers ·{" "}
                              {run.data.design.repeats} trial(s) ·{" "}
                              {run.data.design.groups.length} segments
                            </span>
                            <div className="fs-row fs-wrap">
                              <StatusPill tone={recommendationTone(rec)} dot>
                                {rec}
                              </StatusPill>
                              <span className="fs-lineage-chip">
                                {shortHash(id)}
                              </span>
                              <span className="meta">Arm: {arm.offerName}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selected.length === 1 && list.length === 1 && (
                  <div className="fs-callout" data-tone="sky">
                    <Info size={16} aria-hidden />
                    <span>
                      Run a second experiment or pivot this simulation to compare
                      changes side by side.
                    </span>
                  </div>
                )}

                <div className="fs-table-wrap">
                  <table className="fs-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th className="num">Run A</th>
                        {selected.length === 2 && (
                          <>
                            <th className="num">Run B</th>
                            <th className="num">Change</th>
                            <th>Read</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.defs.map((m) => {
                        const aText = m.money
                          ? fmtMoney(m.aVal, metrics.currA)
                          : fmtNum(m.aVal, m.unit, m.decimals);
                        const bText = m.money
                          ? fmtMoney(m.bVal, metrics.currB)
                          : fmtNum(m.bVal, m.unit, m.decimals);
                        const comparable =
                          selected.length === 2 &&
                          m.aVal !== null &&
                          m.bVal !== null &&
                          (!m.money || metrics.sameCurr);
                        const delta = comparable ? m.bVal! - m.aVal! : null;
                        const goodDir =
                          delta === null
                            ? 0
                            : m.invert
                              ? -delta
                              : delta;
                        return (
                          <tr key={m.key}>
                            <td>
                              <strong>{m.label}</strong>
                            </td>
                            <td className="num fs-tabular">
                              {!runALoaded ? <ShimmerBar height={14} width={48} /> : aText}
                            </td>
                            {selected.length === 2 && (
                              <>
                                <td className="num fs-tabular">
                                  {!runBLoaded ? (
                                    <ShimmerBar height={14} width={48} />
                                  ) : (
                                    <strong>{bText}</strong>
                                  )}
                                </td>
                                <td className="num fs-tabular">
                                  {delta !== null ? (
                                    <DeltaBadge
                                      value={delta}
                                      unit={
                                        m.unit === "%"
                                          ? " pts"
                                          : m.money && metrics.currA
                                            ? " " + metrics.currA
                                            : ""
                                      }
                                      invert={m.invert}
                                      decimals={m.decimals}
                                    />
                                  ) : (
                                    <span className="meta">—</span>
                                  )}
                                </td>
                                <td>
                                  {delta === null ? (
                                    <span className="meta">—</span>
                                  ) : Math.abs(delta) < 0.01 ? (
                                    <StatusPill tone="neutral">Flat</StatusPill>
                                  ) : goodDir > 0 ? (
                                    <StatusPill tone="positive">
                                      Better
                                    </StatusPill>
                                  ) : (
                                    <StatusPill tone="rose">
                                      Worse
                                    </StatusPill>
                                  )}
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })}
                      <tr>
                        <td>
                          <strong>Recommendation</strong>
                        </td>
                        <td className="num">
                          <StatusPill tone={recommendationTone(metrics.recA)}>
                            {metrics.recA}
                          </StatusPill>
                        </td>
                        {selected.length === 2 && (
                          <>
                            <td className="num">
                              <StatusPill tone={recommendationTone(metrics.recB)}>
                                {metrics.recB}
                              </StatusPill>
                            </td>
                            <td className="num meta">—</td>
                            <td>
                              {metrics.recA === metrics.recB ? (
                                <StatusPill tone="neutral">Unchanged</StatusPill>
                              ) : (
                                <StatusPill tone="cobalt">Changed</StatusPill>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {selected.length === 2 && changeInsight && (
                  <div className="fs-callout" data-tone="cobalt">
                    <GitBranch size={16} aria-hidden />
                    <span>
                      <strong>What changed between runs.</strong> {changeInsight}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </SpringModal>
  );
}
