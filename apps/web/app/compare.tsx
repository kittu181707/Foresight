import Workspace from "./workspace";
import { useEffect, useState } from "react";
import { Copy, Lock, LockOpen, Plus, RotateCcw, Save, X } from "lucide-react";
import { date, request, type Project } from "./model";
import { StatusPill } from "./motion-ui";

type Offer = {
  terms?: string;
  price: string;
  cost: string | null;
  capacity: number | null;
};
type Inputs = {
  currency: string;
  units: number;
  baseline: Offer;
  variants: (Offer & { name: string })[];
};
type Metric = {
  unit: string | null;
  at_volume: string | null;
  required: number | null;
  floor: string | null;
  status: string;
  shortfall: string | null;
};
type Row = {
  name: string;
  changes: string[];
  revenue: Metric;
  contribution: Metric;
};
export type Snapshot = {
  version: number;
  created: string;
  confirmed: string;
  offer: string;
  objective: string;
  inputs: Inputs;
  rows: Row[];
};
type Draft = { terms?: string; price: string; cost: string; capacity: string };
type Mode = "revenue" | "contribution";

const keys = ["price", "cost", "capacity"] as const;
const labels = { price: "Unit price", cost: "Unit cost", capacity: "Capacity" };
const num = (v: string | undefined) =>
  v
    ?.trim()
    .match(
      /^(?:[A-Z]{3}|[$€£₹¥])?\s*(\d+(?:\.\d{1,2})?)(?:\s*[A-Z]{3})?$/,
    )?.[1] || "";
const draft = (x: Offer): Draft => ({
  terms: x.terms,
  price: x.price,
  cost: x.cost ?? "",
  capacity: x.capacity?.toString() ?? "",
});

function CapacityChart({
  snapshot,
  mode,
}: {
  snapshot: Pick<Snapshot, "rows" | "inputs">;
  mode: Mode;
}) {
  const { rows, inputs } = snapshot;
  const offers = [inputs.baseline, ...inputs.variants];
  const scale = Math.max(
    1,
    ...rows.map((row, i) =>
      Math.max(row[mode].required ?? 0, offers[i].capacity ?? 0),
    ),
  );
  const percent = (value: number) => `${(value / scale) * 100}%`;
  return (
    <figure className="capacityChart">
      <div className="fs-between fs-wrap">
        <figcaption>Sales needed to match baseline {mode}</figcaption>
        <div className="chartKey">
          <span>Required sales</span>
          <span>Capacity</span>
        </div>
      </div>
      {rows.map((row, i) => {
        const { required, status } = row[mode];
        const limit = offers[i].capacity;
        const over = required !== null && limit !== null && required > limit;
        return (
          <div key={i} className="capacityRow">
            <strong>{row.name}</strong>
            <div className="plot" aria-hidden>
              {required !== null && (
                <div
                  className="salesBar"
                  style={{
                    width: percent(required),
                    transition: "width 0.48s cubic-bezier(0.16, 1, 0.3, 1)",
                  }}
                >
                  {over && (
                    <div
                      className="overflowBar"
                      style={{
                        left: percent(limit),
                        width: percent(required - limit),
                      }}
                    />
                  )}
                </div>
              )}
              {limit !== null && <i style={{ left: percent(limit) }} />}
            </div>
            <div className="capacityValue">
              {required === null
                ? status
                : required.toLocaleString() + " needed"}
              <small>
                {limit === null
                  ? "Capacity unknown"
                  : "Capacity " + limit.toLocaleString()}
              </small>
              {over && (
                <small className="caution">
                  {(required - limit).toLocaleString()} above capacity
                </small>
              )}
            </div>
          </div>
        );
      })}
    </figure>
  );
}

function Results({
  rows,
  inputs,
  mode,
}: {
  rows: Row[];
  inputs: Inputs;
  mode: Mode;
}) {
  const money = (x: string | null) =>
    x === null ? "—" : inputs.currency + " " + x;
  const offers = [inputs.baseline, ...inputs.variants];
  const result = rows.map((r) => r[mode]);
  const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString());
  const lines: [string, string[]][] = [
    ["Unit price", offers.map((v) => money(v.price))],
    ["Unit cost", offers.map((v) => money(v.cost))],
    ["Capacity", offers.map((v) => fmt(v.capacity))],
    ["Per unit", result.map((r) => money(r.unit))],
    [
      "At " + fmt(inputs.units) + " units",
      result.map((r) => money(r.at_volume)),
    ],
    ["Sales to match baseline", result.map((r) => fmt(r.required))],
    ["Minimum price at capacity", result.map((r) => money(r.floor))],
    ["Shortfall at capacity", result.map((r) => money(r.shortfall))],
  ];
  return (
    <>
      <div className="resultTable" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              {rows.map((r) => (
                <th key={r.name}>
                  {r.name}
                  <small>
                    {r.changes.length > 1 ? "Multiple changes · " : ""}
                    {r.changes.join(", ")}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(([title, values]) => (
              <tr key={title}>
                <th>{title}</th>
                {values.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
            <tr>
              <th>Feasibility</th>
              {result.map((m, i) => (
                <td key={i}>
                  <StatusPill
                    tone={
                      m.status === "Within capacity"
                        ? "positive"
                        : m.status === "Exceeds capacity"
                          ? "rose"
                          : "amber"
                    }
                    dot
                  >
                    {m.status}
                  </StatusPill>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <details className="explain">
        <summary>How these figures work</summary>
        <p>
          Revenue uses the unit price. Contribution subtracts variable unit cost
          first. Fixed costs are assumed equal. The baseline target is its
          per-unit amount multiplied by planned sales. Divide the target by each
          alternative’s per-unit amount and round up to a whole sale.
        </p>
        <p>
          The minimum price divides the target by capacity, adds unit cost for
          contribution, then rounds up to two decimals. A dash means missing
          inputs, a nonpositive target or an impossible volume. Capacity
          measures feasibility only. Demand remains unknown.
        </p>
      </details>
    </>
  );
}

export default function Compare({
  project: p,
  update,
  run,
  dirty,
  flag,
}: {
  project: Project;
  update: (p: Project) => void;
  run: (msg: string, fn: () => Promise<void>) => Promise<void>;
  dirty: boolean;
  flag: (value: boolean) => void;
}) {
  const history = p.comparisons || [];
  const last = history.at(-1);
  const saved = last?.confirmed === p.confirmed ? last.inputs : undefined;
  const [base, changeBase] = useState<Draft>(
    saved
      ? draft(saved.baseline)
      : {
          price: num(p.facts.price?.value),
          cost: num(p.facts.cost?.value),
          capacity:
            p.facts.capacity?.value.match(
              /^(\d+)(?:\s+(?:seats|places|units|tickets))?$/i,
            )?.[1] || "",
        },
  );
  const [currency, curr] = useState(
    saved?.currency || p.facts.currency?.value || "",
  );
  const [volume, qty] = useState(saved?.units.toString() || "");
  const [options, setOptions] = useState(
    saved
      ? saved.variants.map((x) => ({ name: x.name, ...draft(x) }))
      : [{ name: "", ...base }],
  );
  const [mode, choose] = useState<Mode>("contribution");
  const [response, result] = useState<{
    key: string;
    rows?: Row[];
    error?: string;
  }>();
  const [locked, lock] = useState(false);
  const [version, inspect] = useState(0);
  const selected = history.find((v) => v.version === version);
  const endpoint = "/" + p.id + "/compare";
  function offer(item: Draft): Offer {
    return {
      price: item.price,
      cost: item.cost || null,
      capacity: item.capacity ? Number(item.capacity) : null,
    };
  }
  const params = {
    revision: p.revision,
    currency: currency.trim(),
    units: Number(volume),
    baseline: offer(base),
    variants: options.map(({ name, ...v }, i) => ({
      name: name.trim() || "Variant " + (i + 1),
      ...offer(v),
      terms: v.terms?.trim() || "",
    })),
  };
  const key = JSON.stringify(params);
  const ready =
    currency.trim() && volume && base.price && options.every((v) => v.price);
  useEffect(() => {
    if (!ready || version) return;
    let active = true;
    const t = setTimeout(
      () =>
        request<Row[]>(endpoint, "POST", JSON.parse(key)).then(
          (rows) => {
            if (active) result({ key, rows });
          },
          (e) => {
            if (active) result({ key, error: e.message });
          },
        ),
      240,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [key, endpoint, ready, version]);
  const preview = response?.key === key ? response : undefined;
  const rows = selected?.rows ?? (ready ? preview?.rows : undefined);
  function modify(i: number, changes: Partial<Draft> & { name?: string }) {
    flag(true);
    if (i === 0) changeBase({ ...base, ...changes });
    else
      setOptions(
        options.map((v, n) => (n === i - 1 ? { ...v, ...changes } : v)),
      );
  }
  function save() {
    void run("Saving comparison", async () => {
      const next = await request<Project>(
        endpoint + "?save=true",
        "POST",
        params,
      );
      update(next);
      inspect(next.comparisons!.at(-1)!.version);
    });
  }
  return (
    <section
      id="comparison"
      className="card fs-card-accent panel compare"
      data-accent="violet"
    >
      <div className="between fs-wrap">
        <div className="fs-row fs-wrap">
          <h2>Compare offers</h2>
          <StatusPill tone={selected ? "cobalt" : "neutral"} dot>
            {selected ? `Version ${selected.version}` : "Working copy"}
          </StatusPill>
        </div>
        <select
          aria-label="Comparison history"
          value={version}
          onChange={(e) => inspect(Number(e.target.value))}
        >
          <option value={0}>Working copy</option>
          {[...history].reverse().map((v) => (
            <option key={v.version} value={v.version}>
              Version {v.version} · {date(v.created)}
            </option>
          ))}
        </select>
      </div>
      {selected ? (
        <div className="snapshot fs-card-flat fs-stack">
          <div className="fs-between fs-wrap">
            <strong>
              {selected.confirmed !== p.confirmed
                ? "Earlier baseline · "
                : "Saved · "}
              {selected.offer}
            </strong>
            <StatusPill tone="positive">Snapshot</StatusPill>
          </div>
          <p className="hint">{selected.objective}</p>
          {selected.inputs.variants.map(
            (x) =>
              x.terms && (
                <p key={x.name} className="meta">
                  <strong>{x.name}</strong> · {x.terms}
                </p>
              ),
          )}
          <div className="fs-row">
            <button
              className="secondary fs-btn-sm"
              onClick={() => inspect(0)}
            >
              <RotateCcw aria-hidden />
              Return to working copy
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="hint">
            Model one sales period. Keep the same price to isolate a feature,
            policy or packaging change.
          </p>
          <fieldset disabled={locked}>
            <div className="planInputs">
              <label>
                Currency
                <input
                  value={currency}
                  maxLength={12}
                  placeholder="EUR"
                  onChange={(e) => {
                    curr(e.target.value);
                    flag(true);
                  }}
                />
              </label>
              <label>
                Baseline sales
                <input
                  type="number"
                  min={1}
                  placeholder="80"
                  value={volume}
                  onChange={(e) => {
                    qty(e.target.value);
                    flag(true);
                  }}
                />
              </label>
              <span>
                Enter quantities in whole units and money in the same currency.
                Leave unknown costs or limits empty.
              </span>
            </div>
          </fieldset>
          <div className="fs-stack">
            {[{ ...base, name: "Baseline" }, ...options].map((v, i) => (
              <div className="fs-card-flat" key={i}>
                <div className="variant">
                  {i === 0 ? (
                    <div className="fs-row">
                      <StatusPill tone="cobalt">Baseline</StatusPill>
                    </div>
                  ) : (
                    <label>
                      Variant {i}
                      <input
                        maxLength={64}
                        placeholder="Optional name"
                        value={v.name}
                        onChange={(e) => modify(i, { name: e.target.value })}
                      />
                    </label>
                  )}
                  {keys.map((k) => (
                    <label key={k}>
                      {labels[k]}
                      <input
                        disabled={!i && locked}
                        aria-label={
                          (i ? "Variant " + i : "Baseline") + " " + labels[k]
                        }
                        type="number"
                        min={k === "capacity" ? 1 : 0}
                        step={k === "capacity" ? 1 : 0.01}
                        placeholder={k === "price" ? "Required" : "Unknown"}
                        value={v[k]}
                        onChange={(e) => modify(i, { [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {i > 0 && options.length > 1 && (
                    <button
                      type="button"
                      className="fs-btn-icon"
                      aria-label={"Remove variant " + i}
                      onClick={() => {
                        flag(true);
                        setOptions(options.filter((_, n) => n !== i - 1));
                      }}
                    >
                      <X aria-hidden />
                    </button>
                  )}
                </div>
                {i > 0 && (
                  <label>
                    Additional public terms (optional)
                    <input
                      maxLength={400}
                      value={v.terms || ""}
                      placeholder="Feature, plan, packaging or policy change"
                      onChange={(e) => modify(i, { terms: e.target.value })}
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
          <div className="between variantActions">
            <button
              type="button"
              className="secondary fs-btn-sm"
              aria-pressed={locked}
              onClick={() => lock(!locked)}
            >
              {locked ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
              {locked ? "Unlock baseline" : "Lock baseline"}
            </button>
            <div className="fs-row fs-wrap">
              <button
                type="button"
                className="secondary fs-btn-sm"
                disabled={options.length >= 6}
                onClick={() => {
                  flag(true);
                  setOptions([...options, { name: "", ...base }]);
                }}
              >
                <Plus aria-hidden /> Duplicate baseline
              </button>
              <button
                type="button"
                className="secondary fs-btn-sm"
                onClick={() => {
                  flag(true);
                  setOptions([{ name: "", ...base }, ...options.slice(1)]);
                }}
              >
                <Copy aria-hidden />
                Copy baseline to variant 1
              </button>
            </div>
          </div>
        </>
      )}
      <div className="tabs">
        {(["contribution", "revenue"] as const).map((k) => (
          <button key={k} aria-pressed={mode === k} onClick={() => choose(k)}>
            {k === "revenue" ? "Revenue" : "Contribution"}
          </button>
        ))}
      </div>
      {rows && (
        <CapacityChart
          snapshot={{ rows, inputs: selected?.inputs || params }}
          mode={mode}
        />
      )}
      <Workspace
        key={p.id + "." + version}
        project={p.id}
        revision={p.revision}
        version={version}
        identity={key}
        mode={mode}
        choose={choose}
        inputs={selected?.inputs || params}
        rows={rows}
      >
        <div aria-live="polite">
          {rows ? (
            <Results
              rows={rows}
              inputs={selected?.inputs || params}
              mode={mode}
            />
          ) : (
            <p className="hint">
              {!ready
                ? "Enter currency, baseline sales and a price for each offer."
                : preview?.error || "Calculating…"}
            </p>
          )}
        </div>
      </Workspace>
      {!selected && (
        <div className="controls between">
          <span className="hint">
            {rows?.slice(1).some((r) => !r.changes.length)
              ? "Change at least one field in each variant."
              : "Saving confirms these inputs as a new version."}
          </span>
          <button
            className="primary"
            disabled={
              !dirty || !rows || rows.slice(1).some((r) => !r.changes.length)
            }
            onClick={save}
          >
            <Save aria-hidden /> Save comparison
          </button>
        </div>
      )}
    </section>
  );
}
