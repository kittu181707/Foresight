"use client";

import { useState, type FormEvent } from "react";
import { History, Sparkles } from "lucide-react";
import { useFocus } from "./store";

export default function ScreenLanding() {
  const {
    companyName,
    setCompanyName,
    buildProfile,
    intelLoading,
    intelError,
    runs,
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
    <div className="fScreen fCenterCol fFadeIn">
      <div className="fLandingKicker">
        <span className="fKickerMark" aria-hidden="true">
          <Sparkles size={11} />
        </span>
        Focus simulator
        <span className="fKickerBadge">Synthetic research</span>
      </div>

      <h1 className="fLandingTitle">Test the decision before you launch it.</h1>
      <p className="fLandingSub">
        Describe a pricing change, product launch or offer. A weighted focus group of synthetic
        profiles reacts in minutes — with clear numbers, verbatim feedback and a playbook you can
        challenge.
      </p>

      <div className="fLandingCard">
        <label htmlFor="companyName" className="fLandingLabel">
          Enter your company name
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
            placeholder="e.g. Starbucks, Nvidia, Spotify..."
            className="fLandingInput"
            autoComplete="off"
            maxLength={160}
          />
          <button
            type="submit"
            disabled={intelLoading || !companyName.trim()}
            className="fBuildBtn"
          >
            {intelLoading ? (
              <>
                <svg
                  className="fSpinner"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle opacity="0.25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path
                    opacity="0.75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Building...
              </>
            ) : (
              "Build profile"
            )}
          </button>
        </form>

        <div className="fStatusRow">
          {intelLoading ? (
            <p className="fStatusLoading">Fetching company intelligence...</p>
          ) : error ? (
            <p className="fStatusError" role="alert">
              {error}
            </p>
          ) : (
            <p className="fStatusHint">
              We&apos;ll auto-detect your product, pricing, audience, and competitors from public
              data.
            </p>
          )}
        </div>
      </div>

      <div className="fLandingActions">
        <button
          type="button"
          className="fGhostBtn"
          onClick={() => setHistoryOpen(true)}
          aria-label="Open saved simulations"
        >
          <History size={15} aria-hidden="true" />
          Saved simulations{runs.length > 0 ? ` (${runs.length})` : ""}
        </button>
      </div>

      <a href="/" className="fHomeLink">
        ← Back to Foresight workspace
      </a>
    </div>
  );
}
