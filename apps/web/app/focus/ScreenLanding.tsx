"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { useFocus } from "./store";
import { Overview, Activity, Recent } from "../suite";

export default function ScreenLanding() {
  const {
    companyName,
    setCompanyName,
    buildProfile,
    intelLoading,
    intelError,
    runs,
    runsError,
    openRun,
    setHistoryOpen,
  } = useFocus();
  const [localError, setLocalError] = useState("");

  async function handleBuildProfile(event: FormEvent) {
    event.preventDefault();
    if (!companyName.trim() || intelLoading) return;
    setLocalError("");
    await buildProfile();
  }

  const error = localError || intelError;

  return (
    <div className="desk">
      <Overview projects={[]} runs={runs} focus />
      {runsError && <p role="alert">{runsError}</p>}
      <div className="desk-pair">
        <section className="desk-box desk-start">
          <h2>New simulation</h2>
          <p>
            Choose a company, define a scenario and explore how different
            customer groups respond.
          </p>
          <label htmlFor="companyName" className="fLandingLabel">
            Company
          </label>

          <form onSubmit={handleBuildProfile} className="fFormRow">
            <input
              id="companyName"
              type="text"
              value={companyName}
              onChange={(event) => {
                setCompanyName(event.target.value);
                if (localError) setLocalError("");
              }}
              disabled={intelLoading}
              placeholder="Enter a company name"
              className="fLandingInput"
              autoComplete="off"
              maxLength={160}
            />
            <button
              type="submit"
              disabled={intelLoading || !companyName.trim()}
              className="primary"
            >
              {intelLoading ? "Building..." : "Build profile"}
              {!intelLoading && <ArrowRight aria-hidden />}
            </button>
          </form>

          <div className="fStatusRow">
            {intelLoading ? (
              <p className="fStatusLoading">Fetching company intelligence...</p>
            ) : error ? (
              <p className="fStatusError" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <p className="desk-note">
            Responses are simulated. Use real outcomes to check the
            recommendation.
          </p>
        </section>
        <Activity projects={[]} runs={runs} focus />
      </div>
      <Recent
        projects={[]}
        runs={runs}
        focus
        view={() => setHistoryOpen(true)}
        open={openRun}
      />
    </div>
  );
}
