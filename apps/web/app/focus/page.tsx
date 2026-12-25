"use client";

import { useEffect, useRef, useState } from "react";
import { Suite } from "../suite";
import type { Summary } from "../model";
import "./focus.css";
import "./signal-focus.css";
import { MotionShell } from "../motion-ui";
import { FocusProvider, useFocus } from "./store";
import ScreenLanding from "./ScreenLanding";
import ScreenSetup from "./ScreenSetup";
import ScreenDashboard from "./ScreenDashboard";
import HistoryPanel from "./HistoryPanel";

function FocusApp() {
  const {
    ready,
    screen,
    runs,
    openRun,
    setHistoryOpen,
    loading,
    intelLoading,
  } = useFocus();
  const [projects, setProjects] = useState<Summary[]>([]);
  const openedRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, [screen]);

  useEffect(() => {
    let alive = true;
    fetch("/api/projects", {
      cache: "no-store",
      headers: { "x-foresight": "workspace" },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (alive && Array.isArray(rows)) setProjects(rows);
      })
      .catch(() => {
        if (alive) setProjects([]);
      });
    return () => {
      alive = false;
    };
  }, [runs.length]);

  useEffect(() => {
    if (!ready || openedRef.current || typeof window === "undefined") return;
    const rid = new URLSearchParams(window.location.search).get("run");
    if (rid) {
      openedRef.current = true;
      void openRun(rid);
    }
  }, [ready, openRun]);

  return (
    <MotionShell>
      <Suite
        locked={loading || intelLoading}
        section="focus"
        runs={runs}
        projects={projects}
        openRun={openRun}
        historyPanel={() => setHistoryOpen(true)}
      >
        <div className="focusRoot">
          <main className="suite-main fMain">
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
          {ready && <HistoryPanel />}
        </div>
      </Suite>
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
