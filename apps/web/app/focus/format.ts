import type {
  ActualsInput,
  GlobalMetrics,
  MarketMetrics,
  PersonaArchetype,
  SimulatedReaction,
  StrategicVerdict,
} from "./types";

export const ARCHETYPE_COLORS = [
  "#6366f1",
  "#34d399",
  "#22d3ee",
  "#f43f5e",
  "#a855f7",
  "#fbbf24",
  "#f87171",
  "#38bdf8",
  "#c084fc",
  "#4ade80",
];

export const CUSTOMER_STATUSES = [
  "Loyal Customer",
  "Casual Buyer",
  "First-Time Buyer",
  "Lapsed/Churned",
  "Prospect",
];

export const PRICE_SENSITIVITIES = ["Low", "Moderate", "High"];
export const FAMILIARITY_LEVELS = ["Low", "Intermediate", "High", "Expert"];

export const VERDICT_CLASS: Record<StrategicVerdict, string> = {
  Proceed: "fVerdictProceed",
  Pivot: "fVerdictPivot",
  Abandon: "fVerdictAbandon",
};

export function normalizeSentiment(value: unknown): string {
  return String(value ?? "").toLowerCase().trim() || "neutral";
}

export function stripQuotes(value: string | null | undefined): string {
  return String(value ?? "").replace(/^"|"$/g, "");
}

export function cleanThemeLabel(label: string): string {
  return label.replace(/\*\*/g, "").replace(/\*/g, "").trim();
}

// Mirrors Oracus' visual helper: first integer in the baseline string, else fallback.
export function extractNumber(str: string | null | undefined, fallback: number): number {
  const match = String(str ?? "").match(/(\d+)/);
  return match ? parseInt(match[0], 10) : fallback;
}

export function archetypeColor(archetypes: PersonaArchetype[], name: string): string {
  const index = archetypes.findIndex((a) => a.archetype_name === name);
  return index >= 0 ? ARCHETYPE_COLORS[index % ARCHETYPE_COLORS.length] : "#8B8FA3";
}

export function voiceText(value: string | string[] | undefined | null): string {
  if (Array.isArray(value)) return value.join(" ");
  return String(value ?? "");
}

export function truncate(text: string, max: number): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, Math.max(0, max - 1)).trimEnd() + "…";
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatMoney(value: number): string {
  return "$" + value.toLocaleString();
}

export function formatSigned(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "0";
  const fixed = digits > 0 ? value.toFixed(digits) : String(Math.round(value));
  return (value > 0 ? "+" : "") + fixed;
}

export interface SentimentStat {
  count: number;
  pct: number;
}

export function buildSentimentStats(reactions: SimulatedReaction[]) {
  const total = reactions.length;
  const counts = { positive: 0, mixed: 0, neutral: 0, negative: 0 };
  for (const item of reactions) {
    const key = normalizeSentiment(item.reaction?.sentiment);
    if (key in counts) counts[key as keyof typeof counts] += 1;
  }
  const pct = (count: number) => (total ? (count / total) * 100 : 0);
  return {
    total,
    positive: { count: counts.positive, pct: pct(counts.positive) },
    mixed: { count: counts.mixed, pct: pct(counts.mixed) },
    neutral: { count: counts.neutral, pct: pct(counts.neutral) },
    negative: { count: counts.negative, pct: pct(counts.negative) },
  };
}

export function buildBehavioralStats(reactions: SimulatedReaction[]) {
  let growth = 0;
  let stable = 0;
  let flight = 0;
  for (const item of reactions) {
    const behavior = String(item.reaction?.behavioral_prediction ?? "")
      .toLowerCase()
      .trim();
    if (behavior === "adopt" || behavior === "increase_engagement") growth += 1;
    else if (behavior === "maintain") stable += 1;
    else if (behavior === "abandon" || behavior === "decrease_engagement") flight += 1;
  }
  return { growth, stable, flight };
}

export function behaviorLabel(value: string | null | undefined): string {
  return String(value ?? "maintain").replace("_", " ");
}

export function filterReactions(
  reactions: SimulatedReaction[],
  filter: string,
): SimulatedReaction[] {
  if (filter === "all") return reactions;
  return reactions.filter((r) => normalizeSentiment(r.reaction?.sentiment) === filter);
}

// ---------------------------------------------------------------------------
// Custom archetype templates
// ---------------------------------------------------------------------------

export function blankArchetype(index = 0): PersonaArchetype {
  return {
    archetype_name: "",
    weight_percentage: 25,
    min_age: 25,
    max_age: 45,
    min_income: 40000,
    max_income: 90000,
    category_familiarity: "Intermediate",
    price_sensitivity: "Moderate",
    customer_status: "Casual Buyer",
    core_pain_points: ["Price and perceived value"],
  };
}

export function defaultArchetypeTemplate(
  companyName: string,
  painPoints: string[],
): PersonaArchetype[] {
  const pains = painPoints.map((p) => p.trim()).filter(Boolean);
  const first = pains[0] || "Price and perceived value";
  const second = pains[1] || "Limited time and switching costs";
  return [
    {
      archetype_name: "Loyal Advocates",
      weight_percentage: 30,
      min_age: 28,
      max_age: 55,
      min_income: 55000,
      max_income: 140000,
      category_familiarity: "High",
      price_sensitivity: "Low",
      customer_status: "Loyal Customer",
      core_pain_points: [first, "Fear of losing existing benefits"],
    },
    {
      archetype_name: "Value Seekers",
      weight_percentage: 30,
      min_age: 22,
      max_age: 45,
      min_income: 30000,
      max_income: 70000,
      category_familiarity: "Intermediate",
      price_sensitivity: "High",
      customer_status: "Casual Buyer",
      core_pain_points: [second, "Rising subscription costs"],
    },
    {
      archetype_name: "Premium Power Users",
      weight_percentage: 20,
      min_age: 30,
      max_age: 60,
      min_income: 90000,
      max_income: 220000,
      category_familiarity: "Expert",
      price_sensitivity: "Low",
      customer_status: "Loyal Customer",
      core_pain_points: ["Demand for advanced features", first],
    },
    {
      archetype_name: "Curious Prospects",
      weight_percentage: 20,
      min_age: 18,
      max_age: 35,
      min_income: 25000,
      max_income: 65000,
      category_familiarity: "Low",
      price_sensitivity: "High",
      customer_status: "Prospect",
      core_pain_points: ["Uncertain return on investment", `${companyName} feels unfamiliar`],
    },
  ];
}

export function normalizeWeights(archetypes: PersonaArchetype[]): PersonaArchetype[] {
  // The backend rescales weights too; mirroring it locally keeps previews honest.
  const usable = archetypes.filter((a) => Number(a.weight_percentage) > 0);
  const total = usable.reduce((sum, a) => sum + Number(a.weight_percentage), 0);
  if (!usable.length || total <= 0) return archetypes;
  const scaled = archetypes.map((a) => {
    const raw = (Number(a.weight_percentage) || 0) / total;
    return { ...a, weight_percentage: Math.max(1, Math.round(raw * 100)) };
  });
  const diff = 100 - scaled.reduce((sum, a) => sum + a.weight_percentage, 0);
  if (diff !== 0 && scaled.length) {
    const target = scaled.reduce((best, a, idx) =>
      a.weight_percentage > scaled[best].weight_percentage ? idx : best,
    0);
    scaled[target] = {
      ...scaled[target],
      weight_percentage: Math.max(1, scaled[target].weight_percentage + diff),
    };
  }
  return scaled;
}

export function archetypeWeightTotal(archetypes: PersonaArchetype[]): number {
  return archetypes.reduce((sum, a) => sum + (Number(a.weight_percentage) || 0), 0);
}

// ---------------------------------------------------------------------------
// Actuals validation
// ---------------------------------------------------------------------------

export function validateActualsInput(input: ActualsInput): string | null {
  if (input.observed_churn !== null) {
    if (!Number.isFinite(input.observed_churn) || input.observed_churn < 0 || input.observed_churn > 100)
      return "Observed churn must be between 0 and 100%.";
  }
  if (input.observed_nps !== null) {
    if (!Number.isFinite(input.observed_nps) || input.observed_nps < -100 || input.observed_nps > 100)
      return "Observed NPS must be between -100 and +100.";
  }
  if ((input.notes ?? "").length > 1000) return "Notes must be 1,000 characters or fewer.";
  return null;
}

export function actualsEmpty(input: ActualsInput): boolean {
  return (
    input.observed_churn === null &&
    input.observed_nps === null &&
    !String(input.notes ?? "").trim()
  );
}

export interface OutcomeComparison {
  npsDelta: number | null;
  churnDelta: number | null;
  simulatedNps: number | null;
  simulatedChurn: number | null;
  observedNps: number | null;
  observedChurn: number | null;
}

export function compareOutcomes(
  metrics: MarketMetrics | null | undefined,
  actuals: { observed_churn?: number | null; observed_nps?: number | null } | null | undefined,
): OutcomeComparison {
  const gm: Partial<GlobalMetrics> | undefined = metrics?.global_metrics;
  const simulatedNps =
    typeof gm?.net_promoter_score === "number" ? gm.net_promoter_score : null;
  const simulatedChurn =
    typeof gm?.churn_risk_rate === "number" ? gm.churn_risk_rate * 100 : null;
  const observedNps = typeof actuals?.observed_nps === "number" ? actuals.observed_nps : null;
  const observedChurn =
    typeof actuals?.observed_churn === "number" ? actuals.observed_churn : null;
  return {
    npsDelta: observedNps !== null && simulatedNps !== null ? observedNps - simulatedNps : null,
    churnDelta:
      observedChurn !== null && simulatedChurn !== null ? observedChurn - simulatedChurn : null,
    simulatedNps,
    simulatedChurn,
    observedNps,
    observedChurn,
  };
}

export function slugify(value: string): string {
  return (
    String(value ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "company"
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "Something went wrong. Please retry.";
}
