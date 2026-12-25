"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  History,
  Sparkles,
} from "lucide-react";
import { useFocus } from "./store";
import {
  DeltaBadge,
  DriftGridBackdrop,
  NumberTicker,
  SlidingPills,
  StackedSentimentBar,
  StatusPill,
} from "../motion-ui";

function FocusLandingPreview({ runCount }: { runCount: number }) {
  const [slide, setSlide] = useState("summary");
  return (
    <div className="fs-preview-frame">
      <div className="fs-preview-card fs-stack">
        <div className="fs-between fs-wrap">
          <StatusPill tone="violet" dot>
            Interactive preview
          </StatusPill>
          <StatusPill tone={runCount > 0 ? "cobalt" : "sky"} className="fs-tabular">
            {runCount > 0 ? `${runCount} saved` : "Schematic"}
          </StatusPill>
        </div>

        <SlidingPills
          layoutId="focus-hero-preview-tabs"
          size="sm"
          ariaLabel="Focus simulator preview mode"
          value={slide}
          onChange={setSlide}
          items={[
            { id: "summary", label: "Pulse" },
            { id: "segments", label: "Segments" },
            { id: "playbook", label: "Playbook" },
          ]}
        />

        {slide === "summary" ? (
          <div className="fs-stack">
            <div className="fs-grid fs-grid-3" data-gap="sm">
              <div className="fs-card-flat">
                <div className="fs-kpi-label">Positive</div>
                <div className="fs-kpi-value">
                  <NumberTicker value={38} suffix="%" animateOnMount />
                </div>
                <div className="fs-kpi-sub">Sample lift</div>
              </div>
              <div className="fs-card-flat">
                <div className="fs-kpi-label">Steady</div>
                <div className="fs-kpi-value">
                  <NumberTicker value={34} suffix="%" animateOnMount />
                </div>
                <div className="fs-kpi-sub">Status quo</div>
              </div>
              <div className="fs-card-flat">
                <div className="fs-kpi-label">At risk</div>
                <div className="fs-kpi-value">
                  <NumberTicker value={28} suffix="%" animateOnMount />
                </div>
                <div className="fs-kpi-sub">Churn watch</div>
              </div>
            </div>
            <div className="fs-callout" data-tone="cobalt">
              <Eye size={16} aria-hidden />
              <span>
                Illustrative report schematic — enter a company name on the left
                to generate real sourced profiles and reactions.
              </span>
            </div>
          </div>
        ) : slide === "segments" ? (
          <div className="fs-stack">
            {[
              { name: "Segment A · Advocates", pos: 63, mix: 18, neu: 11, neg: 8 },
              { name: "Segment B · Regulars", pos: 41, mix: 25, neu: 18, neg: 16 },
              { name: "Segment C · Value", pos: 16, mix: 22, neu: 17, neg: 45 },
            ].map((row) => (
              <div key={row.name} className="fs-archetype-row">
                <div className="fs-archetype-head">
                  <strong>{row.name}</strong>
                  <span className="meta fs-tabular">{row.pos}% positive</span>
                </div>
                <StackedSentimentBar
                  height={10}
                  segments={[
                    { id: "p", label: "Positive", value: row.pos, tone: "positive" },
                    { id: "m", label: "Mixed", value: row.mix, tone: "amber" },
                    { id: "n", label: "Neutral", value: row.neu, tone: "neutral" },
                    { id: "r", label: "At risk", value: row.neg, tone: "rose" },
                  ]}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="fs-stack">
            <div className="fs-card-flat fs-between">
              <div>
                <strong>14 market indicators</strong>
                <div className="meta">NPS, churn risk, polarization &amp; WTP</div>
              </div>
              <DeltaBadge label="Live compute" tone="cobalt" />
            </div>
            <div className="fs-card-flat fs-between">
              <div>
                <strong>Strategic advisor</strong>
                <div className="meta">Proceed, Pivot or Abandon verdict</div>
              </div>
              <StatusPill tone="positive">Actionable</StatusPill>
            </div>
            <div className="fs-card-flat fs-between">
              <div>
                <strong>Outcome validation</strong>
                <div className="meta">Record real churn &amp; NPS actuals</div>
              </div>
              <StatusPill tone="violet">Saved per run</StatusPill>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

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
    <div className="fs-stack fFadeIn">
      <DriftGridBackdrop>
        <div className="fs-hero-wrap">
          <div className="fs-hero-grid">
            <div>
              <div className="fs-row fs-wrap">
                <span className="fs-eyebrow">
                  <Sparkles size={14} aria-hidden /> Focus simulator
                </span>
                <StatusPill tone="violet">Synthetic research</StatusPill>
              </div>

              <h1 className="fs-hero-title">
                Test the decision before you launch it.
              </h1>
              <p className="fs-hero-sub">
                Describe a pricing change, product launch or offer. A weighted
                focus group of synthetic profiles reacts in minutes — with clear
                numbers, verbatim feedback and a playbook you can challenge.
              </p>

              <div className="fs-hero-form-card fs-stack">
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
                    className="primary"
                  >
                    {intelLoading ? "Building..." : "Build profile"}
                    {!intelLoading && <ArrowRight aria-hidden />}
                  </button>
                </form>

                <div className="fStatusRow">
                  {intelLoading ? (
                    <p className="fStatusLoading">
                      Fetching company intelligence...
                    </p>
                  ) : error ? (
                    <p className="fStatusError" role="alert">
                      {error}
                    </p>
                  ) : (
                    <p className="fStatusHint">
                      We&apos;ll auto-detect your product, pricing, audience,
                      and competitors from public data.
                    </p>
                  )}
                </div>

                <div className="fs-between fs-wrap">
                  <button
                    type="button"
                    className="secondary fs-btn-sm"
                    onClick={() => setHistoryOpen(true)}
                    aria-label="Open saved simulations"
                  >
                    <History size={15} aria-hidden="true" />
                    Saved simulations{runs.length > 0 ? ` (${runs.length})` : ""}
                  </button>
                  <Link href="/" className="fs-btn fs-btn-ghost fs-btn-sm">
                    <ArrowLeft size={14} aria-hidden="true" /> Back to workspace
                  </Link>
                </div>
              </div>
            </div>

            <FocusLandingPreview runCount={runs.length} />
          </div>

          <div className="fs-steps-grid">
            <div className="fs-step-card">
              <span className="fs-step-num">1</span>
              <h3>Describe the company &amp; scenario</h3>
              <p className="hint">
                Extract target demographics, pricing model and competitors from
                public data, then define the change you want to test.
              </p>
            </div>
            <div className="fs-step-card">
              <span className="fs-step-num">2</span>
              <h3>Get a weighted focus group</h3>
              <p className="hint">
                Generate 10, 50 or 100 synthetic profiles matched to your market
                — or customize archetype weights and pain points.
              </p>
            </div>
            <div className="fs-step-card">
              <span className="fs-step-num">3</span>
              <h3>Read the report &amp; playbook</h3>
              <p className="hint">
                Six clear tabs covering company intel, reactions, diagnostics,
                strategic recommendations, 3-run compare and actuals validation.
              </p>
            </div>
          </div>
        </div>
      </DriftGridBackdrop>
    </div>
  );
}
