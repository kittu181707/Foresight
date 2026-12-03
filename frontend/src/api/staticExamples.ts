import type { CompareResponse, StaticExampleSummary } from "../types/api";
import { useMarketMirrorStore } from "../store/useMarketMirrorStore";

const BASE = `${import.meta.env.BASE_URL || "/"}prebaked`;

/** Real pre-recorded runs shipped with the frontend (exported from backend/data/prebaked_runs.db). Works without any backend. */
export async function listStaticExamples(): Promise<StaticExampleSummary[]> {
  const resp = await fetch(`${BASE}/index.json`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = (await resp.json()) as unknown;
  return Array.isArray(data) ? (data as StaticExampleSummary[]) : [];
}

export async function loadStaticExample(id: string): Promise<void> {
  const resp = await fetch(`${BASE}/${encodeURIComponent(id)}.json`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const payload = (await resp.json()) as { detail: Record<string, unknown>; compare: CompareResponse | null };
  useMarketMirrorStore.getState().hydrateLoadedRun(payload.detail, payload.compare);
}
