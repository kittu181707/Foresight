import Executive from "./executive";
import { printReport } from "./model";
import { useEffect, useState, useRef } from "react";
import { Download, Link2, RefreshCw } from "lucide-react";
import { request, date } from "./model";
import {
  type Check,
  briefText,
  download,
  pct,
  range,
  limitations,
} from "./brief";

type History = { id: string; created: string; state: string; verdict: string };

function Findings({ c }: { c: Check }) {
  return (
    <>
      <div className="marketVerdict">
        <b>{c.verdict}</b>
        <p>
          {c.answered} responses · {c.assigned} assigned ·{" "}
          {c.protocol.target - c.assigned} unfilled places
        </p>
        {c.warnings.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <h3>Stated intent · {c.frozen.design.behavior ?? "purchase"}</h3>
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>ID · Offer</th>
              <th>Predicted</th>
              <th>Positive / answered</th>
              <th>Missing</th>
              <th>Survey</th>
              <th>95% interval</th>
              <th>Absolute gap</th>
            </tr>
          </thead>
          <tbody>
            {c.arms.map((a) => (
              <tr key={a.id}>
                <th>
                  {a.id} · {a.name}
                </th>
                <td>{pct(a.prediction)}</td>
                <td>
                  {a.buys} / {a.answered}
                </td>
                <td>{a.missing}</td>
                <td>{pct(a.rate)}</td>
                <td>{range(a.interval)}</td>
                <td>{a.gap === null ? "—" : a.gap + " pp"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.errors && (
        <p>
          Mean absolute error · {c.errors.model} percentage points for the
          simulation vs {c.errors.flat} using the baseline prediction for every
          offer.
        </p>
      )}
      <p className="hint">{limitations}</p>
      <details className="explain">
        <summary>Frozen prediction and scoring rules</summary>
        <p>{c.frozen.design.public_offer}</p>
        <p>{c.frozen.simulation}</p>
        <p>
          {c.frozen.model.name} · {c.frozen.design.repeats} trial(s) ·{" "}
          {c.frozen.design.constraint} constraint
        </p>
        {c.arms.map((a) => (
          <p key={a.id}>
            {a.name} · {c.frozen.currency} {a.price} {a.terms} ·{" "}
            {a.trials.map(pct).join(" / ")} · {a.feasibility}
          </p>
        ))}
        <p>Eligibility · {c.protocol.eligibility}</p>
        <p>
          {c.protocol.comparable
            ? "Organizer declared comparable audiences."
            : "Separate populations. Gaps are withheld."}{" "}
          Minimum lead {c.protocol.effect} percentage points. Up to{" "}
          {c.protocol.target} assignments within {c.protocol.days} days.
        </p>
        <p>
          Predictions average weighted intent across trials. Only the selected
          action counts as positive. Missing answers stay outside survey rates.
          The comparison uses the highest stated interest across all offers,
          independent of financial constraints. Directional support requires the
          response target and non-overlapping 95% Wilson intervals.
        </p>
        {c.protocol.cutoff && (
          <p>Declared evidence cutoff · {c.protocol.cutoff}</p>
        )}
      </details>
      {c.answered > 0 && (
        <details className="explain">
          <summary>Review interpretations and objections</summary>
          {c.arms.map((a) => (
            <section key={a.id}>
              <h3>{a.name}</h3>
              {a.answers.map((x, i) => (
                <blockquote key={i}>
                  <b>{x.choice}</b>
                  <p>Understood · {x.understood}</p>
                  <p>Concern · {x.unclear}</p>
                </blockquote>
              ))}
            </section>
          ))}
        </details>
      )}
      <h3>Observed behavior</h3>
      {!c.imports.length && (
        <p className="hint">No observed outcomes imported.</p>
      )}
      {c.imports.map((o, i) => (
        <div key={i} className="marketGroup">
          <b>
            {o.source} · {o.outcome}
          </b>
          <p>
            {o.start} – {o.end}
          </p>
          {o.counts.map((x, j) => (
            <p key={j}>
              {c.arms[j].name} · {x.events} / {x.exposures} · {pct(x.rate)}
            </p>
          ))}
        </div>
      ))}
    </>
  );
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
  const [eligibility, eligible] = useState("");
  const [effect, minimum] = useState("");
  const [target, limit] = useState("");
  const [days, duration] = useState("");
  const [cutoff, until] = useState("");
  const [comparable, match] = useState(false);
  const [source, origin] = useState("");
  const [start, from] = useState("");
  const [end, to] = useState("");
  const [connector, connect] = useState("csv");
  const [outcome, metric] = useState("");
  const [file, attach] = useState<File>();
  const input = useRef<HTMLInputElement>(null);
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
      if (await action("imports", { source, start, end, outcome, csv_text })) {
        attach(undefined);
        if (input.current) input.current.value = "";
        tell("Observed counts saved.");
      }
    } catch {
      fail("The CSV could not be read.");
    }
  }
  const link = c?.token ? window.location.origin + "/respond#" + c.token : "";
  return (
    <section id="validation" className="reality">
      <div className="between">
        <div>
          <small>INDEPENDENT EVIDENCE</small>
          <h2>Reality check</h2>
        </div>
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
        >
          <option value="">New check</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {date(i.created)} · {i.state} · {i.id.slice(0, 5)}
            </option>
          ))}
        </select>
      </div>
      {items.length > 1 && (
        <details className="explain">
          <summary>Compare saved checks</summary>
          {items.map((item) => (
            <p key={item.id}>
              <button
                disabled={busy}
                onClick={() => perform(path + "/" + item.id)}
              >
                {date(item.created)} · {item.id.slice(0, 5)}
              </button>{" "}
              {item.verdict}
            </p>
          ))}
        </details>
      )}
      {busy && <p role="status">Updating check…</p>}
      {error && (
        <p className="caution" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <fieldset disabled={busy}>
        {!c ? (
          <>
            <p>
              Freeze the prediction before collecting independent responses or
              importing measured outcomes. Each check keeps its own assumptions
              and results.
            </p>
            <label>
              Eligibility shown to participants
              <textarea
                maxLength={400}
                value={eligibility}
                onChange={(e) => eligible(e.target.value)}
                placeholder="Who can take part? Leave out prices, alternatives and predictions."
              />
            </label>
            <div className="marketFields">
              <label>
                Response target
                <input
                  type="number"
                  min={arms}
                  max={2000}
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
            <label className="attest">
              <input
                type="checkbox"
                checked={comparable}
                onChange={(e) => match(e.target.checked)}
              />
              I will recruit an audience comparable to the simulated mix and use
              the same offer terms.
            </label>
            <p className="hint">
              Random assignment balances offers. Each consenting browser uses
              one place, even if it leaves early. Only submitted answers count
              toward intent rates. The prediction is the average simulated
              positive share per offer. A directional result requires the
              target, minimum lead and separated 95% intervals. The cutoff is a
              declaration and cannot remove prior model knowledge.
            </p>
            <button
              className="primary"
              disabled={
                !eligibility.trim() ||
                Number(target) < arms ||
                Number(target) > 2000 ||
                Number(effect) <= 0 ||
                Number(effect) > 100 ||
                Number(days) < 1 ||
                Number(days) > 90
              }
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
              Freeze prediction
            </button>
          </>
        ) : (
          <>
            <div className="between">
              <p>
                Frozen {date(c.frozen.created)} · {c.state}
              </p>
              <button onClick={() => perform(path + "/" + c.id)}>
                <RefreshCw /> Refresh
              </button>
            </div>
            {c.state === "frozen" && (
              <button className="primary" onClick={() => action("open")}>
                Open blind survey
              </button>
            )}
            {link && (
              <div className="marketGroup">
                <label>
                  Invitation link
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <p>
                  Anyone with this link can respond until {date(c.expires!)} or
                  the response limit. Share only with eligible participants.
                </p>
                {["localhost", "127.0.0.1", "[::1]"].includes(
                  window.location.hostname,
                ) && (
                  <p className="caution">
                    This local link works only on this computer. Use a reachable
                    HTTPS deployment for external participants.
                  </p>
                )}
                <div className="between">
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        tell("Invitation copied.");
                      } catch {
                        fail("Select the invitation field to copy manually.");
                      }
                    }}
                  >
                    <Link2 /> Copy invitation
                  </button>
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          "Close this survey permanently? Responses already received will remain available.",
                        )
                      )
                        void action("close");
                    }}
                  >
                    Close survey
                  </button>
                </div>
              </div>
            )}
            <Findings c={c} />
            <details className="explain">
              <summary>Import observed outcomes</summary>
              <p>
                Use one row per offer ID above. Count unique eligible exposures
                and at most one event per exposure. These records are stored
                separately from survey answers.
              </p>
              <code>variant_id,exposures,events</code>
              <div className="marketFields">
                <label>
                  Source
                  <input
                    maxLength={400}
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
                    {["adoption", "retention", "referral", "reactivation"].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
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
              <p className="hint">
                Analytics sync sends the check ID, dates and outcome to the
                configured server connector. It appends validated aggregate
                counts. Check ID · {c.id}
              </p>
              <label>
                Analytics source
                <select
                  value={connector}
                  onChange={(e) => connect(e.target.value)}
                >
                  <option value="csv">Custom CSV service</option>
                  <option value="ga4">Google Analytics 4</option>
                  <option value="posthog">PostHog</option>
                </select>
              </label>
              {connector !== "csv" && (
                <p>
                  Use check ID <code>{c.id}</code> and the numeric offer IDs
                  above. Track foresight_exposure and{" "}
                  {outcome === "purchases"
                    ? "purchase"
                    : outcome === "signups"
                      ? "sign_up"
                      : outcome
                        ? "foresight_" + outcome
                        : "the selected event"}{" "}
                  with foresight_check and foresight_variant.{" "}
                  {connector === "ga4"
                    ? "Only tag eligible conversions after exposure. GA4 reports distinct users per event."
                    : "PostHog counts single-arm participants and conversions after exposure."}
                </p>
              )}
              <button
                className="secondary"
                disabled={!start || !end || !outcome}
                onClick={() => {
                  if (
                    window.confirm(
                      "Import aggregate counts from the configured analytics service?",
                    )
                  )
                    void action("analytics", {
                      start,
                      end,
                      outcome,
                      connector,
                    });
                }}
              >
                Sync from analytics
              </button>
              <label>
                CSV · 32 KiB maximum
                <input
                  type="file"
                  ref={input}
                  accept=".csv,text/csv"
                  onChange={(e) => attach(e.target.files?.[0])}
                />
              </label>
              <button
                className="secondary"
                disabled={!source.trim() || !start || !end || !outcome || !file}
                onClick={upload}
              >
                Save observed counts
              </button>
            </details>
            <Executive
              id={c.id}
              title={c.frozen.snapshot.objective}
              summary={c.verdict}
              table={[
                ["Offer", "Predicted", "Answered", "Observed", "Gap"],
                ...c.arms.map((a) => [
                  a.name,
                  pct(a.prediction),
                  String(a.answered),
                  pct(a.rate),
                  a.gap === null ? "—" : a.gap + " pp",
                ]),
              ]}
              sections={[["Decision brief", briefText(c).split("\n").slice(2)]]}
            />
            <button className="primary" onClick={() => download(c)}>
              <Download /> Export decision brief
            </button>
            <button
              className="secondary"
              onClick={() => printReport("printBrief")}
            >
              Print brief / Save PDF
            </button>
            <pre className="printedBrief">{briefText(c)}</pre>
          </>
        )}
      </fieldset>
    </section>
  );
}
