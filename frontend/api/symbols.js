import { listingKey, parseSymbolQuery, rankSymbolMatches, supportedExchanges } from "../shared/companySymbols.js";

export default async function handler(req, res) {
  const rawQ = Array.isArray(req.query?.q) ? req.query.q[0] : req.query?.q;
  const rawLimit = Array.isArray(req.query?.limit) ? req.query.limit[0] : req.query?.limit;
  const query = String(rawQ || "");
  const { exchange: requestedExchange, text: q } = parseSymbolQuery(query);
  const exchanges = requestedExchange ? [requestedExchange] : supportedExchanges;
  const parsedLimit = Number.parseInt(String(rawLimit || "6"), 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 10) : 6;

  if (!q) {
    res.status(200).json([]);
    return;
  }

  const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, "").trim();
  const respond = (equities, cacheable = false) => {
    if (cacheable) res.setHeader("Cache-Control", "public, max-age=120, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json(rankSymbolMatches(query, equities, limit));
  };

  try {
    const tvUrl = new URL("https://symbol-search.tradingview.com/symbol_search/v3/");
    tvUrl.searchParams.set("text", q);
    tvUrl.searchParams.set("hl", "1");
    tvUrl.searchParams.set("exchange", exchanges.join(","));
    tvUrl.searchParams.set("lang", "en");
    tvUrl.searchParams.set("search_type", "stocks");
    tvUrl.searchParams.set("domain", "production");

    const tvResp = await fetch(tvUrl.toString(), {
      signal: AbortSignal.timeout(1800),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Origin: "https://www.tradingview.com",
        Referer: "https://www.tradingview.com/",
      },
    });

    if (tvResp.ok) {
      const payload = await tvResp.json();
      const rawItems = Array.isArray(payload) ? payload : payload?.symbols || [];
      const equities = [];
      const seen = new Set();

      for (const item of rawItems) {
        if (!item || typeof item !== "object") continue;
        const symbol = stripHtml(item.symbol).toUpperCase();
        const name = stripHtml(item.description);
        const rawType = String(item.type || "").trim().toLowerCase();
        const exchange = String(item.exchange || "").trim().toUpperCase();
        const key = listingKey({ exchange, symbol });
        if (!symbol || !name || rawType !== "stock" || !exchanges.includes(exchange) || seen.has(key)) continue;
        seen.add(key);
        const logoid = String(item.logoid || item.logo?.logoid || "").trim();
        const logo_url = logoid ? `https://s3-symbol-logo.tradingview.com/${logoid}--big.svg` : "";
        equities.push({ symbol, name, exchange, type: "EQUITY", logo_url });
      }

      if (equities.length > 0) {
        respond(equities, true);
        return;
      }
    }
  } catch {
    // Fall through to Yahoo fallback below
  }

  try {
    const yhUrl = new URL("https://query2.finance.yahoo.com/v1/finance/search");
    yhUrl.searchParams.set("q", q);
    yhUrl.searchParams.set("quotesCount", String(Math.max(limit * 3, 15)));
    yhUrl.searchParams.set("newsCount", "0");

    const yhResp = await fetch(yhUrl.toString(), {
      signal: AbortSignal.timeout(1800),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!yhResp.ok) {
      respond([]);
      return;
    }
    const yhData = await yhResp.json();
    const quotes = Array.isArray(yhData?.quotes) ? yhData.quotes : [];
    const exchMap = {
      NMS: "NASDAQ",
      NGM: "NASDAQ",
      NCM: "NASDAQ",
      NASDAQ: "NASDAQ",
      NYQ: "NYSE",
      NYSE: "NYSE",
      NSI: "NSE",
      NSE: "NSE",
      BSE: "BSE",
      BOM: "BSE",
    };
    const equities = [];
    const seen = new Set();
    for (const item of quotes) {
      const yahooSymbol = String(item?.symbol || "").trim().toUpperCase();
      const name = String(item?.shortname || item?.longname || "").trim();
      const qtype = String(item?.quoteType || "").trim().toUpperCase();
      const rawExch = String(item?.exchange || item?.exchDisp || "").trim().toUpperCase();
      const { exchange: suffixExchange, text: symbol } = parseSymbolQuery(yahooSymbol);
      const exchange = suffixExchange || exchMap[rawExch] || "";
      const key = listingKey({ exchange, symbol });
      if (!symbol || !name || qtype !== "EQUITY" || !exchanges.includes(exchange) || seen.has(key)) continue;
      seen.add(key);
      equities.push({ symbol, name, exchange, type: "EQUITY", logo_url: "" });
    }
    respond(equities, true);
  } catch {
    respond([]);
  }
}
