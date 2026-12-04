import type {
  CompareResponse,
  CreateRunRequest,
  RunSummary,
  SymbolMatch,
} from "../types/api";
import { normalizeSymbolQuery } from "../../shared/companySymbols.js";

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
  return true;
}

const SESSION_STORAGE_KEY = "market_mirror_session_id";
let memorySessionId = "";

/** Anonymous per-browser session UUID (not an account, zero API keys stored). */
export function getOrCreateSessionId(): string {
  if (typeof window !== "undefined") {
    try {
      const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (existing && existing.trim().length >= 8) return existing.trim();
      const created =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_STORAGE_KEY, created);
      return created;
    } catch {
      // Fall through to in-memory ID if localStorage is restricted
    }
  }
  if (!memorySessionId) {
    memorySessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return memorySessionId;
}

export interface BYOKHeaders {
  geminiKey?: string;
  groqKey?: string;
  compatKey?: string;
}

function buildHeaders(byok?: BYOKHeaders): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Session-Id": getOrCreateSessionId(),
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
      "Live backend API URL is not configured for this host. Open 'Backend & Keys' to set your API URL or configure VITE_API_BASE_URL."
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

export async function checkBackendHealth(
  baseOverride?: string,
  timeoutMs = 6000
): Promise<{ ok: boolean; runtime?: string; configured?: boolean; statusCode?: number; error?: string }> {
  const base = (baseOverride !== undefined ? baseOverride : runtimeApiBase).trim().replace(/\/+$/, "");
  const ctrl = new AbortController();
  const timer = globalThis.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(`${base}/api/health`, { signal: ctrl.signal });
    if (!resp.ok) return { ok: false, statusCode: resp.status, error: `HTTP ${resp.status}` };
    const data = await parseJsonSafe<{ status?: string; runtime?: string; configured?: boolean }>(resp);
    return data.status === "ok"
      ? { ok: true, runtime: data.runtime, configured: data.configured, statusCode: resp.status }
      : { ok: false, statusCode: resp.status, error: "Unexpected health payload" };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, error: "Health check timed out (server may be waking up)" };
    }
    return { ok: false, error: err instanceof Error ? err.message : "Connection failed" };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function waitForServerWakeup(opts: {
  baseOverride?: string;
  maxWaitMs?: number;
  pollIntervalMs?: number;
  onTick?: (elapsedSec: number) => void;
  signal?: AbortSignal;
}): Promise<{ ready: boolean; reason?: string }> {
  const maxWaitMs = opts.maxWaitMs ?? 60_000;
  const pollIntervalMs = opts.pollIntervalMs ?? 2_500;
  const started = Date.now();
  let lastError = "Server did not respond";

  while (true) {
    if (opts.signal?.aborted) {
      return { ready: false, reason: "Server wakeup canceled." };
    }
    const elapsedSec = Math.floor((Date.now() - started) / 1000);
    opts.onTick?.(elapsedSec);
    const health = await checkBackendHealth(opts.baseOverride, 5000);
    if (health.ok) {
      return { ready: true };
    }
    lastError = health.error || "Unreachable";
    if (Date.now() - started >= maxWaitMs) {
      return {
        ready: false,
        reason: `Waking up the server timed out after ${Math.round(maxWaitMs / 1000)}s (${lastError}).`,
      };
    }
    await new Promise<void>((resolve) => globalThis.setTimeout(resolve, pollIntervalMs));
  }
}

export async function createLiveRun(
  req: CreateRunRequest,
  byok?: BYOKHeaders,
  signal?: AbortSignal,
): Promise<{ run_id: string; status: string; stream_url: string }> {
  const base = assertBackendAvailable();
  const resp = await fetch(`${base}/api/runs`, {
    method: "POST",
    headers: buildHeaders(byok),
    body: JSON.stringify(req),
    signal,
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
  const resp = await fetch(`${base}/api/runs`, {
    headers: { "X-Session-Id": getOrCreateSessionId() },
  });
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

export async function runServerlessAnalyze(
  req: CreateRunRequest,
  signal?: AbortSignal,
): Promise<{ detail: Record<string, unknown>; compare: CompareResponse }> {
  const resp = await fetch(`${runtimeApiBase}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(String((body as { detail?: string }).detail || `HTTP ${resp.status}`));
  }
  return parseJsonSafe(resp);
}

export async function searchSymbols(query: string, signal?: AbortSignal): Promise<SymbolMatch[]> {
  const clean = normalizeSymbolQuery(query);
  if (clean.length < 1) return [];
  try {
    const resp = await fetch(`${runtimeApiBase}/api/symbols?q=${encodeURIComponent(clean)}&limit=6`, { signal });
    if (!resp.ok) return [];
    const data = await parseJsonSafe<unknown>(resp);
    return Array.isArray(data) ? (data as SymbolMatch[]) : [];
  } catch {
    return [];
  }
}
