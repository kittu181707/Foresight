"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  Cpu,
  FileSearch,
  FileText,
  Globe,
  History,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Zap,
} from "lucide-react";
import { useFocus } from "./store";
import {
  AnimatedDonut,
  BaselineLeverBar,
  DriftGridBackdrop,
  NumberTicker,
  SlidingPills,
  SparkMeter,
  StackedSentimentBar,
  StatusPill,
} from "../motion-ui";

const QUICK_BRANDS = [
  { label: "Consumer Tech", value: "Apple", icon: Zap },
  { label: "Streaming", value: "Spotify", icon: Sparkles },
  { label: "E-Commerce", value: "Shopify", icon: Globe },
  { label: "Semiconductors", value: "Nvidia", icon: Cpu },
] as const;

const PREVIEW_ARCHETYPES = [
  { name: "Segment A · Advocates", pos: 63, mix: 18, neu: 11, neg: 8 },
  { name: "Segment B · Regulars", pos: 41, mix: 25, neu: 18, neg: 16 },
  { name: "Segment C · Explorers", pos: 32, mix: 24, neu: 19, neg: 25 },
  { name: "Segment D · Value seekers", pos: 14, mix: 20, neu: 17, neg: 49 },
] as const;

function FocusLandingPreview({ runCount }: { runCount: number }) {
  const [slide, setSlide] = useState("overview");
  const [activeMood, setActiveMood] = useState<string | null>(null);

  return (
    <div className="fs-preview-frame">
      <div className="fs-preview-card fs-stack">
        <div className="fs-between fs-wrap">
          <div className="fs-row">
            <span className="fs-icon-tile" data-tone="violet" aria-hidden>
              <BarChart3 size={18} />
            </span>
            <div>
              <strong>Interactive report preview</strong>
              <div className="meta fs-tabular">
                {runCount > 0
                  ? `${runCount} saved run${runCount === 1 ? "" : "s"} in workspace`
                  : "Illustrative schematic · 120 profiles · 4 segments"}
              </div>
            </div>
          </div>
          <StatusPill tone="positive" dot>
            Conditional go
          </StatusPill>
        </div>

        <SlidingPills
          layoutId="focus-hero-preview-tabs"
          size="sm"
          ariaLabel="Focus simulator preview mode"
          value={slide}
          onChange={setSlide}
          items={[
            { id: "overview", label: "Overview" },
            { id: "donut", label: "Mix" },
            { id: "levers", label: "Levers" },
          ]}
        />

        {slide === "overview" ? (
          <div className="fs-stack" style={{ gap: 12 }}>
            <div className="fs-grid fs-grid-3" data-gap="sm">
              <div
                className="fs-tint-emerald"
                style={{ padding: "12px 12px 10px", borderRadius: 12 }}
              >
                <div className="fs-kpi-label">Positive</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={38} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[22, 27, 31, 35, 38]}
                    tone="positive"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">46 of 120</div>
              </div>
              <div
                className="fs-tint-amber"
                style={{ padding: "12px 12px 10px", borderRadius: 12 }}
              >
                <div className="fs-kpi-label">Steady</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={34} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[36, 35, 35, 34, 34]}
                    tone="amber"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">41 of 120</div>
              </div>
              <div
                className="fs-tint-rose"
                style={{ padding: "12px 12px 10px", borderRadius: 12 }}
              >
                <div className="fs-kpi-label">At risk</div>
                <div className="fs-kpi-row">
                  <div className="fs-kpi-value">
                    <NumberTicker value={28} suffix="%" animateOnMount />
                  </div>
                  <SparkMeter
                    values={[34, 32, 30, 29, 28]}
                    tone="rose"
                    width={54}
                    height={26}
                  />
                </div>
                <div className="fs-kpi-sub">33 of 120</div>
              </div>
            </div>

            <div className="fs-stack" style={{ gap: 9 }}>
              <div className="fs-between">
                <span className="fs-kicker">Reaction by archetype</span>
                <span className="meta fs-tabular">Illustrative · not saved</span>
              </div>
              {PREVIEW_ARCHETYPES.map((row) => (
                <div key={row.name} className="fs-archetype-row">
                  <div className="fs-archetype-head">
                    <strong>{row.name}</strong>
                    <span className="meta fs-tabular">{row.pos}% positive</span>
                  </div>
                  <StackedSentimentBar
                    height={9}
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

            <div className="fs-callout" data-tone="violet">
              <Target size={16} aria-hidden />
              <span>
                <strong>Recommendation:</strong> lead with a lower entry tier so
                value-sensitive regulars avoid churn.
              </span>
            </div>
          </div>
        ) : slide === "donut" ? (
          <div className="fs-donut-layout">
            <AnimatedDonut
              size={156}
              strokeWidth={20}
              centerValue="38%"
              centerLabel="Positive"
              activeId={activeMood}
              onHover={setActiveMood}
              segments={[
                { id: "pos", label: "Positive", value: 38, tone: "positive" },
                { id: "mix", label: "Mixed", value: 21, tone: "amber" },
                { id: "neu", label: "Neutral", value: 13, tone: "sky" },
                { id: "neg", label: "At risk", value: 28, tone: "rose" },
              ]}
            />
            <div className="fs-donut-legend">
              {[
                { id: "pos", label: "Positive", val: 46, pct: "38%", color: "#10b981" },
                { id: "mix", label: "Mixed", val: 25, pct: "21%", color: "#f59e0b" },
                { id: "neu", label: "Neutral", val: 16, pct: "13%", color: "#0ea5e9" },
                { id: "neg", label: "At risk", val: 33, pct: "28%", color: "#f43f5e" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="fs-donut-legend-row"
                  data-active={activeMood === item.id || undefined}
                  onMouseEnter={() => setActiveMood(item.id)}
                  onMouseLeave={() => setActiveMood(null)}
                >
                  <span
                    className="fs-pill-dot"
                    style={{ background: item.color, width: 10, height: 10 }}
                  />
                  <span>{item.label}</span>
                  <strong>{item.val}</strong>
                  <span className="meta">{item.pct}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="fs-stack" style={{ gap: 12 }}>
            <div className="fs-between">
              <span className="fs-kicker">Strategic advisor levers</span>
              <StatusPill tone="violet">Base 38%</StatusPill>
            </div>
            <BaselineLeverBar
              label="Entry-tier price ladder"
              value={52}
              baseline={38}
              valueLabel="52%"
              deltaLabel="+14 pts"
            />
            <BaselineLeverBar
              label="90-day transition bridge"
              value={46}
              baseline={38}
              valueLabel="46%"
              deltaLabel="+8 pts"
            />
            <BaselineLeverBar
              label="Skip / pause controls"
              value={42}
              baseline={38}
              valueLabel="42%"
              deltaLabel="+4 pts"
            />
            <BaselineLeverBar
              label="Remove perks immediately"
              value={29}
              baseline={38}
              valueLabel="29%"
              deltaLabel="-9 pts"
            />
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
                Test the decision{" "}
                <span className="fs-gradient-text">before you launch it.</span>
              </h1>
              <p className="fs-hero-sub">
                A weighted focus group of synthetic profiles reacts in minutes —
                with clear numbers, verbatim feedback and a playbook you can
                challenge.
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

                <div className="fs-example-chips">
                  <span className="meta">Try:</span>
                  {QUICK_BRANDS.map((brand) => {
                    const Icon = brand.icon;
                    return (
                      <button
                        key={brand.label}
                        type="button"
                        className="fs-chip"
                        onClick={() => {
                          setCompanyName(brand.value);
                          if (localError) setLocalError("");
                        }}
                      >
                        <Icon size={12} aria-hidden />
                        {brand.label}
                      </button>
                    );
                  })}
                </div>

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
                    <div className="fs-row fs-wrap" style={{ gap: 6 }}>
                      <StatusPill
                        tone="cobalt"
                        icon={<Zap size={12} aria-hidden />}
                      >
                        ~20s profile
                      </StatusPill>
                      <StatusPill
                        tone="violet"
                        icon={<Users size={12} aria-hidden />}
                      >
                        10 / 50 / 100 profiles
                      </StatusPill>
                      <StatusPill
                        tone="positive"
                        icon={<FileText size={12} aria-hidden />}
                      >
                        PDF report
                      </StatusPill>
                      <StatusPill
                        tone="sky"
                        icon={<ShieldCheck size={12} aria-hidden />}
                      >
                        Real actuals check
                      </StatusPill>
                    </div>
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
                  <span className="meta">
                    Runs auto-save privately in your workspace
                  </span>
                </div>
              </div>
            </div>

            <FocusLandingPreview runCount={runs.length} />
          </div>

          <div className="fs-steps-grid">
            <div className="fs-step-card fs-card-accent" data-accent="cobalt">
              <div className="fs-row">
                <span className="fs-icon-tile" data-tone="cobalt" aria-hidden>
                  <FileSearch size={18} />
                </span>
                <h3>1 · Company &amp; scenario</h3>
              </div>
              <p className="hint">
                Extract demographics and pricing, then write your decision.
              </p>
              <div
                className="fs-row fs-wrap"
                style={{ marginTop: "auto", paddingTop: 10 }}
              >
                <StatusPill tone="cobalt">Demographics</StatusPill>
                <StatusPill tone="sky">Competitors</StatusPill>
              </div>
            </div>
            <div className="fs-step-card fs-card-accent" data-accent="violet">
              <div className="fs-row">
                <span className="fs-icon-tile" data-tone="violet" aria-hidden>
                  <Users size={18} />
                </span>
                <h3>2 · Weighted focus group</h3>
              </div>
              <p className="hint">
                Generate 10, 50 or 100 profiles — or customize archetypes.
              </p>
              <div style={{ marginTop: "auto", paddingTop: 10 }}>
                <StackedSentimentBar
                  height={8}
                  segments={[
                    { id: "p", label: "Positive", value: 42, tone: "positive" },
                    { id: "m", label: "Mixed", value: 25, tone: "amber" },
                    { id: "n", label: "Neutral", value: 13, tone: "neutral" },
                    { id: "r", label: "At risk", value: 20, tone: "rose" },
                  ]}
                />
              </div>
            </div>
            <div className="fs-step-card fs-card-accent" data-accent="emerald">
              <div className="fs-row">
                <span className="fs-icon-tile" data-tone="emerald" aria-hidden>
                  <BarChart3 size={18} />
                </span>
                <h3>3 · Report &amp; playbook</h3>
              </div>
              <p className="hint">
                Six tabs, 3-run compare, PDF export and real actuals check.
              </p>
              <div
                className="fs-between"
                style={{ marginTop: "auto", paddingTop: 10 }}
              >
                <div className="fs-row">
                  <StatusPill tone="positive">Playbook</StatusPill>
                  <StatusPill tone="amber">Actuals</StatusPill>
                </div>
                <SparkMeter
                  values={[20, 29, 27, 38, 45]}
                  tone="positive"
                  width={64}
                  height={22}
                />
              </div>
            </div>
          </div>
        </div>
      </DriftGridBackdrop>
    </div>
  );
}
