import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import type {
  Actuals,
  BaselineContext,
  CompanyProfile,
  DemographicMap,
  DiagnosticReport,
  MarketMetrics,
  StrategicPlan,
} from "./types";
import {
  cleanThemeLabel,
  compareOutcomes,
  formatDate,
  formatSigned,
  slugify,
  stripQuotes,
  voiceText,
} from "./format";

export interface FocusReportInput {
  companyProfile: CompanyProfile | null;
  demographicMap: DemographicMap | null;
  baseline: BaselineContext | null;
  metrics: MarketMetrics | null;
  diagnosticReport: DiagnosticReport | null;
  voices: Record<string, string | string[]> | null;
  strategicPlan: StrategicPlan | null;
  actuals: Actuals | null;
  scenario: string;
  runId: string | null;
  created: string | null;
  generatedAt: string;
}

const INK = "#0F172A";
const MUTED = "#5B6478";
const BLUE = "#2563EB";
const LINE = "#DCE3EE";
const SOFT = "#F1F5FB";

function heading(text: string): Content {
  return {
    text,
    margin: [0, 16, 0, 6],
    fontSize: 12,
    bold: true,
    color: BLUE,
  };
}

function subheading(text: string): Content {
  return {
    text,
    margin: [0, 10, 0, 4],
    fontSize: 10.5,
    bold: true,
    color: INK,
  };
}

function body(text: string, color: string = INK): Content {
  return {
    text: text || "—",
    margin: [0, 0, 0, 5],
    fontSize: 9.5,
    color,
    lineHeight: 1.3,
  };
}

function labelValue(label: string, value: string): Content {
  return {
    text: [
      { text: label + ": ", bold: true, color: INK },
      { text: value || "—", color: MUTED },
    ],
    margin: [0, 0, 0, 4],
    fontSize: 9.5,
  };
}

function makeTable(
  headers: string[],
  rows: string[][],
  widths: Array<string | number>,
): Content {
  return {
    table: {
      headerRows: 1,
      widths,
      body: [
        headers.map((text) => ({
          text,
          bold: true,
          color: "#FFFFFF",
          fillColor: INK,
          fontSize: 8.5,
          margin: [4, 5, 4, 5] as [number, number, number, number],
        })),
        ...rows.map((row, rowIndex) =>
          row.map((text) => ({
            text: text || "—",
            color: INK,
            fillColor: rowIndex % 2 ? SOFT : "#FFFFFF",
            fontSize: 8.5,
            margin: [4, 5, 4, 5] as [number, number, number, number],
          })),
        ),
      ],
    },
    layout: {
      hLineColor: () => LINE,
      vLineColor: () => LINE,
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
    },
  };
}

function buildContent(input: FocusReportInput): Content[] {
  const content: Content[] = [];
  const {
    companyProfile,
    demographicMap,
    baseline,
    metrics,
    diagnosticReport,
    voices,
    strategicPlan,
    actuals,
    scenario,
    runId,
    created,
  } = input;

  content.push({
    text: "FORESIGHT    /    STRATEGIC SIMULATION REPORT",
    color: BLUE,
    characterSpacing: 1.5,
    fontSize: 8.5,
    bold: true,
  });
  content.push({
    text: companyProfile?.company_name || "Company",
    margin: [0, 10, 0, 4],
    fontSize: 22,
    bold: true,
    color: INK,
  });
  content.push({
    text: `Scenario tested: ${stripQuotes(scenario) || "—"}`,
    fontSize: 10,
    color: MUTED,
    margin: [0, 0, 0, 4],
  });
  const metaParts: string[] = [];
  if (runId) metaParts.push(`Run ${runId}`);
  if (created) metaParts.push(`Simulated ${formatDate(created)}`);
  metaParts.push(`Exported ${formatDate(input.generatedAt)}`);
  content.push({ text: metaParts.join("  ·  "), fontSize: 8.5, color: MUTED });

  if (companyProfile) {
    content.push(heading("Company Intelligence"));
    content.push(body(companyProfile.product_description));
    content.push(labelValue("Market position", companyProfile.market_position));
    content.push(labelValue("Pricing model", companyProfile.pricing_model));
    content.push(labelValue("Target audience", companyProfile.target_audience));
    content.push(labelValue("Key competitors", companyProfile.key_competitors.join(", ")));
    content.push(labelValue("Products & services", companyProfile.list_of_products.join(", ")));
    content.push(
      labelValue("Core pain points solved", companyProfile.core_pain_points_solved.join("; ")),
    );
    content.push(labelValue("Unique value proposition", companyProfile.unique_value_proposition));
  }

  if (demographicMap) {
    content.push(heading("Audience Demographics"));
    content.push(labelValue("Age & gender profile", demographicMap.age_distribution));
    content.push(labelValue("Income & spending", demographicMap.income_distribution));
    content.push(labelValue("Geographic concentration", demographicMap.geographic_trends));
    content.push(labelValue("Price sensitivity", demographicMap.price_sensitivity));
    content.push(labelValue("Behavioral segments", demographicMap.behavioral_segments.join("; ")));
  }

  if (baseline) {
    content.push(heading("Company Baseline"));
    content.push(labelValue("Estimated annual churn", baseline.current_estimated_churn));
    content.push(labelValue("Estimated current NPS", baseline.current_estimated_nps));
    content.push(labelValue("Revenue context", baseline.current_revenue_context));
    content.push(labelValue("Recent market moves", baseline.recent_market_moves));
    if (baseline.key_baseline_sources?.length) {
      content.push(labelValue("Baseline sources", baseline.key_baseline_sources.join("; ")));
    }
  }

  if (metrics) {
    const gm = metrics.global_metrics;
    content.push(heading("Simulated Market Indicators"));
    content.push(
      makeTable(
        ["Indicator", "Simulated value"],
        [
          ["Net Promoter Score", formatSigned(gm.net_promoter_score)],
          ["Churn risk rate", `${(gm.churn_risk_rate * 100).toFixed(1)}%`],
          [
            "Market polarization (std dev)",
            `${Number(gm.polarization_index_std_dev).toFixed(2)} — ${
              gm.is_highly_polarized_bimodal ? "Bimodal split" : "Consensus"
            }`,
          ],
          ["Loyalty paradox rate", `${(gm.loyalty_paradox_rate * 100).toFixed(1)}%`],
          [
            "Revenue-weighted sentiment",
            formatSigned(gm.revenue_weighted_sentiment, 2),
          ],
          [
            "Income vs. sentiment correlation",
            formatSigned(gm.income_sentiment_correlation, 2),
          ],
          [
            "Acquisition / win-back potential",
            `${(gm.acquisition_potential * 100).toFixed(0)}% / ${(gm.win_back_rate * 100).toFixed(0)}%`,
          ],
        ],
        ["*", 150],
      ),
    );

    const segments = Object.entries(metrics.segment_metrics || {});
    if (segments.length) {
      content.push(subheading("Segment breakdown"));
      content.push(
        makeTable(
          ["Segment", "Size", "Avg sentiment", "Churn", "Median WTP", "Status"],
          segments.map(([name, seg]) => [
            name,
            `${(seg.size_percentage * 100).toFixed(0)}%`,
            `${seg.avg_sentiment > 0 ? "+" : ""}${seg.avg_sentiment.toFixed(2)}`,
            `${(seg.churn_rate * 100).toFixed(0)}%`,
            typeof seg.median_willingness_to_pay === "number"
              ? `$${seg.median_willingness_to_pay.toFixed(2)}`
              : String(seg.median_willingness_to_pay || "—"),
            seg.pre_calculated_status || "—",
          ]),
          ["*", 34, 58, 40, 52, 62],
        ),
      );
    }
  }

  if (diagnosticReport) {
    content.push(heading("Executive Diagnostic"));
    content.push(body(diagnosticReport.situation_assessment));
    if (diagnosticReport.headline_findings?.length) {
      content.push(subheading("Key findings"));
      diagnosticReport.headline_findings.forEach((finding, idx) => {
        content.push(body(`${idx + 1}. ${finding}`));
      });
    }
    if (diagnosticReport.segment_classifications?.length) {
      content.push(subheading("Segment risk matrix"));
      content.push(
        makeTable(
          ["Segment", "Status", "Headline"],
          diagnosticReport.segment_classifications.map((item) => [
            item.segment_name,
            item.status.replace(/_/g, " "),
            item.headline,
          ]),
          ["*", 70, "*"],
        ),
      );
    }
  }

  if (voices && Object.keys(voices).length) {
    content.push(heading("Dominant Market Themes"));
    Object.entries(voices).forEach(([theme, quote]) => {
      content.push(subheading(cleanThemeLabel(theme)));
      content.push(body(`"${voiceText(quote)}"`, MUTED));
    });
  }

  if (strategicPlan) {
    const overall = strategicPlan.overall_strategy;
    content.push(heading("Strategic Verdict"));
    content.push({
      text: [
        { text: `${overall.strategic_verdict}  —  `, bold: true, color: BLUE, fontSize: 12 },
        { text: stripQuotes(strategicPlan.advisor_message), color: INK, fontSize: 9.5 },
      ],
      margin: [0, 0, 0, 6],
      lineHeight: 1.3,
    });
    content.push(labelValue("Strategic rationale", overall.strategic_rationale));

    if (strategicPlan.delta_analysis?.metrics_comparison?.length) {
      content.push(subheading("Baseline vs. simulated impact"));
      content.push(
        makeTable(
          ["Metric", "Baseline", "Simulated", "Delta", "Severity"],
          strategicPlan.delta_analysis.metrics_comparison.map((item) => [
            item.metric,
            item.current_baseline,
            item.simulated_outcome,
            item.delta,
            item.severity,
          ]),
          ["*", "*", "*", 74, 48],
        ),
      );
      if (strategicPlan.delta_analysis.net_assessment) {
        content.push(body(`Net assessment: ${strategicPlan.delta_analysis.net_assessment}`));
      }
    }

    const advice = strategicPlan.segment_specific_advice || [];
    if (advice.length) {
      content.push(heading("Profit-Optimized Segment Playbook"));
      advice.forEach((item, idx) => {
        content.push(subheading(`${idx + 1}. ${item.segment_name}`));
        content.push(labelValue("Current status", item.current_status_insight));
        content.push(labelValue("Simulated impact", item.simulated_impact));
        content.push(labelValue("Recommended approach", item.recommended_approach));
        content.push(labelValue("Profit consideration", item.profit_consideration));
      });
    }

    const revised = stripQuotes(strategicPlan.revised_scenario).trim();
    if (revised && revised !== "None") {
      content.push(heading("Suggested Pivot Strategy"));
      content.push(body(revised));
    }

    if (overall.key_tradeoffs?.length) {
      content.push(heading("Key Tradeoffs to Consider"));
      overall.key_tradeoffs.forEach((tradeoff) => content.push(body(`• ${tradeoff}`)));
    }

    if (overall.profit_optimization_notes) {
      content.push(heading("Profit Optimization Note"));
      content.push(body(overall.profit_optimization_notes));
    }
  }

  if (metrics) {
    content.push(heading("Real-World Outcome Validation"));
    const outcome = compareOutcomes(metrics, actuals);
    const hasAnything = Boolean(
      outcome.observedNps !== null ||
        outcome.observedChurn !== null ||
        String(actuals?.notes ?? "").trim(),
    );
    if (!hasAnything) {
      content.push(body("No real-world outcomes have been recorded for this run yet.", MUTED));
    } else {
      if (actuals?.recorded_at) {
        content.push(
          body(`Recorded ${formatDate(actuals.recorded_at)}`, MUTED),
        );
      }
      content.push(
        makeTable(
          ["Outcome", "Simulated", "Observed", "Difference"],
          [
            [
              "Net Promoter Score",
              outcome.simulatedNps === null ? "—" : formatSigned(outcome.simulatedNps),
              outcome.observedNps === null ? "Not recorded" : formatSigned(outcome.observedNps),
              outcome.npsDelta === null ? "—" : `${formatSigned(outcome.npsDelta)} pts`,
            ],
            [
              "Annual churn",
              outcome.simulatedChurn === null
                ? "—"
                : `${outcome.simulatedChurn.toFixed(1)}%`,
              outcome.observedChurn === null
                ? "Not recorded"
                : `${outcome.observedChurn.toFixed(1)}%`,
              outcome.churnDelta === null
                ? "—"
                : `${formatSigned(outcome.churnDelta, 1)} pp`,
            ],
          ],
          ["*", 86, 86, 86],
        ),
      );
      content.push({
        text: "Simulated churn is the share of existing users predicted to reduce engagement or abandon; observed churn is the reported annual rate. Treat the comparison as directional.",
        fontSize: 8,
        color: MUTED,
        margin: [0, 5, 0, 0],
      });
      const notes = String(actuals?.notes ?? "").trim();
      if (notes) content.push(labelValue("Notes / data source", notes));
    }
  }

  return content;
}

export async function downloadFocusReport(input: FocusReportInput): Promise<void> {
  const content = buildContent(input);
  const company = input.companyProfile?.company_name || "company";
  const filename = `foresight-focus-${slugify(company)}${input.runId ? `-${input.runId.slice(0, 8)}` : ""}.pdf`;
  const footerText = [
    "Foresight  /  Foresight Focus",
    input.runId ? `Run ${input.runId}` : null,
    formatDate(input.generatedAt),
  ]
    .filter(Boolean)
    .join("  ·  ");

  const [pdf, fonts] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);

  const doc: TDocumentDefinitions = {
    info: {
      title: `${company} — Foresight simulation report`,
      subject: stripQuotes(input.scenario).slice(0, 240),
      creator: "Foresight · Foresight Focus",
    },
    pageSize: "A4",
    pageMargins: [42, 44, 42, 52],
    defaultStyle: { fontSize: 9.5, color: INK, lineHeight: 1.26 },
    content,
    footer: (page, total) => ({
      columns: [
        { text: footerText, fontSize: 7.5, color: MUTED, margin: [42, 0, 0, 0] },
        {
          text: `Page ${page} of ${total}`,
          alignment: "right",
          fontSize: 7.5,
          color: MUTED,
          margin: [0, 0, 42, 0],
        },
      ],
    }),
  };

  await new Promise<void>((resolve, reject) => {
    try {
      pdf.default
        .createPdf(doc, undefined, undefined, fonts.default)
        .download(filename, () => resolve());
    } catch (error) {
      reject(error);
    }
  });
}
