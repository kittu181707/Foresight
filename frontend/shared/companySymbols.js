const logoBase = "https://s3-symbol-logo.tradingview.com";

// Popular listings for instant suggestions; live search supplements this list.
export const featuredCompanies = [
  ["AAPL", "Apple Inc.", "NASDAQ", "apple"],
  ["NVDA", "NVIDIA Corporation", "NASDAQ", "nvidia"],
  ["MSFT", "Microsoft Corporation", "NASDAQ", "microsoft"],
  ["AMZN", "Amazon.com, Inc.", "NASDAQ", "amazon"],
  ["GOOGL", "Alphabet Inc.", "NASDAQ", "alphabet", ["Google"]],
  ["NFLX", "Netflix, Inc.", "NASDAQ", "netflix"],
  ["TSLA", "Tesla, Inc.", "NASDAQ", "tesla"],
  ["META", "Meta Platforms, Inc.", "NASDAQ", "meta-platforms", ["Facebook", "Instagram"]],
  ["AMD", "Advanced Micro Devices, Inc.", "NASDAQ", "advanced-micro-devices"],
  ["ADBE", "Adobe Inc.", "NASDAQ", "adobe"],
  ["ABNB", "Airbnb, Inc.", "NASDAQ", "airbnb"],
  ["SPOT", "Spotify Technology S.A.", "NYSE", "spotify-technology"],
  ["DIS", "The Walt Disney Company", "NYSE", "walt-disney"],
  ["JPM", "JPMorgan Chase & Co.", "NYSE", "jpmorgan-chase"],
  ["CRM", "Salesforce, Inc.", "NYSE", "salesforce"],
  ["UBER", "Uber Technologies, Inc.", "NYSE", "uber"],
].map(([symbol, name, exchange, logo, aliases = []]) => ({
  symbol,
  name,
  exchange,
  type: "EQUITY",
  logo_url: `${logoBase}/${logo}--big.svg`,
  aliases,
}));

const popularity = new Map(featuredCompanies.map(({ symbol }, index) => [symbol, index]));

export function normalizeSymbolQuery(query) {
  return query.trim().replace(/\s+/g, " ").toUpperCase();
}

function matchRank(query, company) {
  const symbol = company.symbol.toUpperCase();
  const names = [company.name, ...(company.aliases ?? [])].map((name) => name.toUpperCase());
  if (query.length > 1 && symbol === query) return 0;
  if (names.some((name) => name.startsWith(query))) return 1;
  if (symbol.startsWith(query)) return 2;
  if (names.some((name) => name.split(/[^A-Z0-9]+/).some((word) => word.startsWith(query)))) return 3;
  if (names.some((name) => name.includes(query)) || symbol.includes(query)) return 4;
  return 5;
}

export function rankSymbolMatches(text, liveMatches = [], limit = 6) {
  const query = normalizeSymbolQuery(text);
  if (!query) return [];

  const ranked = new Map();
  for (const company of featuredCompanies) {
    const rank = matchRank(query, company);
    if (rank < 5) {
      const { aliases: _aliases, ...match } = company;
      ranked.set(match.symbol, { match, rank });
    }
  }
  for (const match of liveMatches) {
    const symbol = match.symbol.toUpperCase();
    const current = ranked.get(symbol);
    ranked.set(symbol, {
      match: { ...match, logo_url: match.logo_url || current?.match.logo_url },
      rank: Math.min(matchRank(query, match), current?.rank ?? 5),
    });
  }

  const position = (match) => popularity.get(match.symbol.toUpperCase()) ?? featuredCompanies.length;
  return [...ranked.values()]
    .sort((a, b) => a.rank - b.rank || position(a.match) - position(b.match))
    .slice(0, limit)
    .map(({ match }) => match);
}
