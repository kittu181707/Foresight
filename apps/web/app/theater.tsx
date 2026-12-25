"use client";

import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import {
  LiftCard,
  MiniMeter,
  MOTION_EASE,
  NumberTicker,
  ShimmerBar,
  StatusPill,
} from "./motion-ui";

const steps = [
  ["profiles", "Building customer profiles"],
  ["choices", "Simulating independent reactions"],
  ["diversity", "Checking profile diversity"],
  ["themes", "Clustering reaction themes"],
  ["diagnostic", "Writing the diagnostic report"],
  ["playbook", "Preparing the strategic playbook"],
] as const;

function stageKey(
  stage: string | undefined,
  completed: number,
  profiles: number,
) {
  if (stage === "diversity") return "diversity";
  if (stage === "themes") return "themes";
  if (stage === "diagnostic") return "diagnostic";
  if (stage === "playbook") return "playbook";
  if (completed < profiles) return "profiles";
  return "choices";
}

export default function Theater({
  stage,
  completed,
  total,
  profiles,
  company,
}: {
  stage?: string;
  completed: number;
  total: number;
  profiles: number;
  company?: string;
}) {
  const reduced = useReducedMotion();
  const current = stageKey(stage, completed, profiles);
  const index = steps.findIndex(([key]) => key === current);
  const safeTotal = Math.max(total, 1);

  return (
    <LiftCard accent="cobalt" padding="md" className="theater">
      <section aria-live="polite" className="fs-stack" style={{ gap: 14 }}>
        <div className="fs-between fs-wrap" style={{ gap: 10 }}>
          <div>
            <span className="fs-kicker">Live simulation</span>
            <h2 style={{ margin: "3px 0 0", fontSize: 20 }}>
              {company ? "Testing " + company : "Running the market"}
            </h2>
            <p className="hint" style={{ margin: "4px 0 0" }}>
              Each profile reacts on its own. Foresight then computes the
              indicators from those recorded choices.
            </p>
          </div>
          <StatusPill tone="cobalt" dot>
            Step {Math.max(1, index + 1)} of {steps.length}
          </StatusPill>
        </div>

        <ShimmerBar height={6} label={steps[index]?.[1] || "Running simulation"} />

        <ol
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {steps.map(([key, label], i) => {
            const state = i < index ? "done" : i === index ? "active" : "wait";
            return (
              <m.li
                key={key}
                data-state={state}
                initial={reduced ? false : { opacity: 0.7, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, ease: MOTION_EASE }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "10px 13px",
                  borderRadius: 10,
                  border:
                    state === "done"
                      ? "1px solid var(--emerald-line)"
                      : state === "active"
                        ? "1px solid var(--accent-line)"
                        : "1px solid var(--line)",
                  background:
                    state === "done"
                      ? "var(--emerald-wash)"
                      : state === "active"
                        ? "linear-gradient(135deg, #eff6ff 0%, #f5f3ff 100%)"
                        : "var(--surface-subtle)",
                }}
              >
                <span className="fs-row" style={{ gap: 9 }}>
                  {state === "done" ? (
                    <CheckCircle2
                      size={16}
                      color="var(--emerald)"
                      aria-hidden="true"
                    />
                  ) : state === "active" ? (
                    <Loader2
                      size={16}
                      color="var(--accent)"
                      className="spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      size={16}
                      color="var(--muted-2)"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: state === "active" ? 680 : 560,
                      color:
                        state === "wait" ? "var(--muted)" : "var(--ink)",
                    }}
                  >
                    {label}
                  </span>
                </span>
                <StatusPill
                  tone={
                    state === "done"
                      ? "positive"
                      : state === "active"
                        ? "cobalt"
                        : "neutral"
                  }
                >
                  {state === "done"
                    ? "Done"
                    : state === "active"
                      ? "In progress"
                      : "Waiting"}
                </StatusPill>
              </m.li>
            );
          })}
        </ol>

        <div className="fs-stack" style={{ gap: 6 }}>
          <MiniMeter
            value={completed}
            max={safeTotal}
            tone="cobalt"
            height={8}
            ariaLabel="Simulation progress"
          />
          <div className="fs-between" style={{ fontSize: 12.5 }}>
            <span className="launchHint" style={{ margin: 0, color: "var(--muted)" }}>
              <strong style={{ color: "var(--ink)" }}>
                <NumberTicker value={completed} />
              </strong>{" "}
              of {total.toLocaleString()} recorded steps
            </span>
            <span className="fs-tabular" style={{ fontWeight: 640, color: "var(--accent-ink)" }}>
              {Math.round((completed / safeTotal) * 100)}%
            </span>
          </div>
        </div>
      </section>
    </LiftCard>
  );
}
