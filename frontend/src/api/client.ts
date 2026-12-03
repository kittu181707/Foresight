import type {
  CompareResponse,
  CreateRunRequest,
  RunSummary,
  SymbolMatch,
} from "../types/api";

export const ENV_API_BASE = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ""
)
  .trim()
  .replace(/\/+$/, "");

let runtimeApiBase = ENV_API_BASE;

export function getApiBase(): string {
  return runtimeApiBase;
}

export function setApiBase(url: string): void {
  runtimeApiBase = url.trim().replace(/\/+$/, "");
}

export function isBackendConfiguredForHost(): boolean {
  if (runtimeApiBase) return true;
  if (typeof window === "undefined") return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export interface BYOKHeaders {
  geminiKey?: string;
  groqKey?: string;
  compatKey?: string;
}

function buildHeaders(byok?: BYOKHeaders): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (byok?.geminiKey?.trim()) {
    headers["X-Gemini-Key"] = byok.geminiKey.trim();
  }
  if (byok?.groqKey?.trim()) {
    headers["X-Groq-Key"] = byok.groqKey.trim();
  }
  if (byok?.compatKey?.trim()) {
    headers["X-OpenAI-Compat-Key"] = byok.compatKey.trim();
  }
  return headers;
}

function assertBackendAvailable(): string {
  if (!isBackendConfiguredForHost()) {
    throw new Error(
      "Live backend API URL is not configured for this deployment. Open 'Backend & Keys' to set your backend URL (e.g. AWS or Render API) or configure VITE_API_BASE_URL."
    );
  }
  return runtimeApiBase;
}

async function parseJsonSafe<T>(resp: Response): Promise<T> {
  const ctype = resp.headers.get("content-type") || "";
  if (!ctype.includes("application/json")) {
    throw new Error(
      "Backend returned non-JSON response (verify VITE_API_BASE_URL / Backend API URL points to the FastAPI server)."
    );
  }
  return (await resp.json()) as T;
}

export async function checkBackendHealth(baseOverride?: string): Promise<{ ok: boolean; error?: string }> {
  const base = (baseOverride !== undefined ? baseOverride : runtimeApiBase).trim().replace(/\/+$/, "");
  if (!base && !isBackendConfiguredForHost()) {
    return { ok: false, error: "Backend API URL not configured" };
  }
  try {
    const resp = await fetch(`${base}/api/health`);
    if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
    const data = await parseJsonSafe<{ status?: string }>(resp);
    return data.status === "ok" ? { ok: true } : { ok: false, error: "Unexpected health payload" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Connection failed" };
  }
}

export async function createLiveRun(
  req: CreateRunRequest,
  byok?: BYOKHeaders
): Promise<{ run_id: string; status: string; stream_url: string }> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs`, {
    method: "POST",
    headers: buildHeaders(byok),
    body: JSON.stringify(req),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(err.detail || `HTTP ${resp.status}`);
  }
  return parseJsonSafe(resp);
}

export function getStreamUrl(runId: string): string {
  return `${runtimeApiBase}/api/runs/${runId}/stream`;
}

export async function listLiveRuns(): Promise<RunSummary[]> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parseJsonSafe(resp);
}

export async function fetchRunDetail(runId: string): Promise<Record<string, unknown>> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs/${runId}`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parseJsonSafe(resp);
}

export async function fetchRunCompare(runId: string): Promise<CompareResponse> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs/${runId}/compare`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parseJsonSafe(resp);
}

export async function downloadRunExport(runId: string): Promise<string> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs/${runId}/export`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.text();
}

export async function searchSymbols(query: string): Promise<SymbolMatch[]> {
  const clean = query.trim();
  if (clean.length < 1 || !isBackendConfiguredForHost()) return [];
  try {
    const resp = await fetch(`${runtimeApiBase}/api/symbols?q=${encodeURIComponent(clean)}&limit=8`);
    if (!resp.ok) return [];
    const data = await parseJsonSafe<unknown>(resp);
    return Array.isArray(data) ? (data as SymbolMatch[]) : [];
  } catch {
    return [];
  }
}
