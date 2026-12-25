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
  Users,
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
import {
  LiftCard,
  SharedTabs,
  StatusPill,
  TabPanel,
  type TabItem,
  type Tone,
} from "../motion-ui";

function verdictTone(verdict?: string | null): Tone {
  if (verdict === "Proceed") return "positive";
  if (verdict === "Abandon") return "rose";
  return "amber";
}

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
  const [activeTab, setActiveTab] = useState("1");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab("1");
  }, [viewNonce]);

  const profile = data.companyProfile;
  if (!profile) {
    return (
      <div className="fScreen fCenterCol fFadeIn">
        <LiftCard accent="cobalt" padding="lg" style={{ maxWidth: 460 }}>
          <h2 className="fSectionTitle">Simulation data missing</h2>
          <p className="fSectionText fMt1">
            This run has no company profile attached. Start a new simulation to
            build one.
          </p>
          <button
            type="button"
            className="primary fs-btn fs-btn-primary fMt4"
            onClick={resetAll}
          >
            <Plus size={16} aria-hidden="true" />
            New simulation
          </button>
        </LiftCard>
      </div>
    );
  }

  const personaTotal = data.personas.length || personaCount;
  const scores = data.metrics?.global_metrics;
  const hasPlan = Boolean(data.strategicPlan);
  const warningCount = data.warnings.length + (data.failedPersonas > 0 ? 1 : 0);
  const verdict = data.strategicPlan?.overall_strategy?.strategic_verdict;

  const tabItems: TabItem[] = [
    { id: "1", label: "Company Intel", controls: "f-panel-1" },
    { id: "2", label: "Market Landscape", controls: "f-panel-2" },
    { id: "3", label: "Focus Group", controls: "f-panel-3" },
    {
      id: "4",
      label: "Simulation Results",
      badge: data.reactions.length || undefined,
      controls: "f-panel-4",
    },
    { id: "5", label: "Deep Analysis", controls: "f-panel-5" },
    { id: "6", label: "Strategic Playbook", controls: "f-panel-6" },
  ];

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
    <div className="fDashboard fs-stack fFadeIn" style={{ gap: 18 }}>
      <div
        className="fs-run-header"
        style={{ marginBottom: 0, paddingBottom: 14 }}
      >
        <div className="fs-run-header-top">
          <div style={{ minWidth: 0 }}>
            <div className="fs-row fs-wrap" style={{ gap: 8, marginBottom: 4 }}>
              <span className="fs-kicker">Focus report</span>
              {verdict && (
                <StatusPill tone={verdictTone(verdict)} dot>
                  {verdict}
                </StatusPill>
              )}
              {runId && (
                <StatusPill tone="neutral">Run #{runId.slice(0, 8)}</StatusPill>
              )}
            </div>
            <h1 className="fs-page-title">
              {profile.company_name || companyName || "Loading…"}
            </h1>
            <div className="fs-row fs-wrap" style={{ gap: 10, marginTop: 6 }}>
              <StatusPill
                tone="cobalt"
                icon={<Users size={12} aria-hidden="true" />}
              >
                {personaTotal} AI Personas
              </StatusPill>
              <span className="fs-kpi-sub" role="status" aria-live="polite">
                {saveState.status === "saving" && (
                  <span className="fs-row" style={{ gap: 5 }}>
                    <LoaderCircle
                      size={13}
                      className="fSpin"
                      aria-hidden="true"
                    />
                    Saving to workspace…
                  </span>
                )}
                {saveState.status === "saved" && (
                  <span
                    className="fs-row"
                    style={{ gap: 5, color: "var(--emerald-ink)" }}
                  >
                    <Check size={13} aria-hidden="true" />
                    Saved{created ? ` · ${formatDate(created)}` : ""}
                    {updated && updated !== created
                      ? ` (updated ${formatDate(updated)})`
                      : ""}
                  </span>
                )}
                {saveState.status === "error" && (
                  <span
                    className="fs-row"
                    style={{ gap: 6, color: "var(--rose-ink)" }}
                  >
                    <AlertTriangle size={13} aria-hidden="true" />
                    {saveState.error || "Could not save this run."}
                    <button
                      type="button"
                      className="fs-btn fs-btn-secondary fs-btn-sm"
                      onClick={() => void saveCurrentRun()}
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      Retry
                    </button>
                  </span>
                )}
                {saveState.status === "idle" && (
                  <span className="fs-row" style={{ gap: 6 }}>
                    <Clock size={13} aria-hidden="true" />
                    {hasPlan ? "Unsaved run" : "Complete pipeline to save"}
                    {hasPlan && (
                      <button
                        type="button"
                        className="fs-btn fs-btn-secondary fs-btn-sm"
                        onClick={() => void saveCurrentRun()}
                      >
                        <Download size={12} aria-hidden="true" />
                        Save run
                      </button>
                    )}
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="fs-row fs-wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              onClick={() => setHistoryOpen(true)}
              aria-label="Open saved simulations"
            >
              <History size={14} aria-hidden="true" />
              History{runs.length > 0 ? ` (${runs.length})` : ""}
            </button>
            <button
              type="button"
              className="secondary fs-btn fs-btn-secondary fs-btn-sm"
              onClick={() => void handleExport()}
              disabled={!hasPlan || pdfBusy}
              aria-label="Export simulation report as PDF"
            >
              {pdfBusy ? (
                <LoaderCircle size={14} className="fSpin" aria-hidden="true" />
              ) : (
                <FileDown size={14} aria-hidden="true" />
              )}
              {pdfBusy ? "Preparing PDF…" : "Export PDF"}
            </button>
            <button
              type="button"
              className="primary fs-btn fs-btn-primary fs-btn-sm"
              onClick={resetAll}
            >
              <Plus size={14} aria-hidden="true" />
              New simulation
            </button>
          </div>
        </div>
      </div>

      {saveNotice && (
        <div className="fs-callout" data-tone="cobalt" role="status">
          <AlertTriangle
            size={15}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>{saveNotice}</span>
        </div>
      )}

      {pdfError && (
        <div className="fs-callout" data-tone="rose" role="alert">
          <AlertTriangle
            size={15}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>{pdfError}</span>
        </div>
      )}

      {warningCount > 0 && (
        <div className="fs-callout" data-tone="amber" role="status">
          <AlertTriangle
            size={15}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <div>
            {data.failedPersonas > 0 && (
              <p style={{ fontWeight: 600 }}>
                {data.failedPersonas} persona
                {data.failedPersonas === 1
                  ? " reaction was"
                  : " reactions were"}{" "}
                dropped after repeated provider errors. Analysis covers the{" "}
                {data.reactions.length} successful reaction
                {data.reactions.length === 1 ? "" : "s"}.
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
        <div className="fs-callout" data-tone="violet">
          <GitBranch
            size={14}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>
            Pivot from{" "}
            <strong title={runParent.label}>
              {truncate(stripQuotes(runParent.label), 140)}
            </strong>
          </span>
        </div>
      )}

      {scores && activeTab !== "5" && (
        <div className="signal-summary" aria-label="Simulated indicators">
          {(
            [
              ["Simulated NPS", scores.net_promoter_score, false],
              ["Churn risk", scores.churn_risk_rate, true],
              ["Acquisition potential", scores.acquisition_potential, true],
            ] as const
          ).map(([label, value, rate]) => (
            <button
              type="button"
              key={label}
              onClick={() => setActiveTab("5")}
              title="Open deep analysis"
            >
              <span>{label}</span>
              <strong>
                {Number.isFinite(value)
                  ? rate
                    ? Math.round(value * 100) + "%"
                    : Math.round(value)
                  : "—"}
              </strong>
              {Number.isFinite(value) && (
                <meter
                  aria-label={label}
                  min={rate ? 0 : -100}
                  max={rate ? 1 : 100}
                  value={value}
                />
              )}
            </button>
          ))}
        </div>
      )}
      <SharedTabs
        items={tabItems.map((item) => ({ ...item, tabId: "f-tab-" + item.id }))}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel="Simulation dashboard sections"
        layoutId={`focus-tabs-${runId || "live"}`}
        rightSlot={
          <span className="fs-tabular">
            {data.archetypes.length} archetypes · {personaTotal} profiles
          </span>
        }
      />

      {scenario && (
        <div className="fs-banner-scenario">
          <div style={{ minWidth: 0 }}>
            <span className="fs-kicker" style={{ marginRight: 10 }}>
              Scenario tested
            </span>
            <span>{stripQuotes(scenario)}</span>
          </div>
        </div>
      )}

      <TabPanel
        panelId={"f-panel-" + activeTab}
        activeKey={activeTab}
        ariaLabelledBy={`f-tab-${activeTab}`}
        className="fTabPanel"
      >
        {activeTab === "1" && (
          <Tab1CompanyIntel companyProfile={data.companyProfile} />
        )}
        {activeTab === "2" && (
          <Tab2MarketLandscape
            demographicMap={data.demographicMap}
            baseline={data.baseline}
          />
        )}
        {activeTab === "3" && (
          <Tab3FocusGroup
            archetypes={data.archetypes}
            personas={data.personas}
          />
        )}
        {activeTab === "4" && (
          <Tab4SimulationResults
            reactions={data.reactions}
            archetypes={data.archetypes}
          />
        )}
        {activeTab === "5" && (
          <Tab5DeepAnalysis
            metrics={data.metrics}
            voices={data.voices}
            diagnosticReport={data.diagnosticReport}
            baseline={data.baseline}
          >
            <OutcomeValidation />
          </Tab5DeepAnalysis>
        )}
        {activeTab === "6" && (
          <Tab6StrategicPlaybook
            strategicPlan={data.strategicPlan}
            diagnosticReport={data.diagnosticReport}
            personaCount={personaTotal}
            archetypes={data.archetypes}
            voices={data.voices}
            onPivot={beginPivot}
          />
        )}
      </TabPanel>
    </div>
  );
}
