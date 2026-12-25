import type {
  ActualsInput,
  AdvisorResponse,
  AnalyzeResponse,
  BaselineResponse,
  CompanyIntelResponse,
  GeneratePersonasResponse,
  Persona,
  PersonaArchetype,
  RunDetail,
  RunPayload,
  RunSummary,
  SimulateResponse,
} from "./types";

export class FocusApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "FocusApiError";
    this.status = status;
  }
}

async function readError(response: Response): Promise<FocusApiError> {
  let detail: unknown = null;
  try {
    const data = await response.json();
    detail = data?.detail;
  } catch {
    // Non-JSON error body; fall through to the status message.
  }
  let message = "";
  if (Array.isArray(detail)) {
    message = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "msg" in item) return String(item.msg);
        return JSON.stringify(item);
      })
      .filter(Boolean)
      .join(" ");
  } else if (typeof detail === "string") {
    message = detail.trim();
  }
  if (!message) {
    message =
      response.status === 404
        ? "That resource was not found in this workspace."
        : `The request failed (${response.status}). Please retry.`;
  }
  return new FocusApiError(message, response.status);
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/focus${path}`, {
      cache: "no-store",
      ...init,
      headers: {
        "x-foresight": "workspace",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new FocusApiError(
      "Could not reach the Foresight API. Check that the backend is running, then retry.",
      0,
    );
  }
  if (!response.ok) throw await readError(response);
  return response.json() as Promise<T>;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return call<T>(path, { method: "POST", body: JSON.stringify(body) });
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export function fetchCompanyIntel(companyName: string) {
  return post<CompanyIntelResponse>("/company_intel", { company_name: companyName });
}

export function generatePersonas(input: {
  scenario: string;
  company_profile: CompanyIntelResponse["company_profile"];
  demographic_map: CompanyIntelResponse["demographic_map"];
  persona_count: number;
  custom_archetypes?: PersonaArchetype[];
}) {
  return post<GeneratePersonasResponse>("/generate_personas", input);
}

export function runSimulation(input: {
  company_profile: CompanyIntelResponse["company_profile"];
  scenario: string;
  personas: Persona[];
}) {
  return post<SimulateResponse>("/simulate", input);
}

export function analyzeReactions(input: {
  scenario: string;
  reactions: SimulateResponse["reactions"];
}) {
  return post<AnalyzeResponse>("/analyze", input);
}

export function fetchBaseline(companyName: string) {
  return post<BaselineResponse>("/baseline", { company_name: companyName });
}

export function getStrategicAdvice(input: {
  scenario: string;
  baseline: NonNullable<RunPayload["baseline"]>;
  diagnostic_report: NonNullable<RunPayload["diagnostic_report"]>;
}) {
  return post<AdvisorResponse>("/advisor", input);
}

// ---------------------------------------------------------------------------
// Saved runs
// ---------------------------------------------------------------------------

export function listRuns() {
  return call<RunSummary[]>("/runs");
}

export function saveRun(payload: RunPayload) {
  return post<RunDetail>("/runs", payload);
}

export function getRun(id: string) {
  return call<RunDetail>(`/runs/${encodeURIComponent(id)}`);
}

export function updateRun(id: string, payload: RunPayload) {
  return call<RunDetail>(`/runs/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteRun(id: string) {
  return call<{ deleted: boolean; id: string }>(`/runs/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function putActuals(id: string, actuals: ActualsInput) {
  return call<RunDetail>(`/runs/${encodeURIComponent(id)}/actuals`, {
    method: "PUT",
    body: JSON.stringify({
      observed_churn: actuals.observed_churn,
      observed_nps: actuals.observed_nps,
      notes: actuals.notes.trim(),
    }),
  });
}
