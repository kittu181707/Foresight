import type {
  CompareResponse,
  CreateRunRequest,
  RunSummary,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "";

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

export async function createLiveRun(
  req: CreateRunRequest,
  byok?: BYOKHeaders
): Promise<{ run_id: string; status: string; stream_url: string }> {
  const resp = await fetch(`${API_BASE}/api/runs`, {
    method: "POST",
    headers: buildHeaders(byok),
    body: JSON.stringify(req),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(err.detail || `HTTP ${resp.status}`);
  }
  return resp.json();
}

export function getStreamUrl(runId: string): string {
  return `${API_BASE}/api/runs/${runId}/stream`;
}

export async function listLiveRuns(): Promise<RunSummary[]> {
  const resp = await fetch(`${API_BASE}/api/runs`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

export async function fetchRunDetail(runId: string): Promise<Record<string, unknown>> {
  const resp = await fetch(`${API_BASE}/api/runs/${runId}`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

export async function fetchRunCompare(runId: string): Promise<CompareResponse> {
  const resp = await fetch(`${API_BASE}/api/runs/${runId}/compare`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

export async function downloadRunExport(runId: string): Promise<string> {
  const resp = await fetch(`${API_BASE}/api/runs/${runId}/export`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.text();
}
