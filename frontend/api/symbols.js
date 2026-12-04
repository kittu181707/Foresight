export default async function handler(req, res) {
  const rawQ = Array.isArray(req.query?.q) ? req.query.q[0] : req.query?.q;
  const rawLimit = Array.isArray(req.query?.limit) ? req.query.limit[0] : req.query?.limit;
  const q = String(rawQ || "").trim();
  const parsedLimit = Number.parseInt(String(rawLimit || "8"), 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 15) : 8;

  if (!q) {
    res.status(200).json([]);
    return;
  }

  const stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, "").trim();

  try {
    const tvUrl = new URL("https://symbol-search.tradingview.com/symbol_search/v3/");
    tvUrl.searchParams.set("text", q);
    tvUrl.searchParams.set("hl", "1");
    tvUrl.searchParams.set("exchange", "");
    tvUrl.searchParams.set("lang", "en");
    tvUrl.searchParams.set("search_type", "stocks");
    tvUrl.searchParams.set("domain", "production");
    tvUrl.searchParams.set("sort_by_country", "US");

    const tvResp = await fetch(tvUrl.toString(), {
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
      const others = [];
      const seen = new Set();

      for (const item of rawItems) {
        if (!item || typeof item !== "object") continue;
        const symbol = stripHtml(item.symbol).toUpperCase();
        const name = stripHtml(item.description);
        const rawType = String(item.type || "").trim().toLowerCase();
        const exchange = String(item.exchange || "").trim();
        if (!symbol || !name || seen.has(symbol)) continue;
        if (!["stock", "dr", "etf", "fund"].includes(rawType)) continue;
        seen.add(symbol);
        const type = rawType === "etf" || rawType === "fund" ? "ETF" : "EQUITY";
        const logoid = String(item.logoid || item.logo?.logoid || "").trim();
        const logo_url = logoid ? `https://s3-symbol-logo.tradingview.com/${logoid}--big.svg` : "";
        const entry = { symbol, name, exchange, type, logo_url };
        if (type === "EQUITY") equities.push(entry);
        else others.push(entry);
      }

      const matches = [...equities, ...others].slice(0, limit);
      if (matches.length > 0) {
        res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
        res.status(200).json(matches);
        return;
      }
    }
  } catch {
    // Fall through to Yahoo fallback below
  }

  try {
    const yhUrl = new URL("https://query2.finance.yahoo.com/v1/finance/search");
    yhUrl.searchParams.set("q", q);
    yhUrl.searchParams.set("quotesCount", String(Math.max(limit * 2, 12)));
    yhUrl.searchParams.set("newsCount", "0");

    const yhResp = await fetch(yhUrl.toString(), {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!yhResp.ok) {
      res.status(200).json([]);
      return;
    }
    const yhData = await yhResp.json();
    const quotes = Array.isArray(yhData?.quotes) ? yhData.quotes : [];
    const equities = [];
    const others = [];
    const seen = new Set();
    for (const item of quotes) {
      const symbol = String(item?.symbol || "").trim().toUpperCase();
      const name = String(item?.shortname || item?.longname || "").trim();
      const qtype = String(item?.quoteType || "").trim().toUpperCase();
      const exchange = String(item?.exchDisp || item?.exchange || "").trim();
      if (!symbol || !name || seen.has(symbol)) continue;
      if (qtype !== "EQUITY" && qtype !== "ETF") continue;
      seen.add(symbol);
      const entry = { symbol, name, exchange, type: qtype, logo_url: "" };
      if (qtype === "EQUITY") equities.push(entry);
      else others.push(entry);
    }
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json([...equities, ...others].slice(0, limit));
  } catch {
    res.status(200).json([]);
  }
}
