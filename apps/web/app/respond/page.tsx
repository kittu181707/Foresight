"use client";
import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  DriftGridBackdrop,
  LiftCard,
  MotionShell,
  ShimmerBar,
  StatusPill,
} from "../motion-ui";

type View = {
  behavior?: string;
  rival?: boolean;
  eligibility?: string;
  offer?: string;
  price?: string;
  submitted?: boolean;
};

async function send(action: string, body?: object): Promise<View> {
  const invitation = window.location.hash.slice(1);
  if (!invitation)
    throw new Error("Open the full invitation link to continue.");
  const response = await fetch("/api/blind/" + action, {
    method: "POST",
    cache: "no-store",
    headers: {
      "X-Foresight": "workspace",
      "X-Invitation": invitation,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value)
    throw new Error(value?.detail || "Unable to reach this study.");
  return value;
}

export default function Respond() {
  const [view, show] = useState<View>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [choice, choose] = useState("");
  const [understood, explain] = useState("");
  const [unclear, ask] = useState("");

  useEffect(() => {
    let active = true;
    function reset() {
      window.location.reload();
    }
    window.addEventListener("hashchange", reset);
    send("info").then(
      (v) => {
        if (active) show(v);
      },
      (e) => {
        if (active) fail(e.message);
      },
    );
    return () => {
      active = false;
      window.removeEventListener("hashchange", reset);
    };
  }, []);

  async function act(action: string, body?: object) {
    wait(true);
    fail("");
    try {
      show(await send(action, body));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

  const positiveLabel =
    view?.behavior && view.behavior !== "purchase"
      ? (
          {
            adoption: "Start using it",
            referral: "Recommend it",
            retention: "Continue using it",
            reactivation: "Return to using it",
          } as Record<string, string>
        )[view.behavior] || "Buy this offer"
      : "Buy this offer";

  const choiceOptions = [
    {
      value: view?.behavior && view.behavior !== "purchase" ? "accept" : "buy",
      label: positiveLabel,
      sub: "I would take this offer as described.",
      icon: ShoppingBag,
      tone: "emerald",
    },
    {
      value: "defer",
      label: "Decide later",
      sub: "I need more time or information first.",
      icon: Clock,
      tone: "amber",
    },
    {
      value: "competitor",
      label: view?.rival
        ? "Keep my current provider"
        : "Choose another provider",
      sub: "I prefer an alternative option.",
      icon: ArrowRightLeft,
      tone: "cobalt",
    },
    {
      value: "decline",
      label: "Decline",
      sub: "This offer is not right for me.",
      icon: XCircle,
      tone: "rose",
    },
    {
      value: "uncertain",
      label: "I’m unsure",
      sub: "Hard to say without seeing more.",
      icon: HelpCircle,
      tone: "slate",
    },
  ] as const;

  const toneStyle: Record<
    string,
    { bg: string; border: string; ink: string; badge: string }
  > = {
    emerald: {
      bg: "var(--emerald-wash)",
      border: "var(--emerald-line)",
      ink: "var(--emerald-ink)",
      badge: "#10b981",
    },
    amber: {
      bg: "var(--amber-wash)",
      border: "var(--amber-line)",
      ink: "var(--amber-ink)",
      badge: "#f59e0b",
    },
    cobalt: {
      bg: "var(--accent-wash)",
      border: "var(--accent-line)",
      ink: "var(--accent-ink)",
      badge: "#2563eb",
    },
    rose: {
      bg: "var(--rose-wash)",
      border: "var(--rose-line)",
      ink: "var(--rose-ink)",
      badge: "#f43f5e",
    },
    slate: {
      bg: "var(--slate-wash)",
      border: "var(--line-strong)",
      ink: "var(--ink)",
      badge: "#64748b",
    },
  };

  return (
    <MotionShell>
      <DriftGridBackdrop>
        <main
          className="respond"
          style={{
            minHeight: "100vh",
            maxWidth: 680,
            margin: "0 auto",
            padding: "clamp(20px, 5vw, 48px) 16px 56px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <header className="fs-between fs-wrap" style={{ gap: 10 }}>
            <div className="fs-row" style={{ gap: 10 }}>
              <span
                className="fs-brand-mark"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: "var(--accent-grad)",
                  color: "#fff",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "var(--shadow-primary)",
                }}
                aria-hidden="true"
              >
                <Sparkles size={17} />
              </span>
              <div>
                <div
                  style={{
                    fontWeight: 720,
                    fontSize: 15,
                    letterSpacing: "-0.02em",
                    color: "var(--ink)",
                  }}
                >
                  Foresight
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: "var(--muted)",
                  }}
                >
                  Customer Research
                </div>
              </div>
            </div>
            <StatusPill tone="positive" icon={<ShieldCheck size={13} />}>
              Independent study
            </StatusPill>
          </header>

          <LiftCard
            accent={
              view?.submitted
                ? "emerald"
                : view?.offer
                  ? "cobalt"
                  : view?.eligibility
                    ? "violet"
                    : "slate"
            }
            padding="lg"
          >
            <div className="fs-stack" style={{ gap: 18 }}>
              {error && (
                <div role="alert" className="fs-callout" data-tone="rose">
                  <span>{error}</span>
                </div>
              )}

              {!view && !error && (
                <div className="fs-stack" style={{ gap: 12 }}>
                  <p className="hint" style={{ margin: 0, fontWeight: 560 }}>
                    Opening invitation…
                  </p>
                  <ShimmerBar height={20} width="60%" />
                  <ShimmerBar height={14} />
                  <ShimmerBar height={14} width="85%" />
                  <ShimmerBar height={42} />
                </div>
              )}

              {view?.submitted ? (
                <div
                  className="fs-stack"
                  style={{
                    gap: 14,
                    alignItems: "center",
                    textAlign: "center",
                    padding: "16px 8px",
                  }}
                >
                  <span
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: "50%",
                      background: "var(--emerald-wash)",
                      border: "1px solid var(--emerald-line)",
                      color: "var(--emerald)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                    aria-hidden="true"
                  >
                    <CheckCircle2 size={30} />
                  </span>
                  <StatusPill tone="positive" dot>
                    Response recorded
                  </StatusPill>
                  <h1 className="fs-page-title" style={{ margin: 0 }}>
                    Thank you
                  </h1>
                  <p
                    className="fs-page-sub"
                    style={{ maxWidth: "42ch", margin: 0 }}
                  >
                    Your response has been recorded. You can close this page.
                  </p>
                </div>
              ) : view?.eligibility ? (
                <div className="fs-stack" style={{ gap: 18 }}>
                  <div className="fs-stack" style={{ gap: 8 }}>
                    <StatusPill tone="violet">Step 1 of 2 · Eligibility</StatusPill>
                    <h1 className="fs-page-title" style={{ margin: 0 }}>
                      Review one offer
                    </h1>
                    <p className="fs-page-sub" style={{ margin: 0 }}>
                      Who can take part
                    </p>
                  </div>

                  <div
                    className="fs-card-flat"
                    style={{
                      background: "linear-gradient(155deg, #f5f3ff 0%, #eff6ff 100%)",
                      borderColor: "var(--accent-line)",
                      padding: "16px 18px",
                      fontSize: 15,
                      lineHeight: 1.55,
                      color: "var(--ink)",
                    }}
                  >
                    {view.eligibility}
                  </div>

                  <div className="fs-grid fs-grid-3" style={{ gap: 10 }}>
                    {[
                      {
                        icon: ShieldCheck,
                        title: "Voluntary",
                        sub: "Leave anytime before submitting",
                        tone: "emerald",
                      },
                      {
                        icon: Clock,
                        title: "3 questions",
                        sub: "About 2 minutes total",
                        tone: "cobalt",
                      },
                      {
                        icon: Lock,
                        title: "No payment",
                        sub: "Research only — no purchase",
                        tone: "violet",
                      },
                    ].map(({ icon: Icon, title, sub, tone }) => (
                      <div
                        key={title}
                        className="fs-card-flat"
                        style={{ padding: "12px 13px", gap: 4, display: "flex", flexDirection: "column" }}
                      >
                        <StatusPill
                          tone={tone === "emerald" ? "positive" : (tone as "cobalt" | "violet")}
                        >
                          <Icon size={13} /> {title}
                        </StatusPill>
                        <span className="hint" style={{ margin: "2px 0 0", fontSize: 12 }}>
                          {sub}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="fs-stack" style={{ gap: 8, fontSize: 13.5, color: "var(--ink-2)" }}>
                    <p style={{ margin: 0 }}>
                      Participation is voluntary. You’ll see one offer and
                      answer three questions. There is no purchase or payment.
                    </p>
                    <p style={{ margin: 0 }}>
                      A browser cookie keeps your assignment fixed. The
                      organizer can see your choice and comments and export
                      study results. Records remain until the project is
                      deleted. Leave out identifying or sensitive details.
                    </p>
                    <p style={{ margin: 0, color: "var(--muted)" }}>
                      You can leave before submitting. Your assignment will
                      count as unanswered.
                    </p>
                  </div>

                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => act("consent")}
                    style={{ width: "100%", minHeight: 46, fontSize: 14.5 }}
                  >
                    I’m eligible and agree to take part
                  </button>
                </div>
              ) : view?.offer ? (
                <form
                  className="fs-stack"
                  style={{ gap: 20 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act("answer", { choice, understood, unclear });
                  }}
                >
                  <div className="fs-stack" style={{ gap: 8 }}>
                    <StatusPill tone="cobalt">Step 2 of 2 · Your reaction</StatusPill>
                    <h1 className="fs-page-title" style={{ margin: 0 }}>
                      Consider this offer
                    </h1>
                  </div>

                  <div
                    className="fs-proposal-card"
                    style={{ padding: "18px 20px", gap: 10 }}
                  >
                    <span className="fs-kicker">Assigned Offer</span>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 15,
                        lineHeight: 1.55,
                        color: "var(--ink)",
                      }}
                    >
                      {view.offer}
                    </p>
                    <div
                      style={{
                        marginTop: 6,
                        paddingTop: 12,
                        borderTop: "1px solid #c7d2fe",
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="fs-kpi-label">Price</span>
                      <h2
                        className="fs-kpi-value"
                        style={{ margin: 0, fontSize: 28, color: "var(--accent-ink)" }}
                      >
                        {view.price}
                      </h2>
                    </div>
                  </div>

                  <fieldset
                    disabled={busy}
                    style={{ border: 0, padding: 0, margin: 0 }}
                    className="fs-stack"
                  >
                    <div className="fs-stack" style={{ gap: 6 }}>
                      <label htmlFor="respond-understood" style={{ margin: 0 }}>
                        What do you understand is included?
                      </label>
                      <textarea
                        id="respond-understood"
                        required
                        maxLength={400}
                        placeholder="Summarize the key terms in your own words…"
                        value={understood}
                        onChange={(e) => explain(e.target.value)}
                      />
                      <span
                        className="hint fs-tabular"
                        style={{ margin: 0, textAlign: "right", fontSize: 11.5 }}
                      >
                        {understood.length} / 400
                      </span>
                    </div>

                    <div className="fs-stack" style={{ gap: 10 }}>
                      <span
                        id="respond-choice-label"
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          color: "var(--ink)",
                        }}
                      >
                        What would you do?
                      </span>
                      <div
                        role="radiogroup"
                        aria-labelledby="respond-choice-label"
                        className="fs-stack"
                        style={{ gap: 8 }}
                      >
                        {choiceOptions.map((opt) => {
                          const selected = choice === opt.value;
                          const Icon = opt.icon;
                          const st = toneStyle[opt.tone];
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => choose(opt.value)}
                              style={{
                                width: "100%",
                                textAlign: "left",
                                padding: "13px 15px",
                                borderRadius: 12,
                                border: `1.5px solid ${selected ? st.badge : "var(--line)"}`,
                                background: selected ? st.bg : "var(--surface)",
                                boxShadow: selected
                                  ? `0 0 0 3px ${st.border}`
                                  : "var(--shadow-xs)",
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                cursor: "pointer",
                                transition:
                                  "border-color 0.14s, background 0.14s, box-shadow 0.14s",
                              }}
                            >
                              <span
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: 10,
                                  background: selected ? st.badge : st.bg,
                                  color: selected ? "#fff" : st.ink,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                                aria-hidden="true"
                              >
                                <Icon size={17} />
                              </span>
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <strong
                                  style={{
                                    display: "block",
                                    fontSize: 14,
                                    color: "var(--ink)",
                                  }}
                                >
                                  {opt.label}
                                </strong>
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: 12.5,
                                    color: "var(--muted)",
                                    marginTop: 1,
                                  }}
                                >
                                  {opt.sub}
                                </span>
                              </span>
                              <span
                                style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: "50%",
                                  border: selected
                                    ? `2px solid ${st.badge}`
                                    : "2px solid var(--line-strong)",
                                  background: selected ? st.badge : "#fff",
                                  color: "#fff",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                                aria-hidden="true"
                              >
                                {selected ? <Check size={13} strokeWidth={3} /> : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="fs-stack" style={{ gap: 6 }}>
                      <label htmlFor="respond-unclear" style={{ margin: 0 }}>
                        What feels unclear or might stop you? Write “none” if
                        nothing comes to mind.
                      </label>
                      <textarea
                        id="respond-unclear"
                        required
                        maxLength={400}
                        placeholder="Share any hesitation, missing detail, or objection…"
                        value={unclear}
                        onChange={(e) => ask(e.target.value)}
                      />
                      <span
                        className="hint fs-tabular"
                        style={{ margin: 0, textAlign: "right", fontSize: 11.5 }}
                      >
                        {unclear.length} / 400
                      </span>
                    </div>

                    <button
                      disabled={!choice || !understood.trim() || !unclear.trim()}
                      className="primary"
                      style={{ width: "100%", minHeight: 46, fontSize: 14.5 }}
                    >
                      {busy ? "Submitting…" : "Submit response"}
                    </button>
                  </fieldset>
                </form>
              ) : null}
            </div>
          </LiftCard>

          <footer
            className="hint"
            style={{ textAlign: "center", fontSize: 12, margin: 0 }}
          >
            Powered by Foresight · No personal payment or account required
          </footer>
        </main>
      </DriftGridBackdrop>
    </MotionShell>
  );
}
