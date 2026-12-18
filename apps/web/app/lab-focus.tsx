import { createContext, useContext, useState } from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import type { Study } from "./lab";

const titles = {
  CompetitorMap: "Competing prices",
  ScenarioTimeline: "Purchase paths",
  SensitivityPlot: "Minimum viable prices",
} as const;
type Kind = keyof typeof titles;
const kinds = Object.keys(titles) as Kind[];
const layout = z
  .array(z.enum(kinds))
  .min(1)
  .max(3)
  .refine((a) => new Set(a).size === a.length);
type Props = { lab: Study; names: string[] };
const Context = createContext<(Props & { arm: number }) | null>(null);

function Highlight({ kind }: { kind: Kind }) {
  const { lab, arm, names } = useContext(Context)!;
  const { settings, simulation, currency, search } = lab.data;
  const price = simulation.arms[arm].offer.price;
  const rows = search?.rows.filter((r) => r.arm === arm) ?? [];
  const max = Math.max(...rows.map((r) => Number(r.minimum)), Number(price), 1);
  const end = lab.timeline.find(
    (t) => t.path === "rival" && t.round === settings.rounds,
  );
  return (
    <article className="labNote">
      <strong>{titles[kind]}</strong>
      {kind === "CompetitorMap" && settings.rival && end && (
        <>
          <p>
            {names[arm]} · {currency} {price}
          </p>
          <p>
            {settings.rival.name} · {currency} {settings.rival.price} →{" "}
            {end.arms[arm].rival}
          </p>
          <small>Hypothetical response · {settings.rival.reaction}</small>
        </>
      )}
      {kind === "ScenarioTimeline" &&
        lab.timeline
          .filter((t) => t.round > 1 || t.path === "control")
          .map((t) => {
            const share = t.arms[arm].share;
            return (
              <p key={t.path + t.round}>
                {t.path} · R{t.round} ·{" "}
                {share === null ? "Incomplete" : share + "%"}
                {share !== null && (
                  <meter
                    aria-label={t.path + " round " + t.round}
                    value={share}
                    max={100}
                  />
                )}
              </p>
            );
          })}
      {kind === "SensitivityPlot" &&
        rows.map((r) => (
          <p key={r.units}>
            {r.units} sales ·{" "}
            {r.minimum ? currency + " " + r.minimum : r.status}
            {r.minimum && (
              <meter
                aria-label={"Minimum price for " + r.units + " sales"}
                value={Number(r.minimum)}
                max={max}
              />
            )}
          </p>
        ))}
    </article>
  );
}
const blocks = kinds.map((kind) =>
  defineComponent({
    name: kind,
    description: titles[kind],
    props: z.object({ source: z.literal("study") }),
    component: () => <Highlight kind={kind} />,
  }),
);
const root = defineComponent({
  name: "Study",
  description: "Review evidence for the selected offer",
  props: z.object({
    children: z
      .array(z.union(blocks.map((b) => b.ref)))
      .min(1)
      .max(3),
  }),
  component: ({ props, renderNode }) => (
    <div className="agentFindings">{renderNode(props.children)}</div>
  ),
});
const library = createLibrary({ root: "Study", components: [root, ...blocks] });
export default function Focus({ lab, names }: Props) {
  const [arm, pick] = useState(0);
  const [failed, fail] = useState(false);
  const selected = layout.safeParse(lab.data.reports.Strategy?.focus);
  if (failed || !selected.success) return null;
  const program = [
    "root = Study([" + selected.data.map((_, i) => "p" + i).join(", ") + "])",
    ...selected.data.map((name, i) => "p" + i + " = " + name + '("study")'),
  ].join("\n");
  return (
    <section>
      <div className="between">
        <h3>Strategy highlights · OpenUI Lang</h3>
        <select
          aria-label="Offer for highlights"
          value={arm}
          onChange={(e) => pick(Number(e.target.value))}
        >
          {names.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <Context.Provider value={{ lab, names, arm }}>
        <Renderer
          response={program}
          library={library}
          isStreaming={false}
          onError={(errors) => {
            if (errors.length) fail(true);
          }}
        />
      </Context.Provider>
    </section>
  );
}
