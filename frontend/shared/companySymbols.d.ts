import type { SymbolMatch } from "../src/types/api";

export const featuredCompanies: readonly (SymbolMatch & { logo_url: string; aliases: string[] })[];
export function normalizeSymbolQuery(query: string): string;
export function rankSymbolMatches(query: string, liveMatches?: SymbolMatch[], limit?: number): SymbolMatch[];
