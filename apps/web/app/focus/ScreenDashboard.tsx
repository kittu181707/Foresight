"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  FileDown,
  GitBranch,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useFocus } from "./store";
import Tab1CompanyIntel from "./Tab1CompanyIntel";
import Tab2MarketLandscape from "./Tab2MarketLandscape";
import Tab3FocusGroup from "./Tab3FocusGroup";
import Tab4SimulationResults from "./Tab4SimulationResults";
import Tab5DeepAnalysis from "./Tab5DeepAnalysis";
import Tab6StrategicPlaybook from "./Tab6StrategicPlaybook";
import OutcomeValidation from "./OutcomeValidation";
import { downloadFocusReport } from "./pdf";
import { errorMessage, formatDate, stripQuotes, truncate } from "./format";

const TABS = [
  { id: 1, name: "Company Intel" },
  { id: 2, name: "Market Landscape" },
  { id: 3, name: "Focus Group" },
  { id: 4, name: "Simulation Results" },
  { id: 5, name: "Deep Analysis" },
  { id: 6, name: "Strategic Playbook" },
];

export default function ScreenDashboard() {
  const {
    data,
    companyName,
    scenario,
    personaCount,
    saveState,
    saveCurrentRun,
    saveNotice,
    runId,
    created,
    updated,
    runParent,
    beginPivot,
    resetAll,
    setHistoryOpen,
    runs,
    viewNonce,
  } = useFocus();
  const [activeTab, setActiveTab] = useState(1);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(1);
  }, [viewNonce]);

  const profile = data.companyProfile;
  if (!profile) {
    return (
      <div className="fScreen fCenterCol fFadeIn">
        <div className="fCard fMissingCard">
          <h2 className="fSectionTitle">Simulation data missing</h2>
          <p className="fSectionText fMt1">
            This run has no company profile attached. Start a new simulation to build one.
          </p>
          <button type="button" className="fPrimaryBtn fMt4" onClick={resetAll}>
            <Plus size={16} aria-hidden="true" />
            New simulation
          </button>
        </div>
      </div>
    );
  }

  const personaTotal = data.personas.length || personaCount;
  const hasPlan = Boolean(data.strategicPlan);
  const warningCount = data.warnings.length + (data.failedPersonas > 0 ? 1 : 0);

  async function handleExport() {
    if (pdfBusy) return;
    setPdfError(null);
    setPdfBusy(true);
    try {
      await downloadFocusReport({
        companyProfile: profile,
        demographicMap: data.demographicMap,
        baseline: data.baseline,
        metrics: data.metrics,
        diagnosticReport: data.diagnosticReport,
        voices: data.voices,
        strategicPlan: data.strategicPlan,
        actuals: null,
        scenario,
        runId,
        created,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      setPdfError(
        errorMessage(error) ||
          "Could not build the PDF in this browser. Use your browser's Print dialog instead.",
      );
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="fDashboard fFadeIn">
      {/* Redesigned Header Area */}
      <div className="fDashHeader">
        <div>
          <p className="fDashKicker">Simulation Results</p>
          <h1 className="fDashTitle">{profile.company_name || companyName || "Loading..."}</h1>
        </div>

        {/* Dynamic Persona Badge */}
        <div className="fPersonaBadge">
          <span className="fPersonaBadgeIcon" aria-hidden="true">
            👥
          </span>
          <span className="fPersonaBadgeText">{personaTotal} AI Personas Active</span>
        </div>
      </div>

      {/* Workspace toolbar: save state, history, export, new run */}
      <div className="fToolbar">
        <div className="fToolbarLeft">
          <div className="fSaveState" role="status" aria-live="polite">
            {saveState.status === "saving" && (
              <>
                <LoaderCircle size={14} className="fSpin" aria-hidden="true" />
                <span className="fSaveSaving">Saving to workspace…</span>
              </>
            )}
            {saveState.status === "saved" && (
              <>
                <Check size={14} aria-hidden="true" />
                <span className="fSaveSaved">
                  Saved{created ? ` · ${formatDate(created)}` : ""}
                </span>
              </>
            )}
            {saveState.status === "error" && (
              <>
                <AlertTriangle size={14} aria-hidden="true" />
                <span className="fSaveError">{saveState.error || "Could not save this run."}</span>
                <button
                  type="button"
                  className="fSmallBtn"
                  onClick={() => void saveCurrentRun()}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  Retry
                </button>
              </>
            )}
            {saveState.status === "idle" && (
              <>
                <Clock size={14} aria-hidden="true" />
                <span className="fSaveIdle">
                  {hasPlan
                    ? "This run isn't saved yet."
                    : "Complete the pipeline to save this run."}
                </span>
                {hasPlan && (
                  <button
                    type="button"
                    className="fSmallBtn fSmallBtnPrimary"
                    onClick={() => void saveCurrentRun()}
                  >
                    <Download size={13} aria-hidden="true" />
                    Save run
                  </button>
                )}
              </>
            )}
          </div>

          {updated && saveState.status === "saved" && updated !== created && (
            <span className="fToolbarMeta">Updated {formatDate(updated)}</span>
          )}
          {runId && <span className="fToolbarMeta fToolbarId">Run {runId.slice(0, 8)}</span>}
        </div>

        <div className="fToolbarRight">
          <button
            type="button"
            className="fToolBtn"
            onClick={() => setHistoryOpen(true)}
            aria-label="Open saved simulations"
          >
            <History size={15} aria-hidden="true" />
            History{runs.length > 0 ? ` (${runs.length})` : ""}
          </button>
          <button
            type="button"
            className="fToolBtn"
            onClick={() => void handleExport()}
            disabled={!hasPlan || pdfBusy}
            aria-label="Export simulation report as PDF"
          >
            {pdfBusy ? (
              <LoaderCircle size={15} className="fSpin" aria-hidden="true" />
            ) : (
              <FileDown size={15} aria-hidden="true" />
            )}
            {pdfBusy ? "Preparing PDF…" : "Export PDF"}
          </button>
          <button type="button" className="fToolBtn fToolBtnAccent" onClick={resetAll}>
            <Plus size={15} aria-hidden="true" />
            New simulation
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="fNotice fNoticeInfo" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{saveNotice}</span>
        </div>
      )}

      {pdfError && (
        <div className="fNotice fNoticeError" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{pdfError}</span>
        </div>
      )}

      {warningCount > 0 && (
        <div className="fNotice fNoticeWarn" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <div>
            {data.failedPersonas > 0 && (
              <p className="fNoticeTitle">
                {data.failedPersonas} persona
                {data.failedPersonas === 1 ? " reaction was" : " reactions were"} dropped after
                repeated provider errors. The analysis below covers the{" "}
                {data.reactions.length} successful reaction{data.reactions.length === 1 ? "" : "s"}.
              </p>
            )}
            {data.warnings.length > 0 && (
              <ul className="fWarnList">
                {data.warnings.slice(0, 4).map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {runParent && (
        <div className="fLineage">
          <GitBranch size={14} aria-hidden="true" />
          <span>
            Pivot from{" "}
            <strong title={runParent.label}>{truncate(stripQuotes(runParent.label), 140)}</strong>
          </span>
        </div>
      )}

      {/* The Sleek Tab Bar */}
      <div className="fTabBar">
        <div className="fTabBarInner" role="tablist" aria-label="Simulation dashboard sections">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`f-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`f-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`fTabBtn ${activeTab === tab.id ? "fTabBtnActive" : ""}`}
            >
              {tab.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content Area */}
      <div
        className="fTabPanel"
        id={`f-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`f-tab-${activeTab}`}
      >
        {activeTab === 1 && <Tab1CompanyIntel companyProfile={data.companyProfile} />}
        {activeTab === 2 && (
          <Tab2MarketLandscape demographicMap={data.demographicMap} baseline={data.baseline} />
        )}
        {activeTab === 3 && <Tab3FocusGroup archetypes={data.archetypes} personas={data.personas} />}
        {activeTab === 4 && (
          <Tab4SimulationResults reactions={data.reactions} archetypes={data.archetypes} />
        )}
        {activeTab === 5 && (
          <Tab5DeepAnalysis
            metrics={data.metrics}
            voices={data.voices}
            diagnosticReport={data.diagnosticReport}
            baseline={data.baseline}
          >
            <OutcomeValidation />
          </Tab5DeepAnalysis>
        )}
        {activeTab === 6 && (
          <Tab6StrategicPlaybook
            strategicPlan={data.strategicPlan}
            diagnosticReport={data.diagnosticReport}
            personaCount={personaTotal}
            archetypes={data.archetypes}
            voices={data.voices}
            onPivot={beginPivot}
          />
        )}
      </div>
    </div>
  );
}
