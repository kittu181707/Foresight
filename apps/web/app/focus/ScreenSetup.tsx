"use client";

import {
  ArrowLeft,
  Check,
  GitBranch,
  RotateCcw,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useFocus, PERSONA_COUNTS } from "./store";
import { defaultArchetypeTemplate } from "./format";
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
        <div className="fCard fMissingCard">
          <h2 className="fSectionTitle">Profile data missing</h2>
          <p className="fSectionText fMt1">
            We couldn&apos;t find the extracted company profile. Go back and build the profile
            again.
          </p>
          <button type="button" className="fPrimaryBtn fMt4" onClick={resetAll}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to start
          </button>
        </div>
      </div>
    );
  }

  const customActive = customArchetypes !== null;
  const customList = customArchetypes ?? [];
  const customNamedOk =
    !customActive || customList.some((item) => item.archetype_name.trim().length > 0);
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
    <div className="fScreen fSetup fFadeIn">
      {/* 3D-Elevated Company & Demographic Card */}
      <div className="fSetupCard">
        <div className="fSetupTopLine" aria-hidden="true" />

        <div className="fSetupCardBody">
          <div className="fBadgeRow">
            <span className="fExtractedBadge">
              <Check size={14} aria-hidden="true" />
              Target Profile Extracted
            </span>
          </div>

          <h2 className="fCompanyTitle">{profile.company_name}</h2>

          <p className="fCompanyDesc">{profile.product_description}</p>

          <div className="fGlassGrid">
            <div className="fGlassCard fGlassIndigo">
              <p className="fGlassLabel">Market Position</p>
              <p className="fGlassText">{profile.market_position}</p>
            </div>
            <div className="fGlassCard fGlassEmerald">
              <p className="fGlassLabel">Pricing Model</p>
              <p className="fGlassText">{profile.pricing_model}</p>
            </div>
            <div className="fGlassCard fGlassRose">
              <p className="fGlassLabel">Key Competitors</p>
              <p className="fGlassText">{profile.key_competitors.join(", ")}</p>
            </div>
          </div>

          <hr className="fSetupHr" />

          <h3 className="fDemoHeading">
            <Users size={16} className="fDemoIcon" aria-hidden="true" />
            Audience Demographics
          </h3>
          <div className="fDemoGrid">
            <div className="fDemoCell">
              <p className="fDemoLabel">Age &amp; Gender Profile</p>
              <p className="fDemoText">{demographics.age_distribution}</p>
            </div>
            <div className="fDemoCell">
              <p className="fDemoLabel">Income &amp; Spending</p>
              <p className="fDemoText">{demographics.income_distribution}</p>
            </div>
            <div className="fDemoCell fDemoCellWide">
              <p className="fDemoLabel">Geographic Concentration</p>
              <p className="fDemoText">{demographics.geographic_trends}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Recessed Scenario Input Card */}
      <div className="fScenarioCard">
        <div className="fScenarioGlow" aria-hidden="true" />

        {parentDraft && (
          <div className="fPivotPending">
            <div>
              <p className="fPivotPendingTitle">
                <GitBranch size={15} aria-hidden="true" />
                Pivot simulation
              </p>
              <p className="fPivotPendingText">
                This run will be linked to <strong>{parentDraft.label}</strong>.
              </p>
            </div>
            <button type="button" className="fSecondaryBtn fSmall" onClick={cancelPivot}>
              <X size={14} aria-hidden="true" />
              Cancel pivot
            </button>
          </div>
        )}

        <div className="fScenarioHead">
          <h3 className="fScenarioTitle">Design Your Scenario</h3>
          <p className="fScenarioSub">
            Describe the specific business decision, pricing change, or feature launch you want to
            test against the demographic profile above.
          </p>
        </div>

        <textarea
          id="scenario"
          className="fScenarioInput"
          value={scenario}
          onChange={(event) => setScenario(event.target.value)}
          placeholder="e.g. We want to replace our traditional point-based rewards program with a $9.99/month subscription tier..."
          aria-label="Scenario to test"
        />

        {/* Custom archetype templates */}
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
                className="fSmallBtn"
                onClick={disableCustom}
                aria-label="Switch back to auto-generated archetypes"
              >
                <RotateCcw size={14} aria-hidden="true" />
                Auto-generate instead
              </button>
            ) : (
              <button
                type="button"
                className="fSmallBtn fSmallBtnAccent"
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
              <p className="fErrorTitle">Simulation stopped at {pipelineError.phase}</p>
              <p className="fErrorText">{pipelineError.message}</p>
              <p className="fErrorHint">
                Completed phases are kept in this tab, so a retry picks up where it stopped.
              </p>
            </div>
            <div className="fErrorActions">
              <button
                type="button"
                className="fPrimaryBtn fSmallPrimary"
                onClick={() => void runPipeline(true)}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Retry from Phase {pipelineError.step}
              </button>
              <button
                type="button"
                className="fSecondaryBtn fSmall"
                onClick={() => void runPipeline(false)}
              >
                Restart
              </button>
            </div>
          </div>
        )}

        <div className="fSizeBox">
          <p className="fSizeLabel">Virtual Focus Group Size</p>

          <div className="fSizeRow">
            <div className="fSizeLeft">
              <div className="fSizeOptions" role="group" aria-label="Virtual focus group size">
                {PERSONA_COUNTS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    aria-pressed={personaCount === num}
                    onClick={() => setPersonaCount(num)}
                    className={`fSizeBtn ${personaCount === num ? "fSizeBtnActive" : ""}`}
                  >
                    {num} Personas
                  </button>
                ))}
              </div>

              <p className="fSizeDesc">
                {SIZE_DESCRIPTIONS[personaCount] || SIZE_DESCRIPTIONS[50]}
              </p>
            </div>

            <div className="fRunWrap">
              <button
                type="button"
                onClick={() => void runPipeline(Boolean(pipelineError))}
                disabled={!canRun || loading}
                className="fRunBtn"
              >
                Run Simulation
              </button>
              {!customNamedOk && (
                <p className="fRunBlocked">Name at least one custom archetype to run.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="fSetupFooter">
        <button type="button" className="fLinkBtn" onClick={resetAll}>
          <ArrowLeft size={14} aria-hidden="true" />
          Start over with a different company
        </button>
      </div>
    </div>
  );
}
