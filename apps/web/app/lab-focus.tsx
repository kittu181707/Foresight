import { createContext, useContext, useState } from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import { Sparkles, Swords, Target, TrendingUp } from "lucide-react";
import type { Study } from "./lab";
import { LiftCard, MiniMeter, StatusPill } from "./motion-ui";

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
const Context = createContext<(Props & { arm: number; cols: number }) | null>(
  null,
);

const cardMeta: Record<
  Kind,
  { accent: "violet" | "cobalt" | "emerald"; tone: "violet" | "cobalt" | "positive"; icon: typeof Swords }
> = {
  CompetitorMap: { accent: "violet", tone: "violet", icon: Swords },
  ScenarioTimeline: { accent: "cobalt", tone: "cobalt", icon: TrendingUp },
  SensitivityPlot: { accent: "emerald", tone: "positive", icon: Target },
};

function Highlight({ kind }: { kind: Kind }) {
  const { lab, arm, names } = useContext(Context)!;
  const { settings, simulation, currency, search } = lab.data;
  const price = simulation.arms[arm].offer.price;
  const rows = search?.rows.filter((r) => r.arm === arm) ?? [];
  const max = Math.max(...rows.map((r) => Number(r.minimum)), Number(price), 1);
  const end = lab.timeline.find(
    (t) => t.path === "rival" && t.round === settings.rounds,
  );
  const meta = cardMeta[kind];
  const Icon = meta.icon;
  return (
    <LiftCard accent={meta.accent} padding="md">
      <div className="fs-card-head" style={{ marginBottom: 12 }}>
        <div className="fs-row" style={{ gap: 8 }}>
          <span
            className="fs-pill"
            data-tone={meta.tone}
            style={{ padding: 6, borderRadius: 9 }}
            aria-hidden="true"
          >
            <Icon size={14} />
          </span>
          <strong style={{ fontSize: 14.5, color: "var(--ink)" }}>
            {titles[kind]}
          </strong>
        </div>
        <StatusPill tone={meta.tone}>OpenUI</StatusPill>
      </div>

      <div className="fs-stack" style={{ gap: 10 }}>
        {kind === "CompetitorMap" && settings.rival && end ? (
          <>
            <div className="fs-card-flat">
              <span className="fs-kpi-label">{names[arm]}</span>
              <strong className="fs-kpi-value" style={{ fontSize: 22 }}>
                {currency} {price}
              </strong>
            </div>
            <div className="fs-card-flat" style={{ borderColor: "var(--violet-line)" }}>
              <span className="fs-kpi-label">{settings.rival.name}</span>
              <div className="fs-row fs-wrap" style={{ gap: 6, marginTop: 4 }}>
                <strong style={{ fontSize: 15, color: "var(--ink)" }}>
                  {currency} {settings.rival.price} → {end.arms[arm].rival}
                </strong>
                <StatusPill tone="violet">{settings.rival.reaction}</StatusPill>
              </div>
              <span className="hint" style={{ margin: "4px 0 0", display: "block", fontSize: 11.5 }}>
                Hypothetical response · {settings.rival.reaction}
              </span>
            </div>
          </>
        ) : kind === "CompetitorMap" ? (
          <p className="hint" style={{ margin: 0 }}>
            No rival scenario configured for this study.
          </p>
        ) : null}

        {kind === "ScenarioTimeline" &&
          lab.timeline
            .filter((t) => t.round > 1 || t.path === "control")
            .map((t) => {
              const share = t.arms[arm].share;
              return (
                <div key={t.path + t.round} className="fs-stack" style={{ gap: 5 }}>
                  <div className="fs-between" style={{ fontSize: 13 }}>
                    <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                      {t.path} · R{t.round}
                    </span>
                    <span className="fs-tabular" style={{ fontWeight: 640 }}>
                      {share === null ? "Incomplete" : share + "%"}
                    </span>
                  </div>
                  {share !== null ? (
                    <MiniMeter
                      value={share}
                      max={100}
                      tone={t.path === "control" ? "neutral" : "cobalt"}
                      height={7}
                      ariaLabel={t.path + " round " + t.round}
                    />
                  ) : null}
                </div>
              );
            })}

        {kind === "SensitivityPlot" &&
          (rows.length ? (
            rows.map((r) => (
              <div key={r.units} className="fs-stack" style={{ gap: 5 }}>
                <div className="fs-between" style={{ fontSize: 13 }}>
                  <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                    {r.units.toLocaleString()} sales
                  </span>
                  <span className="fs-tabular" style={{ fontWeight: 640 }}>
                    {r.minimum ? currency + " " + r.minimum : r.status}
                  </span>
                </div>
                {r.minimum ? (
                  <MiniMeter
                    value={Number(r.minimum)}
                    max={max}
                    tone="positive"
                    height={7}
                    ariaLabel={"Minimum price for " + r.units + " sales"}
                  />
                ) : null}
              </div>
            ))
          ) : (
            <p className="hint" style={{ margin: 0 }}>
              No price grid evaluated for this offer.
            </p>
          ))}
      </div>
    </LiftCard>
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
  component: ({ props, renderNode }) => {
    const ctx = useContext(Context);
    const colClass =
      ctx?.cols === 3
        ? "fs-grid fs-grid-3"
        : ctx?.cols === 2
          ? "fs-grid fs-grid-2"
          : "fs-stack";
    return <div className={colClass}>{renderNode(props.children)}</div>;
  },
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
    <section className="fs-stack" style={{ gap: 12 }}>
      <div className="fs-section-head" style={{ marginBottom: 0 }}>
        <div className="fs-row" style={{ gap: 8 }}>
          <Sparkles size={16} color="var(--accent)" aria-hidden="true" />
          <h3 style={{ margin: 0, fontSize: 15.5 }}>
            Strategy highlights · OpenUI Lang
          </h3>
        </div>
        <select
          aria-label="Offer for highlights"
          value={arm}
          onChange={(e) => pick(Number(e.target.value))}
          style={{ width: "auto", minWidth: 160, margin: 0 }}
        >
          {names.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <Context.Provider
        value={{ lab, names, arm, cols: selected.data.length }}
      >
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
