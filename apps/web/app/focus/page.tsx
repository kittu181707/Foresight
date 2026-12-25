"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import "./focus.css";
import "./signal-focus.css";
import { MotionShell } from "../motion-ui";
import { FocusProvider, useFocus } from "./store";
import ScreenLanding from "./ScreenLanding";
import ScreenSetup from "./ScreenSetup";
import ScreenDashboard from "./ScreenDashboard";
import HistoryPanel from "./HistoryPanel";

function FocusApp() {
  const { ready, screen } = useFocus();

  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, [screen]);

  return (
    <MotionShell>
      <div className="focusRoot">
        <header className="focusTop">
          <Link className="focusBrand" href="/">
            <span className="focusBrandMark" aria-hidden="true">
              <svg viewBox="0 0 38 38" fill="none">
                <path d="M2 32V20L20 2h12L2 32Zm9 3 24-24v12L23 35H11Z" />
              </svg>
            </span>
            Foresight
          </Link>
          <span className="focusTopSep" aria-hidden="true" />
          <span className="focusTopCrumb">Focus simulator</span>
          <span className="focusTopBadge">
            <Sparkles size={11} aria-hidden="true" /> Synthetic research
          </span>
          <Link className="focusTopLink" href="/">
            <ArrowLeft size={14} aria-hidden="true" /> Back to workspace
          </Link>
        </header>
        <div className="fShell">
          <main className="fMain">
            {!ready ? (
              <div
                className="fBoot"
                role="status"
                aria-label="Loading focus simulator"
              >
                <svg
                  className="fBootSpinner"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    opacity="0.25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    opacity="0.75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              </div>
            ) : screen === 1 ? (
              <ScreenLanding />
            ) : screen === 2 ? (
              <ScreenSetup />
            ) : (
              <ScreenDashboard />
            )}
          </main>
        </div>
        {ready && <HistoryPanel />}
      </div>
    </MotionShell>
  );
}

export default function FocusPage() {
  return (
    <FocusProvider>
      <FocusApp />
    </FocusProvider>
  );
}
