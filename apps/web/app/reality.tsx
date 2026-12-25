import Executive from "./executive";
import { printReport, request, date } from "./model";
import { useEffect, useState, useRef } from "react";
import {
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Link2,
  Lock,
  Printer,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  type Check,
  briefText,
  observedLimits,
  observationNotes,
  download,
  pct,
  range,
  limitations,
} from "./brief";
import {
  DeltaBadge,
  LiftCard,
  NumberTicker,
  ShimmerBar,
  SlidingPills,
  StatusPill,
  ToleranceGauge,
  type Tone,
} from "./motion-ui";

type History = { id: string; created: string; state: string; verdict: string };
type EvidenceTab = "survey" | "import" | "rules";

const checkStateTone = (state: string): Tone =>
  state === "open"
    ? "cobalt"
    : state === "closed"
      ? "neutral"
      : state === "frozen"
        ? "violet"
        : "neutral";

function verdictTone(c: Check): "positive" | "amber" | "rose" | "neutral" {
  const v = c.verdict.toLowerCase();
  if (
    v.includes("support") ||
    v.includes("match") ||
    v.includes("consistent") ||
    v.includes("confirmed")
  )
    return "positive";
  if (
    v.includes("diverg") ||
    v.includes("contradict") ||
    v.includes("reverse") ||
    v.includes("disagree")
  )
    return "rose";
  if (
    v.includes("inconclusive") ||
    v.includes("insufficient") ||
    v.includes("await") ||
    v.includes("pending") ||
    v.includes("no ") ||
    c.answered === 0
  )
    return "neutral";
  return "amber";
}

function verdictPillLabel(c: Check): string {
  const t = verdictTone(c);
  if (c.answered === 0 && c.imports.length === 0) return "Awaiting evidence";
  if (t === "positive") return "Aligned";
  if (t === "rose") return "Diverged";
  if (t === "amber") return "Review delta";
  return "Inconclusive";
}

export default function Reality({
  path,
  arms,
}: {
  path: string;
  arms: number;
}) {
  const [items, list] = useState<History[]>([]);
  const [c, set] = useState<Check>();
  const [busy, wait] = useState(true);
  const [error, fail] = useState("");
  const [notice, tell] = useState("");
  const [panelTab, setPanelTab] = useState<EvidenceTab>("survey");

  // Freeze protocol form state
  const [eligibility, eligible] = useState("");
  const [effect, minimum] = useState("");
  const [target, limit] = useState("");
  const [days, duration] = useState("");
  const [cutoff, until] = useState("");
  const [comparable, match] = useState(false);

  // Import outcomes form state
  const [source, origin] = useState("");
  const [start, from] = useState("");
  const [end, to] = useState("");
  const [connector, connect] = useState("csv");
  const [outcome, metric] = useState("");
  const [confirmed, confirmPopulation] = useState(false);
  const [file, attach] = useState<File>();
  const input = useRef<HTMLInputElement>(null);

  const studyEvent = c?.frozen.design.behavior ?? "purchase";
  const sameEvent =
    outcome === (studyEvent === "purchase" ? "purchases" : studyEvent);

  useEffect(() => {
    let active = true;
    request<History[]>(path)
      .then(async (h) => {
        if (!active) return;
        list(h);
        if (h.length) {
          const check = await request<Check>(path + "/" + h[0].id);
          if (active) set(check);
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [path]);

  async function perform(url: string, body?: object) {
    wait(true);
    fail("");
    tell("");
    try {
      const value = await request<Check>(url, body ? "POST" : "GET", body);
      set(value);
      confirmPopulation(false);
      list((old) =>
        [
          {
            id: value.id,
            created: value.frozen.created,
            state: value.state,
            verdict: value.verdict,
          },
          ...old.filter((x) => x.id !== value.id),
        ].sort((a, b) => b.created.localeCompare(a.created)),
      );
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }

  function action(name: string, body: object = {}) {
    return perform(
      path + "/" + c!.id + "/" + name + "?revision=" + c!.revision,
      body,
    );
  }

  async function upload() {
    if (!file || file.size > 32768) {
      fail("Choose a CSV of up to 32 KiB.");
      return;
    }
    try {
      const csv_text = await file.text();
      if (
        await action("imports", {
          source,
          start,
          end,
          outcome,
          matched_population: confirmed && sameEvent,
          csv_text,
        })
      ) {
        attach(undefined);
        if (input.current) input.current.value = "";
        tell("Observed counts saved.");
      }
    } catch {
      fail("The CSV could not be read.");
    }
  }

  const link = c?.token ? window.location.origin + "/respond#" + c.token : "";
  const isLocalHost =
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

  const canFreeze =
    Boolean(eligibility.trim()) &&
    Number(target) >= arms &&
    Number(target) <= 2000 &&
    Number(effect) > 0 &&
    Number(effect) <= 100 &&
    Number(days) >= 1 &&
    Number(days) <= 90;

  const latestImport = c?.imports.at(-1);
  const vTone = c ? verdictTone(c) : "neutral";
  const rightAccent =
    vTone === "positive"
      ? "emerald"
      : vTone === "rose"
        ? "rose"
        : vTone === "amber"
          ? "amber"
          : "slate";

  return (
    <section id="validationCheck" className="reality fs-stack" style={{ gap: 18 }}>
      <div className="fs-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="fs-kicker">VALIDATE · CLOSE THE LOOP</span>
          <h2 className="fs-row" style={{ gap: 9, margin: "4px 0 0" }}>
            <span
              className="fs-pill"
              data-tone="positive"
              style={{ padding: 7, borderRadius: 10 }}
              aria-hidden="true"
            >
              <ShieldCheck size={18} />
            </span>
            <span>Outcome validation</span>
            {c ? (
              <StatusPill tone={checkStateTone(c.state)} dot>
                {c.state}
              </StatusPill>
            ) : (
              <StatusPill tone="neutral">Reality check</StatusPill>
            )}
          </h2>
          <p className="fs-page-sub">
            Compare frozen simulation predictions against independent blind
            survey responses and imported real-world outcomes.
          </p>
        </div>

        <div className="fs-row fs-wrap" style={{ gap: 8 }}>
          <select
            aria-label="Validation history"
            disabled={busy}
            value={c?.id || ""}
            onChange={(e) => {
              fail("");
              tell("");
              if (e.target.value) void perform(path + "/" + e.target.value);
              else set(undefined);
            }}
            style={{ width: "auto", minWidth: 210, margin: 0 }}
          >
            <option value="">New check</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {date(i.created)} · {i.state} · {i.id.slice(0, 5)}
              </option>
            ))}
          </select>
          {c && (
            <button
              type="button"
              className="secondary fs-btn-sm"
              disabled={busy}
              onClick={() => perform(path + "/" + c.id)}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          )}
        </div>
      </div>

      {items.length > 1 && (
        <details className="fs-card-flat" style={{ padding: "11px 14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13.5 }}>
            Compare saved checks ({items.length})
          </summary>
          <div className="fs-grid fs-grid-auto" style={{ gap: 8, marginTop: 10 }}>
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => perform(path + "/" + item.id)}
                className="fs-run-item"
                data-selected={c?.id === item.id || undefined}
              >
                <div className="fs-between">
                  <strong style={{ fontSize: 13, color: "var(--ink)" }}>
                    {date(item.created)} · {item.id.slice(0, 5)}
                  </strong>
                  <StatusPill tone={checkStateTone(item.state)}>
                    {item.state}
                  </StatusPill>
                </div>
                <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                  {item.verdict}
                </span>
              </button>
            ))}
          </div>
        </details>
      )}

      {busy && (
        <div role="status" className="fs-stack" style={{ gap: 6 }}>
          <ShimmerBar height={6} label="Updating check…" />
          <span className="hint" style={{ margin: 0 }}>
            Updating check…
          </span>
        </div>
      )}
      {error && (
        <div className="fs-callout" data-tone="rose" role="alert">
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="fs-callout" data-tone="emerald" role="status">
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{notice}</span>
        </div>
      )}

      <fieldset
        disabled={busy}
        style={{ border: 0, padding: 0, margin: 0 }}
        className="fs-stack"
      >
        {!c ? (
          <div className="fs-grid fs-grid-2" style={{ gap: 18 }}>
            <LiftCard accent="cobalt" padding="md">
              <div className="fs-card-head fs-wrap">
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    Freeze protocol & collect evidence
                  </h3>
                  <p className="hint" style={{ margin: "3px 0 0" }}>
                    Lock the simulation forecast before recruiting participants
                    or importing real outcomes.
                  </p>
                </div>
                <StatusPill tone="violet" icon={<Lock size={12} />}>
                  Step 1
                </StatusPill>
              </div>

              <div className="fs-stack" style={{ gap: 14 }}>
                <label>
                  Eligibility shown to participants
                  <textarea
                    maxLength={400}
                    value={eligibility}
                    onChange={(e) => eligible(e.target.value)}
                    placeholder="Who can take part? Leave out prices, alternatives and predictions."
                  />
                </label>

                <div className="fs-grid fs-grid-2">
                  <label>
                    Response target
                    <input
                      type="number"
                      min={arms}
                      max={2000}
                      placeholder={`${arms}–2000`}
                      value={target}
                      onChange={(e) => limit(e.target.value)}
                    />
                  </label>
                  <label>
                    Minimum lead in percentage points
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      placeholder="e.g., 5"
                      value={effect}
                      onChange={(e) => minimum(e.target.value)}
                    />
                  </label>
                  <label>
                    Days open · 1–90
                    <input
                      type="number"
                      min={1}
                      max={90}
                      placeholder="14"
                      value={days}
                      onChange={(e) => duration(e.target.value)}
                    />
                  </label>
                  <label>
                    Historical cutoff, if applicable
                    <input
                      type="date"
                      value={cutoff}
                      onChange={(e) => until(e.target.value)}
                    />
                  </label>
                </div>

                <label
                  className="fs-card-flat attest"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    margin: 0,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={comparable}
                    onChange={(e) => match(e.target.checked)}
                    style={{ width: 17, height: 17, flex: "none", margin: "3px 0 0", accentColor: "var(--accent)" }}
                  />
                  <span style={{ fontSize: 13, lineHeight: 1.45 }}>
                    I will recruit an audience comparable to the simulated mix
                    and use the same offer terms.
                  </span>
                </label>

                <div className="fs-callout" data-tone="cobalt">
                  <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Reality checks never mutate the simulation — they freeze a
                    prediction snapshot and store independent evidence beside
                    it.
                  </span>
                </div>

                <div className="fs-card-foot" style={{ paddingTop: 12 }}>
                  <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                    {arms} offer arm{arms === 1 ? "" : "s"} will be frozen
                  </span>
                  <button
                    className="primary"
                    disabled={!canFreeze}
                    onClick={() =>
                      perform(path, {
                        eligibility,
                        target: Number(target),
                        effect: Number(effect),
                        days: Number(days),
                        cutoff: cutoff || null,
                        comparable,
                      })
                    }
                  >
                    <Lock size={14} /> Freeze prediction
                  </button>
                </div>
              </div>
            </LiftCard>

            <LiftCard accent="slate" padding="md">
              <div className="fs-card-head fs-wrap">
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    Simulated vs actual
                  </h3>
                  <p className="hint" style={{ margin: "3px 0 0" }}>
                    Deltas and tolerance check
                  </p>
                </div>
                <StatusPill tone="neutral">Not frozen yet</StatusPill>
              </div>

              <div className="fs-stack" style={{ gap: 14, flex: 1 }}>
                <div className="fs-val-row">
                  <div className="fs-between">
                    <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                      Blind survey protocol
                    </strong>
                    <StatusPill tone="cobalt">95% Wilson CI</StatusPill>
                  </div>
                  <p className="hint" style={{ margin: 0 }}>
                    Random assignment balances offers across consenting
                    browsers. Only submitted answers count toward survey rates.
                    Directional support requires hitting the response target,
                    minimum lead, and separated 95% Wilson intervals.
                  </p>
                </div>

                <div className="fs-val-row">
                  <div className="fs-between">
                    <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                      Measured outcome imports
                    </strong>
                    <StatusPill tone="positive">CSV · GA4 · PostHog</StatusPill>
                  </div>
                  <p className="hint" style={{ margin: 0 }}>
                    Once frozen, upload aggregate exposure and event counts or
                    sync from your configured analytics connector to compare
                    simulated intent against real behavior (MAE vs flat, bias,
                    lift error).
                  </p>
                </div>

                <div className="fs-callout" data-tone="neutral" style={{ marginTop: "auto" }}>
                  <span>
                    The cutoff date is a declaration and cannot remove prior
                    model knowledge. Freeze a protocol on the left to unlock
                    invitation links and outcome imports.
                  </span>
                </div>
              </div>
            </LiftCard>
          </div>
        ) : (
          <>
            {/* Screenshot 6 Symmetric 2-column Grid */}
            <div className="fs-grid fs-grid-2" style={{ gap: 18 }}>
              {/* LEFT: Freeze protocol & collect evidence */}
              <LiftCard accent="cobalt" padding="md">
                <div className="fs-card-head fs-wrap">
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16 }}>
                      Freeze protocol & collect evidence
                    </h3>
                    <p className="hint" style={{ margin: "3px 0 0" }}>
                      Frozen {date(c.frozen.created)} · Check {c.id.slice(0, 8)}
                    </p>
                  </div>
                  <StatusPill tone={checkStateTone(c.state)} dot>
                    {c.state}
                  </StatusPill>
                </div>

                <div className="fs-stack" style={{ gap: 14, flex: 1 }}>
                  <SlidingPills
                    ariaLabel="Evidence collection sections"
                    size="sm"
                    value={panelTab}
                    onChange={(id) => setPanelTab(id as EvidenceTab)}
                    items={[
                      { id: "survey", label: "Blind survey" },
                      {
                        id: "import",
                        label: "Import outcomes",
                        count: c.imports.length || undefined,
                      },
                      { id: "rules", label: "Frozen rules" },
                    ]}
                  />

                  {panelTab === "survey" && (
                    <div className="fs-stack" style={{ gap: 12 }}>
                      <div className="fs-card-flat fs-stack" style={{ gap: 8 }}>
                        <div className="fs-between fs-wrap">
                          <span className="fs-kpi-label">Participant eligibility</span>
                          <StatusPill tone={c.protocol.comparable ? "positive" : "amber"}>
                            {c.protocol.comparable
                              ? "Comparable audience"
                              : "Separate populations"}
                          </StatusPill>
                        </div>
                        <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink)" }}>
                          {c.protocol.eligibility}
                        </p>
                        <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                          <StatusPill tone="neutral">
                            Target: {c.protocol.target}
                          </StatusPill>
                          <StatusPill tone="cobalt">
                            Lead: {c.protocol.effect} pp
                          </StatusPill>
                          <StatusPill tone="neutral">
                            {c.protocol.days} days
                          </StatusPill>
                          {c.protocol.cutoff && (
                            <StatusPill tone="violet">
                              Cutoff {c.protocol.cutoff}
                            </StatusPill>
                          )}
                        </div>
                      </div>

                      {c.state === "frozen" && (
                        <button
                          className="primary"
                          onClick={() => action("open")}
                          style={{ alignSelf: "flex-start" }}
                        >
                          <Link2 size={15} /> Open blind survey
                        </button>
                      )}

                      {link && (
                        <div
                          className="fs-card-flat fs-stack"
                          style={{
                            gap: 10,
                            borderColor: "var(--accent-line)",
                            background: "var(--accent-wash)",
                          }}
                        >
                          <label style={{ margin: 0 }}>
                            Invitation link
                            <input
                              readOnly
                              value={link}
                              onFocus={(e) => e.target.select()}
                              style={{ background: "var(--surface)" }}
                            />
                          </label>
                          <p className="hint" style={{ margin: 0 }}>
                            Anyone with this link can respond until{" "}
                            {date(c.expires!)} or the response limit. Share only
                            with eligible participants.
                          </p>
                          {isLocalHost && (
                            <div className="fs-callout" data-tone="amber">
                              <span>
                                This local link works only on this computer. Use
                                a reachable HTTPS deployment for external
                                participants.
                              </span>
                            </div>
                          )}
                          <div className="fs-between fs-wrap" style={{ gap: 8 }}>
                            <button
                              type="button"
                              className="secondary fs-btn-sm"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(link);
                                  tell("Invitation copied.");
                                } catch {
                                  fail(
                                    "Select the invitation field to copy manually.",
                                  );
                                }
                              }}
                            >
                              <ClipboardCopy size={14} /> Copy invitation
                            </button>
                            <button
                              type="button"
                              className="fs-btn fs-btn-danger fs-btn-sm"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    "Close this survey permanently? Responses already received will remain available.",
                                  )
                                )
                                  void action("close");
                              }}
                            >
                              <XCircle size={14} /> Close survey
                            </button>
                          </div>
                        </div>
                      )}

                      {c.state === "closed" && (
                        <div className="fs-callout" data-tone="neutral">
                          <span>
                            This blind survey is closed. All submitted answers
                            remain preserved for reporting.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {panelTab === "import" && (
                    <div className="fs-stack" style={{ gap: 12 }}>
                      <p className="hint" style={{ margin: 0 }}>
                        Use one row per offer ID. Count unique eligible
                        exposures and at most one event per exposure:{" "}
                        <code>variant_id,exposures,events</code>
                      </p>

                      <div
                        className="fs-grid fs-grid-2"
                        onChange={() => confirmPopulation(false)}
                      >
                        <label>
                          Source
                          <input
                            maxLength={400}
                            placeholder="e.g., Production pilot CSV"
                            value={source}
                            onChange={(e) => origin(e.target.value)}
                          />
                        </label>
                        <label>
                          Outcome
                          <select
                            value={outcome}
                            onChange={(e) => metric(e.target.value)}
                          >
                            <option value="">Choose outcome</option>
                            <option value="purchases">Purchases</option>
                            <option value="signups">Signups</option>
                            {[
                              "adoption",
                              "retention",
                              "referral",
                              "reactivation",
                            ].map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Period start
                          <input
                            type="date"
                            value={start}
                            onChange={(e) => from(e.target.value)}
                          />
                        </label>
                        <label>
                          Period end
                          <input
                            type="date"
                            value={end}
                            onChange={(e) => to(e.target.value)}
                          />
                        </label>
                      </div>

                      <div className="fs-grid fs-grid-2">
                        <label>
                          Analytics source
                          <select
                            value={connector}
                            onChange={(e) => {
                              connect(e.target.value);
                              confirmPopulation(false);
                            }}
                          >
                            <option value="csv">Custom CSV service</option>
                            <option value="ga4">Google Analytics 4</option>
                            <option value="posthog">PostHog</option>
                          </select>
                        </label>
                        <label>
                          CSV · 32 KiB maximum
                          <input
                            type="file"
                            ref={input}
                            accept=".csv,text/csv"
                            onChange={(e) => {
                              attach(e.target.files?.[0]);
                              confirmPopulation(false);
                            }}
                          />
                        </label>
                      </div>

                      <div className="fs-card-flat" style={{ fontSize: 12.5 }}>
                        <strong>Check ID:</strong> <code>{c.id}</code>
                        {connector !== "csv" ? (
                          <p className="hint" style={{ margin: "6px 0 0" }}>
                            Track <code>foresight_exposure</code> and{" "}
                            <code>
                              {outcome === "purchases"
                                ? "purchase"
                                : outcome === "signups"
                                  ? "sign_up"
                                  : outcome
                                    ? "foresight_" + outcome
                                    : "the selected event"}
                            </code>{" "}
                            with <code>foresight_check</code> and{" "}
                            <code>foresight_variant</code>.{" "}
                            {connector === "ga4"
                              ? "GA4 reports distinct users per event."
                              : "PostHog counts single-arm participants and conversions after exposure."}
                          </p>
                        ) : (
                          <p className="hint" style={{ margin: "6px 0 0" }}>
                            Analytics sync sends check ID, dates, and outcome to
                            the configured server connector.
                          </p>
                        )}
                      </div>

                      {outcome &&
                        (sameEvent ? (
                          <label
                            className="fs-card-flat attest"
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 9,
                              margin: 0,
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={confirmed}
                              onChange={(e) =>
                                confirmPopulation(e.target.checked)
                              }
                              style={{ width: 17, height: 17, flex: "none", margin: "3px 0 0", accentColor: "var(--accent)" }}
                            />
                            <span style={{ fontSize: 12.5 }}>
                              This dataset covers comparable customers and the
                              same offer terms as the frozen study. Compare
                              observed rates with simulated intent.
                            </span>
                          </label>
                        ) : (
                          <p className="hint" style={{ margin: 0 }}>
                            This outcome differs from the {studyEvent} study.
                            Only observed rates and intervals will appear.
                          </p>
                        ))}

                      <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className="secondary fs-btn-sm"
                          disabled={!start || !end || !outcome}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Import aggregate counts from the configured analytics service?",
                              )
                            )
                              void action("analytics", {
                                matched_population: confirmed && sameEvent,
                                start,
                                end,
                                outcome,
                                connector,
                              });
                          }}
                        >
                          <Database size={14} /> Sync from analytics
                        </button>
                        <button
                          type="button"
                          className="primary fs-btn-sm"
                          disabled={
                            !source.trim() || !start || !end || !outcome || !file
                          }
                          onClick={upload}
                        >
                          <FileSpreadsheet size={14} /> Save observed counts
                        </button>
                      </div>
                    </div>
                  )}

                  {panelTab === "rules" && (
                    <div className="fs-stack" style={{ gap: 10, fontSize: 13 }}>
                      <p style={{ margin: 0 }}>
                        {c.frozen.design.public_offer}
                      </p>
                      <p className="hint" style={{ margin: 0 }}>
                        {c.frozen.simulation} · {c.frozen.model.name} ·{" "}
                        {c.frozen.design.repeats} trial(s) ·{" "}
                        {c.frozen.design.constraint} constraint
                      </p>
                      <div className="fs-stack" style={{ gap: 6 }}>
                        {c.arms.map((a) => (
                          <div key={a.id} className="fs-card-flat" style={{ padding: "9px 12px" }}>
                            <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                              <strong style={{ color: "var(--ink)" }}>
                                {a.id} · {a.name}
                              </strong>
                              <StatusPill tone="neutral">
                                {c.frozen.currency} {a.price}
                              </StatusPill>
                            </div>
                            <span className="hint" style={{ margin: "2px 0 0", display: "block", fontSize: 12 }}>
                              {a.terms || "Baseline terms"} · Trials{" "}
                              {a.trials.map(pct).join(" / ")} · {a.feasibility}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="hint" style={{ margin: 0 }}>
                        {limitations}
                      </p>
                    </div>
                  )}

                  <div
                    className="fs-callout"
                    data-tone="cobalt"
                    style={{ marginTop: "auto" }}
                  >
                    <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Recording survey answers or observed outcomes never
                      changes the simulation — it stores independent reality
                      data beside it.
                    </span>
                  </div>
                </div>
              </LiftCard>

              {/* RIGHT: Simulated vs actual */}
              <LiftCard accent={rightAccent} padding="md">
                <div className="fs-card-head fs-wrap">
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16 }}>
                      Simulated vs actual
                    </h3>
                    <p className="hint" style={{ margin: "3px 0 0" }}>
                      Stated {c.frozen.design.behavior ?? "purchase"} intent &
                      tolerance check
                    </p>
                  </div>
                  <StatusPill tone={vTone === "neutral" ? "neutral" : vTone} dot>
                    {verdictPillLabel(c)}
                  </StatusPill>
                </div>

                <div className="fs-stack" style={{ gap: 12, flex: 1 }}>
                  <div
                    className="fs-grid fs-grid-4"
                    style={{ gap: 8 }}
                  >
                    <div className="fs-card-flat" style={{ padding: "10px 12px" }}>
                      <span className="fs-kpi-label">Answered</span>
                      <strong className="fs-kpi-value" style={{ fontSize: 20 }}>
                        <NumberTicker value={c.answered} />
                      </strong>
                    </div>
                    <div className="fs-card-flat" style={{ padding: "10px 12px" }}>
                      <span className="fs-kpi-label">Assigned</span>
                      <strong className="fs-kpi-value" style={{ fontSize: 20 }}>
                        <NumberTicker value={c.assigned} />
                      </strong>
                    </div>
                    <div className="fs-card-flat" style={{ padding: "10px 12px" }}>
                      <span className="fs-kpi-label">Unfilled</span>
                      <strong className="fs-kpi-value" style={{ fontSize: 20 }}>
                        <NumberTicker
                          value={Math.max(0, c.protocol.target - c.assigned)}
                        />
                      </strong>
                    </div>
                    <div className="fs-card-flat" style={{ padding: "10px 12px" }}>
                      <span className="fs-kpi-label">Model MAE</span>
                      <strong className="fs-kpi-value" style={{ fontSize: 20 }}>
                        {c.errors ? `${c.errors.model}` : "—"}
                      </strong>
                    </div>
                  </div>

                  {/* Real arm-by-arm ToleranceGauge comparisons */}
                  <div className="fs-stack" style={{ gap: 10 }}>
                    {c.arms.map((a) => {
                      const hasRate = a.rate !== null;
                      const withinLead =
                        a.gap !== null && Math.abs(a.gap) <= c.protocol.effect;
                      const armTone: Tone = !hasRate
                        ? "neutral"
                        : !c.protocol.comparable
                          ? "cobalt"
                          : withinLead
                            ? "positive"
                            : "amber";
                      const armStatus = !hasRate
                        ? "Awaiting answers"
                        : !c.protocol.comparable
                          ? "Not comparable"
                          : withinLead
                            ? `Within ±${c.protocol.effect} pp`
                            : `Outside ±${c.protocol.effect} pp`;
                      return (
                        <div className="fs-val-row" key={a.id}>
                          <div className="fs-between fs-wrap" style={{ gap: 6 }}>
                            <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                              <strong
                                style={{ fontSize: 13.5, color: "var(--ink)" }}
                              >
                                {a.id} · {a.name}
                              </strong>
                              <StatusPill tone={armTone}>{armStatus}</StatusPill>
                            </div>
                            <span className="hint fs-tabular" style={{ margin: 0, fontSize: 12 }}>
                              {a.buys}/{a.answered} positive
                              {a.missing > 0 ? ` · ${a.missing} missing` : ""}
                            </span>
                          </div>

                          <div className="fs-val-metrics fs-wrap">
                            <div className="fs-row" style={{ gap: 10 }}>
                              <div>
                                <span
                                  className="hint"
                                  style={{ display: "block", margin: 0, fontSize: 11 }}
                                >
                                  Simulated
                                </span>
                                <strong style={{ fontSize: 18, color: "var(--ink)" }}>
                                  {pct(a.prediction)}
                                </strong>
                              </div>
                              <span
                                className="hint"
                                style={{ margin: 0, fontSize: 16 }}
                                aria-hidden="true"
                              >
                                →
                              </span>
                              <div>
                                <span
                                  className="hint"
                                  style={{ display: "block", margin: 0, fontSize: 11 }}
                                >
                                  Observed survey
                                </span>
                                <strong style={{ fontSize: 18, color: "var(--ink)" }}>
                                  {pct(a.rate)}
                                </strong>
                              </div>
                            </div>

                            <div style={{ textAlign: "right" }}>
                              <span
                                className="hint"
                                style={{ display: "block", margin: "0 0 2px", fontSize: 11 }}
                              >
                                Gap
                              </span>
                              {a.gap !== null ? (
                                <DeltaBadge
                                  label={`${a.gap} pp`}
                                  tone={withinLead ? "positive" : "amber"}
                                />
                              ) : (
                                <StatusPill tone="neutral">—</StatusPill>
                              )}
                            </div>
                          </div>

                          <ToleranceGauge
                            value={a.rate ?? a.prediction}
                            target={a.prediction}
                            min={0}
                            max={100}
                            tolerance={c.protocol.effect}
                            tone={
                              !hasRate
                                ? "neutral"
                                : withinLead
                                  ? "positive"
                                  : "amber"
                            }
                            leftLabel={
                              a.interval
                                ? `95% CI ${range(a.interval)}`
                                : "0%"
                            }
                            centerLabel={`Predicted ${pct(a.prediction)}`}
                            rightLabel={
                              hasRate
                                ? `±${c.protocol.effect} pp lead`
                                : "Awaiting data"
                            }
                            ariaLabel={`${a.name}: predicted ${pct(a.prediction)}, survey ${pct(a.rate)}`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {c.errors && (
                    <div className="fs-card-flat" style={{ fontSize: 12.5 }}>
                      <strong>Survey MAE:</strong> {c.errors.model} pp for
                      simulation vs {c.errors.flat} pp flat baseline prediction.
                    </div>
                  )}

                  {latestImport?.comparison && (
                    <div
                      className="fs-card-flat fs-stack"
                      style={{
                        gap: 6,
                        borderColor: "var(--accent-line)",
                        background: "var(--accent-wash)",
                      }}
                    >
                      <div className="fs-between fs-wrap">
                        <strong style={{ fontSize: 13, color: "var(--accent-ink)" }}>
                          Latest outcome set · {latestImport.outcome}
                        </strong>
                        <StatusPill tone="cobalt">
                          {latestImport.start} – {latestImport.end}
                        </StatusPill>
                      </div>
                      <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                        <StatusPill tone="cobalt">
                          MAE {latestImport.comparison.mae} pp (flat{" "}
                          {latestImport.comparison.flat} pp)
                        </StatusPill>
                        <StatusPill tone="neutral">
                          Bias {latestImport.comparison.bias} pp
                        </StatusPill>
                        <StatusPill tone="violet">
                          Lift MAE {latestImport.comparison.lift_mae} pp
                        </StatusPill>
                      </div>
                    </div>
                  )}

                  <div
                    className="fs-callout"
                    data-tone={vTone === "neutral" ? "neutral" : vTone}
                    style={{ marginTop: "auto", flexDirection: "column", gap: 6 }}
                  >
                    <strong style={{ fontSize: 13.5 }}>{c.verdict}</strong>
                    {c.warnings.map((w) => (
                      <span key={w} style={{ fontSize: 12.5 }}>
                        {w}
                      </span>
                    ))}
                  </div>
                </div>
              </LiftCard>
            </div>

            {/* FULL-WIDTH BOTTOM: Recorded checks & outcome imports */}
            <LiftCard padding="md">
              <div className="fs-card-head fs-wrap">
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    Recorded checks & outcome imports
                  </h3>
                  <p className="hint" style={{ margin: "3px 0 0" }}>
                    All measured outcome datasets stored beside this frozen
                    check.
                  </p>
                </div>
                <StatusPill tone="neutral">
                  {c.imports.length} record{c.imports.length === 1 ? "" : "s"}
                </StatusPill>
              </div>

              <div className="fs-stack" style={{ gap: 14 }}>
                {!c.imports.length ? (
                  <div className="fs-card-flat" style={{ textAlign: "center", padding: "24px 16px" }}>
                    <p className="hint" style={{ margin: 0 }}>
                      No observed outcomes imported yet. Switch to{" "}
                      <strong>Import outcomes</strong> above to upload a CSV or
                      sync GA4 / PostHog counts.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="fs-table-wrap" tabIndex={0}>
                      <table className="fs-table">
                        <thead>
                          <tr>
                            <th>Period</th>
                            <th>Outcome event</th>
                            <th>Source</th>
                            <th className="num">Events / Exposed</th>
                            <th className="num">MAE vs flat</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.imports.map((o, i) => {
                            const totalEvents = o.counts.reduce(
                              (sum, x) => sum + x.events,
                              0,
                            );
                            const totalExposures = o.counts.reduce(
                              (sum, x) => sum + x.exposures,
                              0,
                            );
                            const matched = Boolean(o.comparison);
                            const betterThanFlat =
                              o.comparison &&
                              o.comparison.mae <= o.comparison.flat;
                            return (
                              <tr key={i}>
                                <td>
                                  <strong style={{ color: "var(--ink)" }}>
                                    {o.start} – {o.end}
                                  </strong>
                                  <span
                                    className="hint"
                                    style={{ display: "block", margin: "2px 0 0", fontSize: 11.5 }}
                                  >
                                    Imported {date(o.created)}
                                  </span>
                                </td>
                                <td style={{ textTransform: "capitalize" }}>
                                  {o.outcome}
                                </td>
                                <td>{o.source}</td>
                                <td className="num">
                                  {totalEvents.toLocaleString()} /{" "}
                                  {totalExposures.toLocaleString()}
                                </td>
                                <td className="num">
                                  {o.comparison
                                    ? `${o.comparison.mae} pp (flat ${o.comparison.flat} pp)`
                                    : "—"}
                                </td>
                                <td>
                                  <StatusPill
                                    tone={
                                      !matched
                                        ? "neutral"
                                        : betterThanFlat
                                          ? "positive"
                                          : "amber"
                                    }
                                  >
                                    {!matched
                                      ? "Observed only"
                                      : betterThanFlat
                                        ? "Beat/matched flat"
                                        : "Above flat MAE"}
                                  </StatusPill>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="fs-stack" style={{ gap: 10 }}>
                      {c.imports.map((o, i) => (
                        <details
                          key={i}
                          className="fs-card-flat"
                          style={{ padding: "11px 14px" }}
                        >
                          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13.5 }}>
                            Arm breakdown · {o.source} · {o.outcome} ({o.start}{" "}
                            – {o.end})
                          </summary>
                          <div className="fs-stack" style={{ gap: 10, marginTop: 10 }}>
                            <div className="fs-table-wrap" tabIndex={0}>
                              <table className="fs-table">
                                <thead>
                                  <tr>
                                    <th>Offer</th>
                                    {o.comparison && (
                                      <th className="num">Predicted intent</th>
                                    )}
                                    <th className="num">Events / exposed</th>
                                    <th className="num">Observed</th>
                                    <th className="num">95% interval</th>
                                    {o.comparison && (
                                      <th className="num">Intent − observed</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody>
                                  {o.counts.map((x, j) => (
                                    <tr key={j}>
                                      <td>
                                        <strong style={{ color: "var(--ink)" }}>
                                          {c.arms[j]?.name}
                                        </strong>
                                      </td>
                                      {o.comparison && (
                                        <td className="num">
                                          {pct(c.arms[j]?.prediction)}
                                        </td>
                                      )}
                                      <td className="num">
                                        {x.events} / {x.exposures}
                                      </td>
                                      <td className="num">{pct(x.rate)}</td>
                                      <td className="num">
                                        {range(x.interval)}
                                      </td>
                                      {o.comparison && (
                                        <td className="num">{x.gap} pp</td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            {observationNotes(o).map((line, j) => (
                              <p
                                key={j}
                                className={j === 0 ? "hint" : undefined}
                                style={{ margin: 0, fontSize: 12.5 }}
                              >
                                {line}
                              </p>
                            ))}
                          </div>
                        </details>
                      ))}
                    </div>

                    <p className="hint" style={{ margin: 0 }}>
                      {observedLimits}
                    </p>
                  </>
                )}

                {c.answered > 0 && (
                  <details
                    className="fs-card-flat"
                    style={{ padding: "12px 14px" }}
                  >
                    <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13.5 }}>
                      Review survey interpretations and objections ({c.answered})
                    </summary>
                    <div className="fs-stack" style={{ gap: 14, marginTop: 12 }}>
                      {c.arms.map((a) => (
                        <section key={a.id} className="fs-stack" style={{ gap: 8 }}>
                          <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                            {a.name} ({a.answers.length})
                          </strong>
                          <div className="fs-grid fs-grid-2" style={{ gap: 10 }}>
                            {a.answers.map((x, i) => (
                              <blockquote
                                key={i}
                                style={{
                                  margin: 0,
                                  padding: "11px 13px",
                                  borderRadius: 10,
                                  background: "var(--surface)",
                                  border: "1px solid var(--line)",
                                  fontSize: 13,
                                }}
                              >
                                <StatusPill tone="cobalt">{x.choice}</StatusPill>
                                <p style={{ margin: "7px 0 4px" }}>
                                  <strong>Understood:</strong> {x.understood}
                                </p>
                                <p style={{ margin: 0, color: "var(--muted)" }}>
                                  <strong>Concern:</strong> {x.unclear}
                                </p>
                              </blockquote>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  </details>
                )}

                <div className="fs-card-foot fs-wrap">
                  <span className="hint" style={{ margin: 0, fontSize: 12 }}>
                    Recorded outcomes are stored with this frozen check, not the
                    simulation run.
                  </span>
                  <div className="fs-row fs-wrap" style={{ gap: 8 }}>
                    <Executive
                      id={c.id}
                      title={c.frozen.snapshot.objective}
                      summary={c.verdict}
                      table={[
                        ["Offer", "Predicted", "Answered", "Survey", "Gap"],
                        ...c.arms.map((a) => [
                          a.name,
                          pct(a.prediction),
                          String(a.answered),
                          pct(a.rate),
                          a.gap === null ? "—" : a.gap + " pp",
                        ]),
                      ]}
                      sections={[
                        ["Decision brief", briefText(c).split("\n").slice(2)],
                      ]}
                    />
                    <button
                      type="button"
                      className="primary fs-btn-sm"
                      onClick={() => download(c)}
                    >
                      <Download size={14} /> Export decision brief
                    </button>
                    <button
                      type="button"
                      className="secondary fs-btn-sm"
                      onClick={() => printReport("printBrief")}
                    >
                      <Printer size={14} /> Print brief / Save PDF
                    </button>
                  </div>
                </div>
              </div>
              <pre className="printedBrief">{briefText(c)}</pre>
            </LiftCard>
          </>
        )}
      </fieldset>
    </section>
  );
}
