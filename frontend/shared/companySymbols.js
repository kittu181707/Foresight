const logoBase = "https://s3-symbol-logo.tradingview.com";
export const supportedExchanges = ["NASDAQ", "NYSE", "NSE", "BSE"];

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
  ...[
    ["RELIANCE", "Reliance Industries Limited", "reliance-industrial-infrastructure"],
    ["TCS", "Tata Consultancy Services Limited", "tata"],
    ["INFY", "Infosys Limited", "infosys"],
    ["HDFCBANK", "HDFC Bank Limited", "hdfc-bank"],
  ].flatMap(([symbol, name, logo]) => ["NSE", "BSE"].map((exchange) => [symbol, name, exchange, logo])),
].map(([symbol, name, exchange, logo, aliases = []]) => ({
  symbol,
  name,
  exchange,
  type: "EQUITY",
  logo_url: `${logoBase}/${logo}--big.svg`,
  aliases,
}));

export function listingKey({ exchange, symbol }) {
  return `${exchange.toUpperCase()}:${symbol.toUpperCase()}`;
}

export function listingTicker(listing) {
  return listing.exchange === "NSE" || listing.exchange === "BSE" ? listingKey(listing) : listing.symbol;
}

const popularity = new Map(featuredCompanies.map((company, index) => [listingKey(company), index]));

export function normalizeSymbolQuery(query) {
  return query.trim().replace(/\s+/g, " ").toUpperCase();
}

export function parseSymbolQuery(query) {
  const clean = normalizeSymbolQuery(query);
  const qualified = /^(NASDAQ|NYSE|NSE|BSE)\s*:\s*(.*)$/.exec(clean);
  if (qualified) return { exchange: qualified[1], text: qualified[2] };
  const yahoo = /^(\S+)\.(NS|BO)$/.exec(clean);
  if (yahoo) return { exchange: yahoo[2] === "NS" ? "NSE" : "BSE", text: yahoo[1] };
  return { exchange: null, text: clean };
}

export function yahooTicker(ticker) {
  const { exchange, text } = parseSymbolQuery(ticker);
  if (exchange === "NSE") return `${text}.NS`;
  if (exchange === "BSE") return `${text}.BO`;
  return text;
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
  const { exchange, text: query } = parseSymbolQuery(text);
  if (!query) return [];

  const ranked = new Map();
  for (const company of featuredCompanies) {
    if (exchange && company.exchange !== exchange) continue;
    const rank = matchRank(query, company);
    if (rank < 5) {
      const { aliases: _aliases, ...match } = company;
      ranked.set(listingKey(match), { match, rank });
    }
  }
  for (const match of liveMatches) {
    if (exchange && match.exchange !== exchange) continue;
    const key = listingKey(match);
    const current = ranked.get(key);
    ranked.set(key, {
      match: { ...match, logo_url: match.logo_url || current?.match.logo_url },
      rank: Math.min(matchRank(query, match), current?.rank ?? 5),
    });
  }

  const position = (match) => popularity.get(listingKey(match)) ?? featuredCompanies.length;
  return [...ranked.values()]
    .sort((a, b) => a.rank - b.rank || position(a.match) - position(b.match))
    .slice(0, limit)
    .map(({ match }) => match);
}
