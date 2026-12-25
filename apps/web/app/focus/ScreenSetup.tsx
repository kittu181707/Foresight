"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  GitBranch,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useFocus, PERSONA_COUNTS } from "./store";
import { defaultArchetypeTemplate } from "./format";
import { LiftCard, SlidingPills, StaggerGrid, StatusPill } from "../motion-ui";
import ArchetypeEditor from "./ArchetypeEditor";
import ScreenLoading from "./ScreenLoading";

const SIZE_DESCRIPTIONS: Record<number, string> = {
  10: "Generates 10 AI profiles. Best for rapid testing and checking if your prompt is clear.",
  50: "Generates 50 unique AI profiles. Provides a balanced, statistically significant market analysis.",
  100: "Generates 100 AI profiles. Deepest segmentation, ideal for uncovering niche edge-cases.",
};

export default function ScreenSetup() {
  const {
    data,
    scenario,
    setScenario,
    personaCount,
    setPersonaCount,
    customArchetypes,
    setCustomArchetypes,
    loading,
    phase,
    pipelineError,
    runPipeline,
    resetAll,
    parentDraft,
    cancelPivot,
  } = useFocus();

  const profile = data.companyProfile;
  const demographics = data.demographicMap;

  if (loading) return <ScreenLoading phase={phase} />;

  if (!profile || !demographics) {
    return (
      <div className="fScreen fCenterCol fFadeIn">
        <LiftCard accent="amber" padding="lg" className="fMissingCard">
          <h2 className="fSectionTitle">Profile data missing</h2>
          <p className="fSectionText fMt1">
            We couldn&apos;t find the extracted company profile. Go back and
            build the profile again.
          </p>
          <button type="button" className="primary fMt4" onClick={resetAll}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to start
          </button>
        </LiftCard>
      </div>
    );
  }

  const customActive = customArchetypes !== null;
  const customList = customArchetypes ?? [];
  const customNamedOk =
    !customActive ||
    customList.some((item) => item.archetype_name.trim().length > 0);
  const canRun = Boolean(scenario.trim()) && customNamedOk;

  function enableCustom() {
    if (customArchetypes !== null) return;
    setCustomArchetypes(
      defaultArchetypeTemplate(
        profile?.company_name || "",
        profile?.core_pain_points_solved || [],
      ),
    );
  }

  function disableCustom() {
    setCustomArchetypes(null);
  }

  return (
    <div className="fScreen fSetup fFadeIn fs-stack">
      <LiftCard accent="cobalt" padding="lg">
        <div className="fs-stack">
          <div className="fs-between fs-wrap">
            <StatusPill
              tone="positive"
              dot
              icon={<Check size={13} aria-hidden="true" />}
            >
              Company profile
            </StatusPill>
            <button
              type="button"
              className="secondary fs-btn-sm"
              onClick={resetAll}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Different company
            </button>
          </div>

          <div className="fs-row">
            <span className="fs-icon-tile" data-tone="cobalt" aria-hidden>
              <Building2 size={18} />
            </span>
            <div>
              <h2 className="fCompanyTitle">{profile.company_name}</h2>
              <p className="fCompanyDesc">{profile.product_description}</p>
            </div>
          </div>

          <details className="setup-context">
            <summary>Market, pricing and audience details</summary>
            <StaggerGrid cols={3} gap="md">
              <div
                className="fs-tint-cobalt"
                style={{ padding: 16, borderRadius: 12 }}
              >
                <p className="fGlassLabel">Market Position</p>
                <p className="fGlassText">{profile.market_position}</p>
              </div>
              <div
                className="fs-tint-emerald"
                style={{ padding: 16, borderRadius: 12 }}
              >
                <p className="fGlassLabel">Pricing Model</p>
                <p className="fGlassText">{profile.pricing_model}</p>
              </div>
              <div
                className="fs-tint-rose"
                style={{ padding: 16, borderRadius: 12 }}
              >
                <p className="fGlassLabel">Key Competitors</p>
                <p className="fGlassText">
                  {profile.key_competitors.join(", ")}
                </p>
              </div>
            </StaggerGrid>

            <hr className="fSetupHr" />

            <h3 className="fDemoHeading">
              <Users size={16} className="fDemoIcon" aria-hidden="true" />
              Audience Demographics
            </h3>
            <StaggerGrid cols={3} gap="md">
              <div className="fDemoCell">
                <p className="fDemoLabel">Age &amp; Gender Profile</p>
                <p className="fDemoText">{demographics.age_distribution}</p>
              </div>
              <div className="fDemoCell">
                <p className="fDemoLabel">Income &amp; Spending</p>
                <p className="fDemoText">{demographics.income_distribution}</p>
              </div>
              <div className="fDemoCell">
                <p className="fDemoLabel">Geographic Concentration</p>
                <p className="fDemoText">{demographics.geographic_trends}</p>
              </div>
            </StaggerGrid>
          </details>
        </div>
      </LiftCard>

      <LiftCard accent="violet" padding="lg">
        <div className="fs-stack">
          {parentDraft && (
            <div className="fs-callout" data-tone="violet">
              <GitBranch size={16} aria-hidden="true" />
              <div className="fs-between fs-wrap fs-grow">
                <span>
                  <strong>Pivot simulation.</strong> This run will be linked to{" "}
                  <strong>{parentDraft.label}</strong>.
                </span>
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={cancelPivot}
                >
                  <X size={14} aria-hidden="true" />
                  Cancel pivot
                </button>
              </div>
            </div>
          )}

          <div className="fs-row">
            <span className="fs-icon-tile" data-tone="violet" aria-hidden>
              <Sparkles size={18} />
            </span>
            <div>
              <h3 className="fScenarioTitle">Design your scenario</h3>
              <p className="fScenarioSub">
                Describe one change to test with this audience.
              </p>
            </div>
          </div>

          <textarea
            id="scenario"
            className="fScenarioInput"
            value={scenario}
            onChange={(event) => setScenario(event.target.value)}
            placeholder="e.g. We want to replace our traditional point-based rewards program with a $9.99/month subscription tier..."
            aria-label="Scenario to test"
          />

          <div className="fCustomBox">
            <div className="fCustomToggleRow">
              <div>
                <p className="fCustomTitle">
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  Archetype templates
                </p>
                <p className="fCustomSub">
                  {customActive
                    ? "Personas will be spawned from your templates instead of auto-generated archetypes."
                    : "Optional: auto-generate archetypes from demographics, or hand-pick your own segment templates."}
                </p>
              </div>
              {customActive ? (
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={disableCustom}
                  aria-label="Switch back to auto-generated archetypes"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Auto-generate instead
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={enableCustom}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  Customize archetypes
                </button>
              )}
            </div>

            {customActive && (
              <ArchetypeEditor
                value={customList}
                onChange={setCustomArchetypes}
                painHints={profile.core_pain_points_solved}
              />
            )}
          </div>

          {pipelineError && (
            <div className="fErrorBanner" role="alert">
              <div>
                <p className="fErrorTitle">
                  Simulation stopped at {pipelineError.phase}
                </p>
                <p className="fErrorText">{pipelineError.message}</p>
                <p className="fErrorHint">
                  Completed phases are kept in this tab, so a retry picks up
                  where it stopped.
                </p>
              </div>
              <div className="fErrorActions">
                <button
                  type="button"
                  className="primary fs-btn-sm"
                  onClick={() => void runPipeline(true)}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Retry from Phase {pipelineError.step}
                </button>
                <button
                  type="button"
                  className="secondary fs-btn-sm"
                  onClick={() => void runPipeline(false)}
                >
                  Restart
                </button>
              </div>
            </div>
          )}

          <div
            className="fs-tint-violet"
            style={{ padding: "18px 20px", borderRadius: 14 }}
          >
            <p className="fSizeLabel">Focus group size</p>

            <div className="fSizeRow">
              <div className="fSizeLeft fs-stack">
                <SlidingPills
                  layoutId="focus-persona-count"
                  ariaLabel="Virtual focus group size"
                  value={String(personaCount)}
                  onChange={(id) => setPersonaCount(Number(id))}
                  items={PERSONA_COUNTS.map((num) => ({
                    id: String(num),
                    label: `${num} Personas`,
                  }))}
                />

                <p className="fSizeDesc">
                  {SIZE_DESCRIPTIONS[personaCount] || SIZE_DESCRIPTIONS[50]}
                </p>
              </div>

              <div className="fRunWrap">
                <button
                  type="button"
                  onClick={() => void runPipeline(Boolean(pipelineError))}
                  disabled={!canRun || loading}
                  className="primary"
                >
                  Run Simulation <ArrowRight aria-hidden />
                </button>
                {!customNamedOk && (
                  <p className="fRunBlocked">
                    Name at least one custom archetype to run.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </LiftCard>

      <div className="fSetupFooter">
        <button type="button" className="fLinkBtn" onClick={resetAll}>
          <ArrowLeft size={14} aria-hidden="true" />
          Start over with a different company
        </button>
      </div>
    </div>
  );
}
