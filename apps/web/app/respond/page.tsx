"use client";
import { useEffect, useState } from "react";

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
  return (
    <main className="respond">
      <small>FORESIGHT · CUSTOMER RESEARCH</small>
      <section className="card panel">
        {error && (
          <p role="alert" className="caution">
            {error}
          </p>
        )}
        {!view && !error && <p>Opening invitation…</p>}
        {view?.submitted ? (
          <>
            <h1>Thank you</h1>
            <p>Your response has been recorded. You can close this page.</p>
          </>
        ) : view?.eligibility ? (
          <>
            <h1>Review one offer</h1>
            <p>Who can take part</p>
            <blockquote>{view.eligibility}</blockquote>
            <p>
              Participation is voluntary. You’ll see one offer and answer three
              questions. There is no purchase or payment.
            </p>
            <p>
              A browser cookie keeps your assignment fixed. The organizer can
              see your choice and comments and export study results. Records
              remain until the project is deleted. Leave out identifying or
              sensitive details.
            </p>
            <p>
              You can leave before submitting. Your assignment will count as
              unanswered.
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => act("consent")}
            >
              I’m eligible and agree to take part
            </button>
          </>
        ) : view?.offer ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("answer", { choice, understood, unclear });
            }}
          >
            <h1>Consider this offer</h1>
            <blockquote>
              {view.offer}
              <h2>{view.price}</h2>
            </blockquote>
            <fieldset disabled={busy}>
              <label>
                What do you understand is included?
                <textarea
                  required
                  maxLength={400}
                  value={understood}
                  onChange={(e) => explain(e.target.value)}
                />
              </label>
              <label>
                What would you do?
                <select
                  required
                  value={choice}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">Choose one</option>
                  {view.behavior && view.behavior !== "purchase" ? (
                    <option value="accept">
                      {
                        (
                          {
                            adoption: "Start using it",
                            referral: "Recommend it",
                            retention: "Continue using it",
                            reactivation: "Return to using it",
                          } as Record<string, string>
                        )[view.behavior]
                      }
                    </option>
                  ) : (
                    <option value="buy">Buy this offer</option>
                  )}
                  <option value="defer">Decide later</option>
                  <option value="competitor">
                    {view.rival
                      ? "Keep my current provider"
                      : "Choose another provider"}
                  </option>
                  <option value="decline">Decline</option>
                  <option value="uncertain">I’m unsure</option>
                </select>
              </label>
              <label>
                What feels unclear or might stop you? Write “none” if nothing
                comes to mind.
                <textarea
                  required
                  maxLength={400}
                  value={unclear}
                  onChange={(e) => ask(e.target.value)}
                />
              </label>
              <button
                disabled={!choice || !understood.trim() || !unclear.trim()}
                className="primary"
              >
                Submit response
              </button>
            </fieldset>
          </form>
        ) : null}
      </section>
    </main>
  );
}
