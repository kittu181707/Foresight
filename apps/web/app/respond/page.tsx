"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Link2Off,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCheck,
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

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: "Anonymous",
    sub: "No personal details needed",
    tint: "fs-tint-emerald",
    tone: "positive" as const,
  },
  {
    icon: UserCheck,
    title: "No account needed",
    sub: "Open link and respond directly",
    tint: "fs-tint-cobalt",
    tone: "cobalt" as const,
  },
  {
    icon: Clock,
    title: "2-minute check",
    sub: "One offer, three short questions",
    tint: "fs-tint-violet",
    tone: "violet" as const,
  },
] as const;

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

  const cardAccent = view?.submitted
    ? "emerald"
    : view?.offer
      ? "cobalt"
      : view?.eligibility
        ? "violet"
        : error
          ? "rose"
          : "cobalt";

  return (
    <MotionShell>
      <DriftGridBackdrop>
        <main
          className="respond"
          style={{
            minHeight: "100vh",
            maxWidth: 700,
            margin: "0 auto",
            padding: "clamp(24px, 6vw, 56px) 16px 56px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 20,
          }}
        >
          <header className="fs-between fs-wrap" style={{ gap: 10 }}>
            <div className="fs-row" style={{ gap: 10 }}>
              <span
                className="fs-icon-tile"
                data-tone="cobalt"
                aria-hidden="true"
                style={{ width: 38, height: 38, borderRadius: 11 }}
              >
                <Sparkles size={18} />
              </span>
              <div>
                <div
                  style={{
                    fontWeight: 740,
                    fontSize: 15.5,
                    letterSpacing: "-0.02em",
                    color: "var(--ink)",
                  }}
                >
                  Foresight
                </div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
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

          <div className="fs-preview-frame">
            <LiftCard accent={cardAccent} padding="lg">
              <div className="fs-stack" style={{ gap: 20 }}>
                {view && error && (
                  <div
                    role="alert"
                    className="fs-tint-rose"
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      color: "var(--rose-ink)",
                      fontSize: 13.5,
                      fontWeight: 560,
                    }}
                  >
                    <Link2Off size={16} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                  </div>
                )}

                {!view && !error && (
                  <div
                    className="fs-stack"
                    style={{
                      gap: 14,
                      alignItems: "center",
                      textAlign: "center",
                      padding: "12px 4px",
                    }}
                  >
                    <span
                      className="fs-icon-tile"
                      data-tone="cobalt"
                      aria-hidden="true"
                    >
                      <ShieldCheck size={20} />
                    </span>
                    <div className="fs-stack" style={{ gap: 6, width: "100%" }}>
                      <p className="hint" style={{ margin: 0, fontWeight: 600 }}>
                        Opening invitation…
                      </p>
                      <ShimmerBar height={18} width="58%" />
                      <ShimmerBar height={13} />
                      <ShimmerBar height={13} width="82%" />
                    </div>
                  </div>
                )}

                {!view && error && (
                  <div
                    className="fs-stack"
                    style={{
                      gap: 18,
                      alignItems: "center",
                      textAlign: "center",
                      padding: "10px 4px",
                    }}
                  >
                    <span
                      className="fs-icon-tile"
                      data-tone="rose"
                      style={{ width: 52, height: 52, borderRadius: 16 }}
                      aria-hidden="true"
                    >
                      <Link2Off size={24} />
                    </span>

                    <div className="fs-stack" style={{ gap: 8, alignItems: "center" }}>
                      <StatusPill tone="rose" dot>
                        Invitation required
                      </StatusPill>
                      <h1 className="fs-page-title" style={{ margin: 0 }}>
                        Open your <span className="fs-gradient-text">study link</span>
                      </h1>
                      <p
                        className="fs-page-sub"
                        style={{ margin: 0, maxWidth: "46ch" }}
                      >
                        Blind survey links include a private token after{" "}
                        <code>#</code> so each response stays anonymous and
                        balanced across offers.
                      </p>
                    </div>

                    <div
                      role="alert"
                      className="fs-tint-rose"
                      style={{
                        width: "100%",
                        padding: "13px 16px",
                        borderRadius: 12,
                        color: "var(--rose-ink)",
                        fontSize: 13.5,
                        fontWeight: 600,
                      }}
                    >
                      {error}
                    </div>

                    <div
                      className="fs-grid fs-grid-3"
                      style={{ gap: 10, width: "100%", textAlign: "left" }}
                    >
                      {TRUST_ITEMS.map(({ icon: Icon, title, sub, tint, tone }) => (
                        <div
                          key={title}
                          className={tint}
                          style={{
                            padding: "12px 13px",
                            borderRadius: 12,
                            display: "flex",
                            flexDirection: "column",
                            gap: 5,
                            height: "100%",
                          }}
                        >
                          <StatusPill tone={tone}>
                            <Icon size={12} /> {title}
                          </StatusPill>
                          <span
                            className="hint"
                            style={{ margin: 0, fontSize: 12 }}
                          >
                            {sub}
                          </span>
                        </div>
                      ))}
                    </div>

                    <Link
                      href="/"
                      className="primary fs-btn"
                      style={{
                        width: "100%",
                        minHeight: 46,
                        textDecoration: "none",
                        fontSize: 14.5,
                      }}
                    >
                      Open Foresight <ArrowRight size={16} />
                    </Link>
                  </div>
                )}

                {view?.submitted ? (
                  <div
                    className="fs-stack"
                    style={{
                      gap: 18,
                      alignItems: "center",
                      textAlign: "center",
                      padding: "14px 4px",
                    }}
                  >
                    <span
                      className="fs-icon-tile"
                      data-tone="emerald"
                      style={{ width: 56, height: 56, borderRadius: 18 }}
                      aria-hidden="true"
                    >
                      <CheckCircle2 size={28} />
                    </span>
                    <div className="fs-stack" style={{ gap: 8, alignItems: "center" }}>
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

                    <div
                      className="fs-grid fs-grid-3"
                      style={{ gap: 10, width: "100%", textAlign: "left" }}
                    >
                      {TRUST_ITEMS.map(({ icon: Icon, title, sub, tint, tone }) => (
                        <div
                          key={title}
                          className={tint}
                          style={{
                            padding: "12px 13px",
                            borderRadius: 12,
                            display: "flex",
                            flexDirection: "column",
                            gap: 5,
                          }}
                        >
                          <StatusPill tone={tone}>
                            <Icon size={12} /> {title}
                          </StatusPill>
                          <span
                            className="hint"
                            style={{ margin: 0, fontSize: 12 }}
                          >
                            {sub}
                          </span>
                        </div>
                      ))}
                    </div>

                    <Link
                      href="/"
                      className="secondary fs-btn"
                      style={{
                        width: "100%",
                        minHeight: 44,
                        textDecoration: "none",
                      }}
                    >
                      Open Foresight <ArrowRight size={15} />
                    </Link>
                  </div>
                ) : view?.eligibility ? (
                  <div className="fs-stack" style={{ gap: 18 }}>
                    <div className="fs-row" style={{ gap: 14, alignItems: "center" }}>
                      <span
                        className="fs-icon-tile"
                        data-tone="violet"
                        style={{ width: 46, height: 46, borderRadius: 14 }}
                        aria-hidden="true"
                      >
                        <ShieldCheck size={22} />
                      </span>
                      <div className="fs-stack" style={{ gap: 4 }}>
                        <StatusPill tone="violet">
                          Step 1 of 2 · Eligibility
                        </StatusPill>
                        <h1 className="fs-page-title" style={{ margin: 0 }}>
                          Review one offer
                        </h1>
                      </div>
                    </div>

                    <div
                      className="fs-tint-violet"
                      style={{
                        borderRadius: 12,
                        padding: "16px 18px",
                        fontSize: 15,
                        lineHeight: 1.55,
                        color: "var(--ink)",
                      }}
                    >
                      <span
                        className="fs-kicker"
                        style={{
                          display: "block",
                          marginBottom: 6,
                          color: "var(--violet-ink)",
                        }}
                      >
                        Who can take part
                      </span>
                      {view.eligibility}
                    </div>

                    <div className="fs-grid fs-grid-3" style={{ gap: 10 }}>
                      {TRUST_ITEMS.map(({ icon: Icon, title, sub, tint, tone }) => (
                        <div
                          key={title}
                          className={tint}
                          style={{
                            padding: "12px 13px",
                            borderRadius: 12,
                            display: "flex",
                            flexDirection: "column",
                            gap: 5,
                            height: "100%",
                          }}
                        >
                          <StatusPill tone={tone}>
                            <Icon size={12} /> {title}
                          </StatusPill>
                          <span
                            className="hint"
                            style={{ margin: 0, fontSize: 12 }}
                          >
                            {sub}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div
                      className="fs-card-flat fs-stack"
                      style={{ gap: 8, fontSize: 13, color: "var(--ink-2)" }}
                    >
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
                        <Lock
                          size={12}
                          style={{
                            display: "inline",
                            verticalAlign: "-1px",
                            marginRight: 5,
                          }}
                          aria-hidden="true"
                        />
                        You can leave before submitting. Your assignment will
                        count as unanswered.
                      </p>
                    </div>

                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => act("consent")}
                      style={{ width: "100%", minHeight: 48, fontSize: 14.5 }}
                    >
                      I’m eligible and agree to take part
                      <ArrowRight size={16} />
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
                    <div className="fs-row" style={{ gap: 14, alignItems: "center" }}>
                      <span
                        className="fs-icon-tile"
                        data-tone="cobalt"
                        style={{ width: 46, height: 46, borderRadius: 14 }}
                        aria-hidden="true"
                      >
                        <Sparkles size={21} />
                      </span>
                      <div className="fs-stack" style={{ gap: 4 }}>
                        <StatusPill tone="cobalt">
                          Step 2 of 2 · Your reaction
                        </StatusPill>
                        <h1 className="fs-page-title" style={{ margin: 0 }}>
                          Consider this offer
                        </h1>
                      </div>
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
                          className="fs-kpi-value fs-gradient-text"
                          style={{ margin: 0, fontSize: 30 }}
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
                          style={{
                            margin: 0,
                            textAlign: "right",
                            fontSize: 11.5,
                          }}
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
                                  {selected ? (
                                    <Check size={13} strokeWidth={3} />
                                  ) : null}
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
                          style={{
                            margin: 0,
                            textAlign: "right",
                            fontSize: 11.5,
                          }}
                        >
                          {unclear.length} / 400
                        </span>
                      </div>

                      <button
                        disabled={
                          !choice || !understood.trim() || !unclear.trim()
                        }
                        className="primary"
                        style={{ width: "100%", minHeight: 48, fontSize: 14.5 }}
                      >
                        {busy ? "Submitting…" : "Submit response"}
                        <ArrowRight size={16} />
                      </button>
                    </fieldset>
                  </form>
                ) : null}
              </div>
            </LiftCard>
          </div>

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
