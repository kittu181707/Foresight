import type { SymbolMatch } from "../src/types/api";

export const featuredCompanies: readonly (SymbolMatch & { logo_url: string; aliases: string[] })[];
export const supportedExchanges: readonly string[];
export function listingKey(listing: SymbolMatch): string;
export function listingTicker(listing: SymbolMatch): string;
export function normalizeSymbolQuery(query: string): string;
export function parseSymbolQuery(query: string): { exchange: string | null; text: string };
export function yahooTicker(ticker: string): string;
export function rankSymbolMatches(query: string, liveMatches?: SymbolMatch[], limit?: number): SymbolMatch[];
