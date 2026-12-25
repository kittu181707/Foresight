import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import { Pin, Sparkles, Table2, LayoutGrid } from "lucide-react";
import {
  catalog,
  names,
  plan,
  program,
  selection,
  withPin,
  type Panel,
} from "./catalog";
import type { Snapshot } from "./compare";

type Mode = "revenue" | "contribution";
type Data = Pick<Snapshot, "rows" | "inputs"> & {
  mode: Mode;
  pin: Panel | null;
  toggle: (name: Panel) => void;
};
const Bound = createContext<Data | null>(null);
function Card({ name }: { name: Panel }) {
  const { rows, inputs, mode, pin, toggle } = useContext(Bound)!;
  const offers = [inputs.baseline, ...inputs.variants];
  const money = (x: string | null) =>
    x === null ? "Unknown" : inputs.currency + " " + x;
  return (
    <article className="decisionCard">
      <div className="between">
        <strong>{catalog[name][0]}</strong>
        <button
          type="button"
          onClick={() => toggle(name)}
          aria-label={"Pin " + catalog[name][0]}
          aria-pressed={pin === name}
        >
          <Pin aria-hidden />
        </button>
      </div>
      {rows.map((row, i) => {
        const m = row[mode],
          offer = offers[i];
        const missing =
          m.status === "Missing cost"
            ? "Enter unit cost for the baseline and this offer."
            : offer.capacity === null
              ? "Enter capacity to check feasibility."
              : m.status;
        const duplicate = offers.findIndex(
          (o, j) =>
            j < i &&
            o.capacity === offer.capacity &&
            (o.terms || "") === (offer.terms || "") &&
            Number(o.price) === Number(offer.price) &&
            (o.cost === null || offer.cost === null
              ? o.cost === offer.cost
              : Number(o.cost) === Number(offer.cost)),
        );
        return (
          <div className="decisionLine" key={row.name}>
            <small>{row.name}</small>
            {name === "CapacityCheck" && (
              <>
                <b className="fs-tabular">
                  {m.required === null
                    ? "Unavailable"
                    : m.required.toLocaleString() + " sales"}
                </b>
                {m.required !== null && offer.capacity !== null && (
                  <meter
                    aria-label={row.name + " sales against capacity"}
                    min={0}
                    max={offer.capacity}
                    value={Math.min(offer.capacity, m.required)}
                  />
                )}
                <span
                  className={m.status === "Exceeds capacity" ? "caution" : "good"}
                >
                  {missing}
                  {offer.capacity !== null
                    ? " · Limit " + offer.capacity.toLocaleString()
                    : ""}
                </span>
                {Number(m.shortfall) > 0 && (
                  <span className="fs-tabular">Shortfall {money(m.shortfall)}</span>
                )}
              </>
            )}
            {name === "PriceFloor" && (
              <>
                <b className="fs-tabular">
                  {m.floor === null ? "Unavailable" : money(m.floor)}
                </b>
                <span className="fs-tabular">
                  {m.floor === null
                    ? missing
                    : "At " +
                      offer.capacity?.toLocaleString() +
                      " sales · Current " +
                      money(offer.price)}
                </span>
              </>
            )}
            {name === "CostBreakdown" && (
              <>
                <b className="fs-tabular">{money(row.contribution.unit)} per unit</b>
                <span className="fs-tabular">
                  Price {money(offer.price)} · Cost {money(offer.cost)}
                </span>
                <span className="fs-tabular">
                  Contribution at {inputs.units.toLocaleString()} sales ·{" "}
                  {row.contribution.at_volume === null
                    ? row.contribution.status
                    : money(row.contribution.at_volume)}
                </span>
              </>
            )}
            {name === "ChangeInspector" && (
              <>
                <b>{i === 0 ? "Reference" : row.changes.length + " changed"}</b>
                {offer.terms && <span>Terms · {offer.terms}</span>}
                {(["price", "cost", "capacity"] as const)
                  .filter((k) => !i || row.changes.includes(k))
                  .map((k) => (
                    <span key={k} className="fs-tabular">
                      {k} · {i > 0 && (inputs.baseline[k] ?? "Unknown") + " → "}
                      {offer[k] ?? "Unknown"}
                    </span>
                  ))}
              </>
            )}
            {name === "VariantGrid" && (
              <>
                <b>
                  {!i
                    ? "Control"
                    : duplicate >= 0
                      ? "Matches " + rows[duplicate].name
                      : row.changes.length === 1
                        ? "Single change"
                        : "Multiple changes"}
                </b>
                <span>{row.changes.join(" · ") || "Baseline values"}</span>
              </>
            )}
          </div>
        );
      })}
    </article>
  );
}
const components = names.map((name) =>
  defineComponent({
    name,
    description: catalog[name][1],
    props: z.object({ source: z.literal("comparison") }),
    component: () => <Card name={name} />,
  }),
);
const root = defineComponent({
  name: "Workspace",
  description: "Comparison panels",
  props: z.object({
    children: z
      .array(z.union(components.map((c) => c.ref)))
      .min(1)
      .max(3),
  }),
  component: ({ props, renderNode }) => (
    <div className="decisionGrid">{renderNode(props.children)}</div>
  ),
});
const library = createLibrary({
  components: [root, ...components],
  root: "Workspace",
});
export function Panels({
  data,
  items,
  fail,
}: {
  data: Data;
  items: Panel[];
  fail: () => void;
}) {
  return (
    <Bound.Provider value={data}>
      <Renderer
        library={library}
        response={program(items)}
        isStreaming={false}
        onError={(errors) => {
          if (errors.length) fail();
        }}
      />
    </Bound.Provider>
  );
}

type Props = {
  project: string;
  revision: number;
  version: number;
  identity: string;
  mode: Mode;
  choose: (m: Mode) => void;
  inputs: Snapshot["inputs"];
  rows?: Snapshot["rows"];
  children: React.ReactNode;
};
export default function Workspace({
  project,
  revision,
  version,
  identity,
  mode,
  choose,
  inputs,
  rows,
  children,
}: Props) {
  const storage = "foresight.layout." + project + "." + version;
  const [question, ask] = useState("");
  const [items, show] = useState<Panel[]>([]);
  const [pin, setPin] = useState<Panel | null>(null);
  const [table, setTable] = useState(true);
  const [message, notice] = useState("");
  const [busy, wait] = useState(false);
  const [loaded, load] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storage);
      if (raw) {
        const result = selection.parse(JSON.parse(raw));
        show(result.panels);
        setPin(result.pin);
        choose(result.metric);
        setTable(result.table);
      }
    } catch {
      notice("Saved view unavailable. Showing the table.");
    }
    load(true);
  }, [storage, choose]);
  useEffect(() => {
    if (loaded && items.length)
      try {
        localStorage.setItem(
          storage,
          JSON.stringify({
            catalog: 1,
            panels: items,
            pin,
            metric: mode,
            table,
          }),
        );
      } catch {
        notice("This browser could not save the view.");
      }
  }, [items, pin, mode, table, loaded, storage]);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
      wait(false);
    },
    [identity, mode],
  );
  function fallback(text: string) {
    notice(text);
    setTable(true);
  }
  async function compose() {
    if (!question.trim() || !rows || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    notice("");
    try {
      const response = await fetch("/api/layout", {
        method: "POST",
        headers: {
          "X-Foresight": "workspace",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          project,
          revision,
          version,
          question,
          metric: mode,
          previous: items,
        }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        fallback(body.detail || "Could not generate a view.");
        return;
      }
      const layout = plan.parse(body);
      show(withPin(layout.panels, pin));
      choose(layout.metric);
      setTable(false);
    } catch {
      if (!controller.signal.aborted)
        fallback("View unavailable. Your comparison is unchanged.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        wait(false);
      }
    }
  }
  return (
    <>
      <section className="composer">
        <div className="between fs-wrap">
          <strong>
            <Sparkles aria-hidden /> Ask about this comparison
          </strong>
          <span className="fs-pill" data-tone="violet">
            OpenUI Lang · {version ? "Version " + version : "Working copy"}
          </span>
        </div>
        <div className="askLine">
          <input
            aria-label="Comparison question"
            maxLength={500}
            placeholder="What do you want to check? e.g. break-even capacity or price floor"
            value={question}
            readOnly={busy}
            onChange={(e) => ask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void compose();
              }
            }}
          />
          <button
            type="button"
            className="primary"
            disabled={busy || !question.trim() || !rows}
            onClick={compose}
          >
            {busy ? "Composing…" : "Build view"}
          </button>
        </div>
        <div className="between fs-wrap">
          <select
            disabled={busy}
            aria-label="Choose panel manually"
            value=""
            onChange={(e) => {
              show(withPin([e.target.value as Panel], pin));
              setTable(false);
              notice("");
            }}
          >
            <option value="" disabled>
              Choose a panel
            </option>
            {names.map((name) => (
              <option key={name} value={name}>
                {catalog[name][0]}
              </option>
            ))}
          </select>
          {items.length > 0 && (
            <button
              type="button"
              className="secondary fs-btn-sm"
              disabled={busy}
              onClick={() => setTable(!table)}
            >
              {table ? (
                <>
                  <LayoutGrid aria-hidden /> Show panels
                </>
              ) : (
                <>
                  <Table2 aria-hidden /> Show full table
                </>
              )}
            </button>
          )}
        </div>
        {message && (
          <p role="status" className="caution">
            {message}
          </p>
        )}
      </section>
      {table || !items.length || !rows ? (
        children
      ) : (
        <>
          <div className="fs-row fs-wrap">
            <span className="hint fs-tabular">
              Planning assumptions ·{" "}
              {mode === "revenue" ? "Revenue" : "Contribution"} ·{" "}
              {inputs.currency} · {inputs.units.toLocaleString()} baseline sales
            </span>
          </div>
          <Panels
            items={items}
            data={{
              rows,
              inputs,
              mode,
              pin,
              toggle: (name) => {
                if (!busy) setPin(pin === name ? null : name);
              },
            }}
            fail={() => fallback("Layout unavailable. Showing the table.")}
          />
        </>
      )}
    </>
  );
}
