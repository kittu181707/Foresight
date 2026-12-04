import { parseSymbolQuery, yahooTicker } from "../shared/companySymbols.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ detail: "Method not allowed" });
    return;
  }

  let body = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  } catch {
    res.status(400).json({ detail: "Invalid request payload" });
    return;
  }

  const companyName = String(body.company_name || "").trim();
  const ticker = body.ticker ? String(body.ticker).trim().toUpperCase() : null;
  const quoteTicker = ticker ? yahooTicker(ticker) : null;
  const market = ticker ? parseSymbolQuery(ticker).exchange : null;
  const mode = ["dual", "customer", "investor"].includes(body.mode) ? body.mode : "dual";
  const optimizeFor = ["balanced", "retention", "margin"].includes(body.optimize_for)
    ? body.optimize_for
    : "balanced";
  const scenarioText = String(body.scenario_text || "").trim();
  const userConstraint = String(body.user_constraint || "").trim();

  if (!companyName || !scenarioText) {
    res.status(400).json({ detail: "Company and decision text are required." });
    return;
  }
  if (companyName.length > 120 || scenarioText.length > 2000 || userConstraint.length > 500 || (ticker?.length ?? 0) > 24) {
    res.status(400).json({ detail: "Company, ticker, decision or constraint exceeds the supported length." });
    return;
  }

  const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const groqKey = String(process.env.GROQ_API_KEY || "").trim();
  const bedrockKey = String(process.env.AWS_BEARER_TOKEN_BEDROCK || "").trim();
  const awsRegion = String(process.env.AWS_REGION || "us-east-1").trim();

  if (!geminiKey && !groqKey && !bedrockKey) {
    res.status(503).json({
      detail: "Analysis engine is temporarily unavailable. Please try again shortly.",
    });
    return;
  }

  const startedAt = Date.now();

  const extractJson = (raw) => {
    const text = String(raw || "").trim();
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : text;
    const firstObj = candidate.indexOf("{");
    const lastObj = candidate.lastIndexOf("}");
    if (firstObj !== -1 && lastObj > firstObj) {
      return JSON.parse(candidate.slice(firstObj, lastObj + 1));
    }
    return JSON.parse(candidate);
  };

  let callsUsed = 0;
  let tokensUsed = 0;
  const modelsUsed = new Set();

  async function callLLM(systemPrompt, userPrompt) {
    const errors = [];

    if (bedrockKey) {
      try {
        callsUsed += 1;
        const model = "anthropic.claude-haiku-4-5-20251001-v1:0";
        const resp = await fetch(
          `https://bedrock-runtime.${awsRegion}.amazonaws.com/model/${model}/converse`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${bedrockKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              system: [{ text: `${systemPrompt}\nRespond with valid JSON ONLY (no markdown).` }],
              messages: [{ role: "user", content: [{ text: userPrompt }] }],
              inferenceConfig: { temperature: 0.35, maxTokens: 4096 },
            }),
          }
        );
        if (!resp.ok) throw new Error(`Bedrock HTTP ${resp.status}`);
        const data = await resp.json();
        const text = (data?.output?.message?.content || []).map((b) => b.text || "").join("");
        tokensUsed += Number(data?.usage?.totalTokens || 0);
        modelsUsed.add(model);
        return extractJson(text);
      } catch (err) {
        errors.push(String(err));
      }
    }

    if (geminiKey) {
      try {
        callsUsed += 1;
        const model = "gemini-3.5-flash-lite";
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "x-goog-api-key": geminiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `${systemPrompt}\nRespond with valid JSON ONLY.` }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.35,
                maxOutputTokens: 4096,
              },
            }),
          }
        );
        if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
        const data = await resp.json();
        const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
        tokensUsed += Number(data?.usageMetadata?.totalTokenCount || 0);
        modelsUsed.add(model);
        return extractJson(text);
      } catch (err) {
        errors.push(String(err));
      }
    }

    if (groqKey) {
      for (const model of ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]) {
        try {
          callsUsed += 1;
          const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${groqKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model,
              temperature: 0.35,
              max_tokens: 4096,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: `${systemPrompt}\nReturn valid JSON ONLY.` },
                { role: "user", content: userPrompt },
              ],
            }),
          });
          if (!resp.ok) throw new Error(`Groq ${model} HTTP ${resp.status}`);
          const data = await resp.json();
          const text = data?.choices?.[0]?.message?.content || "{}";
          tokensUsed += Number(data?.usage?.total_tokens || 0);
          modelsUsed.add(model);
          return extractJson(text);
        } catch (err) {
          errors.push(String(err));
        }
      }
    }

    throw new Error(`All providers failed: ${errors.join(" | ")}`);
  }

  async function fetchMarketBaseline() {
    const baseline = {
      ticker,
      as_of_date: new Date().toISOString().slice(0, 10),
      currency: market === "NSE" || market === "BSE" ? "INR" : "USD",
      current_price: null,
      market_cap: null,
      pe_ratio: null,
      forward_pe: null,
      price_to_sales: null,
      gross_margin: null,
      operating_margin: null,
      revenue_growth: null,
      return_7d_pct: null,
      return_30d_pct: null,
      return_90d_pct: null,
      return_1y_pct: null,
      history_days: 0,
      is_short_history: true,
      short_history_note: null,
      peers: [],
      data_citations: [],
    };
    const newsCitations = [];

    try {
      const searchUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        quoteTicker || companyName
      )}&quotesCount=3&newsCount=4`;
      const sResp = await fetch(searchUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (sResp.ok) {
        const sJson = await sResp.json();
        const news = Array.isArray(sJson?.news) ? sJson.news : [];
        for (const item of news.slice(0, 4)) {
          if (item?.title && item?.link) {
            newsCitations.push({
              title: String(item.title),
              url: String(item.link),
              snippet: String(item.publisher || "Market news"),
              source_type: "web_search",
            });
          }
        }
      }
    } catch {
      // Ignore optional news lookup failures
    }

    if (quoteTicker) {
      try {
        const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
          quoteTicker
        )}?range=1y&interval=1d`;
        const cResp = await fetch(chartUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (cResp.ok) {
          const cJson = await cResp.json();
          const result = cJson?.chart?.result?.[0];
          const meta = result?.meta || {};
          const closes = (result?.indicators?.quote?.[0]?.close || []).filter(
            (v) => typeof v === "number" && Number.isFinite(v)
          );
          if (closes.length > 0) {
            const cur = Number(meta.regularMarketPrice || closes[closes.length - 1]);
            const pct = (daysBack) => {
              if (closes.length <= daysBack) return null;
              const prev = closes[closes.length - 1 - daysBack];
              return prev > 0 ? Number((((cur - prev) / prev) * 100).toFixed(2)) : null;
            };
            baseline.currency = String(meta.currency || baseline.currency);
            baseline.current_price = Number(cur.toFixed(2));
            baseline.history_days = closes.length;
            baseline.is_short_history = closes.length < 30;
            baseline.return_7d_pct = pct(5);
            baseline.return_30d_pct = pct(21);
            baseline.return_90d_pct = pct(63);
            baseline.return_1y_pct = closes.length >= 200 ? pct(closes.length - 1) : null;
            if (baseline.is_short_history) {
              baseline.short_history_note = `Short trading history (${closes.length} trading days available). Long-window returns omitted safely.`;
            }
          }
        }
      } catch {
        // Ignore chart lookup failure cleanly
      }
    }

    return { baseline, newsCitations };
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function round2(n) {
    return Number(Number(n).toFixed(2));
  }

  function computePanelMetrics(panelType, reactions, personaById) {
    const rows = reactions.filter((r) => r.panel_type === panelType);
    if (rows.length === 0) return null;

    let adopt = 0;
    let neutral = 0;
    let churn = 0;
    let sentSum = 0;
    let wSum = 0;
    let wSentSum = 0;
    let wtpSum = 0;
    const sentArr = [];
    const bySeg = {};

    for (const r of rows) {
      const p = personaById.get(r.persona_id) || {};
      const weight = Number(p.revenue_weight || 1.0);
      const sent = clamp(Number(r.sentiment_score || 0), -1, 1);
      const intent = r.action_intent || "hold_or_indifferent";
      if (intent === "adopt_or_buy") adopt += 1;
      else if (intent === "churn_or_sell") churn += 1;
      else neutral += 1;

      sentSum += sent;
      wSum += weight;
      wSentSum += sent * weight;
      wtpSum += Number(r.willingness_to_pay_delta_pct || 0);
      sentArr.push(sent);

      const segName = p.archetype_name || "General";
      if (!bySeg[segName]) bySeg[segName] = { count: 0, sentSum: 0, churn: 0, adopt: 0 };
      bySeg[segName].count += 1;
      bySeg[segName].sentSum += sent;
      if (intent === "churn_or_sell") bySeg[segName].churn += 1;
      if (intent === "adopt_or_buy") bySeg[segName].adopt += 1;
    }

    const n = rows.length;
    const avgSent = sentSum / n;
    const weightedSent = wSum > 0 ? wSentSum / wSum : avgSent;
    const variance = sentArr.reduce((acc, s) => acc + (s - avgSent) ** 2, 0) / n;
    const polarization = Math.sqrt(variance);
    const adoptPct = round2((adopt / n) * 100);
    const churnPct = round2((churn / n) * 100);
    const indiffPct = round2((neutral / n) * 100);
    const npsStyle = round2(clamp(weightedSent * 45 + (adoptPct - churnPct) * 0.55, -100, 100));

    const segment_breakdown = {};
    for (const [k, v] of Object.entries(bySeg)) {
      segment_breakdown[k] = {
        count: v.count,
        avg_sentiment: round2(v.sentSum / v.count),
        churn_or_sell_pct: round2((v.churn / v.count) * 100),
        adopt_or_buy_pct: round2((v.adopt / v.count) * 100),
      };
    }

    return {
      panel_type: panelType,
      sample_size: n,
      nps_style_score: npsStyle,
      churn_or_sell_risk_pct: churnPct,
      adopt_or_buy_pct: adoptPct,
      indifferent_pct: indiffPct,
      avg_sentiment: round2(avgSent),
      weighted_sentiment: round2(weightedSent),
      polarization_index: round2(polarization),
      avg_wtp_delta_pct: round2(wtpSum / n),
      segment_breakdown,
    };
  }

  function computeAlignment(custMetrics, invMetrics, objective) {
    const panelScore = (metrics) => metrics ? round2(70 * metrics.weighted_sentiment + 0.3 * (metrics.adopt_or_buy_pct - metrics.churn_or_sell_risk_pct)) : null;
    const custScore = panelScore(custMetrics);
    const invScore = panelScore(invMetrics);

    let combined = 0;
    if (custScore !== null && invScore !== null) {
      combined = round2((custScore + invScore) / 2 - 0.2 * Math.abs(custScore - invScore));
    } else if (custScore !== null) {
      combined = custScore;
    } else if (invScore !== null) {
      combined = invScore;
    }

    let quadrant = "Balanced Alignment";
    if (custScore !== null && invScore !== null) {
      if (custScore >= 5 && invScore >= 5) quadrant = "Win-Win";
      else if (custScore < 5 && invScore >= 5) quadrant = "Wall St Profit / Main St Risky";
      else if (custScore >= 5 && invScore < 5) quadrant = "Main St Love / Wall St Risky";
      else quadrant = "Lose-Lose";
    } else if (custScore !== null) {
      quadrant = custScore >= 5 ? "Strong Consumer Adoption" : "Consumer Resistance";
    } else if (invScore !== null) {
      quadrant = invScore >= 5 ? "Institutional Conviction" : "Investor Skepticism";
    }

    let verdict = "Pivot";
    if (combined >= 15 && !quadrant.includes("Risky")) verdict = "Proceed";
    else if (combined <= -25) verdict = "Abandon";
    else if (quadrant.includes("Risky")) verdict = "Best Trade-Off";

    return {
      customer_score: custScore,
      investor_score: invScore,
      combined_alignment_score: combined,
      score_spread_std: null,
      ci_95_low: null,
      ci_95_high: null,
      quadrant,
      verdict,
      summary: `Customers ${custScore ?? "N/A"}, Investors ${invScore ?? "N/A"} (${quadrant})`,
      objective,
    };
  }

  function buildThemes(reactions) {
    const buckets = {};
    for (const r of reactions) {
      const key = `${r.panel_type}:${r.action_intent}`;
      if (!buckets[key]) {
        buckets[key] = {
          panel_type: r.panel_type,
          intent: r.action_intent,
          count: 0,
          sentSum: 0,
          quote: r.reasoning,
        };
      }
      buckets[key].count += 1;
      buckets[key].sentSum += Number(r.sentiment_score || 0);
      if (String(r.reasoning || "").length > String(buckets[key].quote || "").length) {
        buckets[key].quote = r.reasoning;
      }
    }
    const labelMap = {
      adopt_or_buy: "Value Capture & Adoption Drivers",
      hold_or_indifferent: "Wait-and-See Pricing Elasticity",
      churn_or_sell: "Friction & Churn / Margin Risk",
    };
    const total = Math.max(1, reactions.length);
    return Object.values(buckets)
      .slice(0, 6)
      .map((b, i) => ({
        cluster_id: i,
        panel_type: b.panel_type,
        label: labelMap[b.intent] || "Market Reaction Driver",
        share_pct: round2((b.count / total) * 100),
        avg_sentiment: round2(b.sentSum / b.count),
        representative_quote: b.quote,
        keywords: [b.panel_type, b.intent.replace(/_/g, " ")],
      }));
  }

  try {
    const [{ baseline, newsCitations }, researchJson] = await Promise.all([
      fetchMarketBaseline(),
      callLLM(
        "You are a senior corporate strategy and equity research analyst.",
        `Analyze ${companyName}${ticker ? ` (${ticker})` : ""}. Return JSON with keys:
"sector" (string),
"business_model" (string),
"pricing_summary" (string),
"core_products" (array of 3-4 strings),
"target_segments" (array of 3-4 strings),
"competitors" (array of 3-4 strings),
"customer_archetypes" (array of 4 objects: { "archetype_name", "share_pct", "description", "price_sensitivity": "low"|"medium"|"high" }),
"investor_archetypes" (array of 3 objects: { "archetype_name", "share_pct", "description", "risk_tolerance": "conservative"|"moderate"|"aggressive" }).`
      ),
    ]);

    const companyProfile = {
      company_name: companyName,
      ticker,
      is_public: Boolean(ticker),
      sector: String(researchJson.sector || "Technology"),
      business_model: String(researchJson.business_model || "Subscription & Enterprise Platform"),
      core_products: Array.isArray(researchJson.core_products) ? researchJson.core_products : [companyName],
      pricing_summary: String(researchJson.pricing_summary || "Tiered commercial pricing"),
      target_segments: Array.isArray(researchJson.target_segments) ? researchJson.target_segments : ["Consumers", "Enterprise"],
      competitors: Array.isArray(researchJson.competitors) ? researchJson.competitors : [],
      citations: newsCitations,
    };

    const rawCustArch = Array.isArray(researchJson.customer_archetypes) ? researchJson.customer_archetypes : [];
    const rawInvArch = Array.isArray(researchJson.investor_archetypes) ? researchJson.investor_archetypes : [];

    const archetypes = [
      ...(mode !== "investor"
        ? rawCustArch.slice(0, 4).map((a) => ({
            archetype_name: String(a.archetype_name || "Core Customers"),
            panel_type: "customer",
            share_pct: Number(a.share_pct || 25),
            description: String(a.description || ""),
            price_sensitivity: a.price_sensitivity || "medium",
            risk_tolerance: "moderate",
          }))
        : []),
      ...(mode !== "customer"
        ? rawInvArch.slice(0, 3).map((a) => ({
            archetype_name: String(a.archetype_name || "Institutional Growth"),
            panel_type: "investor",
            share_pct: Number(a.share_pct || 33),
            description: String(a.description || ""),
            price_sensitivity: "low",
            risk_tolerance: a.risk_tolerance || "moderate",
          }))
        : []),
    ];

    const customerArchNames = archetypes.filter((a) => a.panel_type === "customer").map((a) => a.archetype_name);
    const investorArchNames = archetypes.filter((a) => a.panel_type === "investor").map((a) => a.archetype_name);

    const panelCountCust = mode === "investor" ? 0 : mode === "dual" ? 8 : 12;
    const panelCountInv = mode === "customer" ? 0 : mode === "dual" ? 8 : 12;

    const simulationJson = await callLLM(
      "You are an independent pricing economist evaluating how real customer segments and institutional investors react to a strategic change, and proposing improved alternatives.",
      `Company: ${companyName}${ticker ? ` (${ticker})` : ""}
Sector: ${companyProfile.sector}
Current Pricing: ${companyProfile.pricing_summary}
Baseline Market Price: ${baseline.current_price != null ? `${baseline.currency} ${baseline.current_price} (${baseline.return_30d_pct ?? "N/A"}% 30D)` : "Unavailable"}
Proposed Decision (Round 0): ${scenarioText}
Optimization Objective: ${optimizeFor}
Required constraint: ${userConstraint || "None"}

Generate realistic panel personas and reactions for Round 0, plus TWO improved alternative strategy variants (Variant A optimized toward customer retention/adoption, Variant B optimized toward margin/balanced economics) with their projected reactions across those SAME personas.
Customer segments available: ${JSON.stringify(customerArchNames)}
Investor segments available: ${JSON.stringify(investorArchNames)}

Return valid JSON matching:
{
  "personas": [
    // exactly ${panelCountCust} customer personas (panel_type="customer") and ${panelCountInv} investor personas (panel_type="investor")
    { "id": "p1", "panel_type": "customer"|"investor", "archetype_name": string, "name": string, "role_or_segment": string, "age_or_aum": string, "income_or_horizon": string, "price_sensitivity": "low"|"medium"|"high", "risk_tolerance": "conservative"|"moderate"|"aggressive", "revenue_weight": number }
  ],
  "round0_reactions": [
    { "persona_id": "p1", "panel_type": "customer"|"investor", "sentiment_score": number (-1 to 1), "sentiment_label": "positive"|"neutral"|"negative", "action_intent": "adopt_or_buy"|"hold_or_indifferent"|"churn_or_sell", "willingness_to_pay_delta_pct": number, "reasoning": string (1-2 concise sentences) }
  ],
  "alternatives": [
    {
      "label": string (short executive title),
      "strategy_text": string (concrete refined decision),
      "rationale": string,
      "reactions": [
        { "persona_id": "p1", "panel_type": "customer"|"investor", "sentiment_score": number (-1 to 1), "sentiment_label": "positive"|"neutral"|"negative", "action_intent": "adopt_or_buy"|"hold_or_indifferent"|"churn_or_sell", "willingness_to_pay_delta_pct": number, "reasoning": string }
      ]
    }
  ]
}`
    );

    const personas = (Array.isArray(simulationJson.personas) ? simulationJson.personas : []).filter((p) => p && (p.panel_type === "customer" || p.panel_type === "investor") && (mode === "dual" || mode === p.panel_type)).map((p, idx) => ({
      id: String(p.id || `p${idx + 1}`),
      panel_type: p.panel_type === "investor" ? "investor" : "customer",
      archetype_name: String(p.archetype_name || "General"),
      name: String(p.name || `Respondent ${idx + 1}`),
      role_or_segment: String(p.role_or_segment || ""),
      age_or_aum: String(p.age_or_aum || ""),
      income_or_horizon: String(p.income_or_horizon || ""),
      price_sensitivity: p.price_sensitivity || "medium",
      risk_tolerance: p.risk_tolerance || "moderate",
      revenue_weight: Number.isFinite(Number(p.revenue_weight)) && Number(p.revenue_weight) > 0 ? Number(p.revenue_weight) : 1,
    }));

    const personaById = new Map(personas.map((p) => [p.id, p]));

    const normalizeReactions = (rawList) => {
      const seen = new Set();
      return (Array.isArray(rawList) ? rawList : [])
        .filter((r) => {
          const id = String(r?.persona_id || "");
          if (!personaById.has(id) || seen.has(id) || !Number.isFinite(r.sentiment_score)) return false;
          seen.add(id);
          return true;
        })
        .map((r) => {
          const p = personaById.get(String(r.persona_id));
          const panelType = p?.panel_type || (r.panel_type === "investor" ? "investor" : "customer");
          const score = clamp(Number(r.sentiment_score || 0), -1, 1);
          return {
            persona_id: String(r.persona_id),
            panel_type: panelType,
            sentiment_score: round2(score),
            sentiment_label:
              r.sentiment_label === "positive" || r.sentiment_label === "negative" || r.sentiment_label === "neutral"
                ? r.sentiment_label
                : score >= 0.15
                  ? "positive"
                  : score <= -0.15
                    ? "negative"
                    : "neutral",
            action_intent: ["adopt_or_buy", "hold_or_indifferent", "churn_or_sell"].includes(r.action_intent)
              ? r.action_intent
              : score >= 0.15
                ? "adopt_or_buy"
                : score <= -0.15
                  ? "churn_or_sell"
                  : "hold_or_indifferent",
            willingness_to_pay_delta_pct: round2(Number(r.willingness_to_pay_delta_pct || 0)),
            cited_metrics: [],
            reasoning: String(r.reasoning || ""),
          };
        });
    };

    const buildVariant = (id, roundNum, label, strategyText, rationale, reactions) => {
      const custMetrics = computePanelMetrics("customer", reactions, personaById);
      const invMetrics = computePanelMetrics("investor", reactions, personaById);
      const alignment = computeAlignment(custMetrics, invMetrics, optimizeFor);
      const coveragePct = personaById.size ? round2((reactions.length / personaById.size) * 100) : 0;
      return {
        id,
        round_num: roundNum,
        label,
        strategy_text: strategyText,
        rationale,
        constraint_status: userConstraint ? "unverified" : "satisfied",
        constraint_note: userConstraint ? "The quick preview does not independently verify constraints." : "",
        covered_persona_ids: reactions.map((r) => r.persona_id),
        coverage_pct: clamp(coveragePct, 0, 100),
        audit_unresolved: false,
        customer_metrics: custMetrics,
        investor_metrics: invMetrics,
        alignment,
        themes: buildThemes(reactions),
        is_winner: false,
      };
    };

    const r0Reactions = normalizeReactions(simulationJson.round0_reactions);
    const hasRequiredPanels = (reactions) => (mode === "investor" || reactions.some((r) => r.panel_type === "customer"))
      && (mode === "customer" || reactions.some((r) => r.panel_type === "investor"));
    if (!hasRequiredPanels(r0Reactions)) throw new Error("The preview did not return all required panels. Please retry.");
    const round0 = {
      ...buildVariant("r0", 0, "Initial Proposal", scenarioText, "Baseline decision", r0Reactions),
      _reactions: r0Reactions,
    };

    const altsRaw = Array.isArray(simulationJson.alternatives) ? simulationJson.alternatives : [];
    const altVariants = altsRaw.slice(0, 2).flatMap((alt, idx) => {
      if (!alt?.strategy_text) return [];
      const altReactions = normalizeReactions(alt.reactions);
      if (!hasRequiredPanels(altReactions)) return [];
      return {
        ...buildVariant(
          `r1-${idx + 1}`,
          1,
          String(alt.label || `Alternative Option ${idx + 1}`),
          String(alt.strategy_text || scenarioText),
          String(alt.rationale || ""),
          altReactions
        ),
        _reactions: altReactions,
      };
    });

    const allVariantsWithRx = [round0, ...altVariants];
    const objScore = (v) => {
      if (!v.alignment) return -999;
      if (optimizeFor === "retention" && v.alignment.customer_score != null) return v.alignment.customer_score;
      if (optimizeFor === "margin" && v.alignment.investor_score != null) return v.alignment.investor_score;
      return v.alignment.combined_alignment_score;
    };

    let winnerWithRx = allVariantsWithRx[0];
    for (const v of allVariantsWithRx) {
      if (objScore(v) > objScore(winnerWithRx)) winnerWithRx = v;
    }
    const allVariants = allVariantsWithRx.map(({ _reactions, ...rest }) => ({
      ...rest,
      is_winner: rest.id === winnerWithRx.id,
    }));
    const winner = allVariants.find((v) => v.is_winner) || allVariants[0];
    const winnerReactions = winnerWithRx._reactions || r0Reactions;

    const r0Score = round0.alignment?.combined_alignment_score ?? 0;
    const winScore = winner.alignment?.combined_alignment_score ?? 0;
    const scoreDelta = round2(winScore - r0Score);
    const constraintWarning = userConstraint ? "Constraint was provided to the model but was not independently verified in the preview." : "";

    const custDelta = round2(
      (winner.customer_metrics?.nps_style_score ?? 0) - (round0.customer_metrics?.nps_style_score ?? 0)
    );
    const churnDelta = round2(
      (winner.customer_metrics?.churn_or_sell_risk_pct ?? 0) - (round0.customer_metrics?.churn_or_sell_risk_pct ?? 0)
    );
    const invDelta = round2(
      (winner.investor_metrics?.weighted_sentiment ?? 0) - (round0.investor_metrics?.weighted_sentiment ?? 0)
    );

    const runId = `mm-${Date.now().toString(36)}`;
    const elapsedSec = round2((Date.now() - startedAt) / 1000);

    const detail = {
      run: {
        id: runId,
        created_at: new Date().toISOString(),
        status: "completed",
        mode,
        optimize_for: optimizeFor,
        company_name: companyName,
        ticker,
        scenario_text: scenarioText,
        trace_id: runId,
        constraint_warning: constraintWarning,
        user_constraint: userConstraint,
        error_message: null,
        company_profile: companyProfile,
        financial_baseline: baseline,
        confirmation: null,
        budget_summary: {
          calls_used: callsUsed,
          max_calls: 10,
          tokens_used: tokensUsed,
          max_tokens: 100000,
          elapsed_sec: elapsedSec,
          remaining_sec: Math.max(0, 60 - elapsedSec),
          pressure_ratio: round2(elapsedSec / 60),
          partial: false,
          downgrades: [],
          models_used: Array.from(modelsUsed),
        },
      },
      personas,
      reactions: winnerReactions,
      strategies: allVariants,
      events: [],
    };

    const { _reactions: _omitR0, ...cleanRound0 } = round0;
    const compare = {
      round_0: { ...cleanRound0, is_winner: winner.id === cleanRound0.id },
      winner,
      winner_audit_unresolved: false,
      confirmation: null,
      constraint_warning: constraintWarning,
      verdict_reliability: {
        status: "unconfirmed",
        reasons: ["The quick preview does not run a Skeptic audit, paired bootstrap, or confirmation pass."],
        summary: "This is a preliminary score comparison from one simulation pass.",
      },
      deltas: {
        paired_n: 0,
        paired_delta: null,
        paired_ci_low: null,
        paired_ci_high: null,
        paired_customer_sentiment_delta: null,
        paired_investor_sentiment_delta: null,
        min_effect_points: 3.0,
        alignment_delta: scoreDelta,
        improved_beyond_noise: false,
        customer_nps_style_delta: custDelta,
        customer_churn_delta_pct: churnDelta,
        investor_sentiment_delta: invDelta,
        improved: scoreDelta > 0,
      },
    };

    res.status(200).json({ detail, compare });
  } catch (err) {
    res.status(502).json({
      detail: err instanceof Error ? err.message : "Analysis failed to complete. Please try again.",
    });
  }
}
