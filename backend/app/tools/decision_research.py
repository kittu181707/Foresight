"""Bounded, model-free research for the decision setup screen."""

import asyncio
import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from typing import Awaitable, TypeVar
from urllib.parse import urlsplit
from xml.etree import ElementTree

import httpx

from app.schemas import Citation, DecisionResearchPreview, DecisionResearchRequest, FinancialBaseline
from app.tools.apple import iphone_family, iphone_prices, iphone_sales
from app.tools.market import fetch_fundamentals
from app.tools.search import web_search

logger = logging.getLogger(__name__)
T = TypeVar("T")
PREVIEW_TTL_SECONDS = 900


def preview_key(request: DecisionResearchRequest) -> str:
    fields = (request.company_name, request.ticker or "", request.scenario_text)
    payload = json.dumps([" ".join(value.casefold().split()) for value in fields])
    return f"decision-preview:{hashlib.sha256(payload.encode()).hexdigest()}"


async def _bounded(source: str, task: Awaitable[T]) -> T | None:
    try:
        return await asyncio.wait_for(task, timeout=14)
    except Exception as exc:
        logger.info("Decision research source %s unavailable: %s", source, type(exc).__name__)
        return None


def _web_citations(results: list[Citation], *, distinct_titles: bool = False) -> list[Citation]:
    sources = {}
    for result in results:
        try:
            url = urlsplit(result.url)
        except ValueError:
            continue
        if url.scheme in ("https", "http") and url.hostname and result.snippet:
            sources.setdefault((result.url, result.title if distinct_titles else ""), result)
    return list(sources.values())


async def _search_sources(client: httpx.AsyncClient, query: str) -> list[Citation]:
    results = _web_citations(await web_search(query, 4))
    if results:
        return results
    response = await client.get("https://news.google.com/rss/search", params={
        "q": f"{query} when:180d", "hl": "en-US", "gl": "US", "ceid": "US:en",
    })
    response.raise_for_status()
    if len(response.content) > 1_000_000:
        return []
    items = ElementTree.fromstring(response.content).findall("channel/item")[:4]
    return [
        Citation(
            title=(item.findtext("title") or "Published headline")[:250],
            url=item.findtext("link") or "",
            snippet=f"Published headline · {item.findtext('pubDate') or 'date unavailable'}",
        )
        for item in items
    ]


async def fetch_decision_research(request: DecisionResearchRequest) -> DecisionResearchPreview:
    notes = []
    ticker = request.ticker.strip() if request.ticker else ""
    company = request.company_name.strip()
    apple = ticker.upper().split(":")[-1] == "AAPL" or bool(re.fullmatch(r"apple(?: inc\.?)?", company, re.I))
    family = iphone_family(request.scenario_text) if apple else None
    # Omit the proposed price from search so it is not mistaken for the current price.
    subject = re.sub(r"[$€£₹]\s*[\d,.]+|[\d,.]+\s*[$€£₹%]", " ", request.scenario_text)
    query = f"{company} {' '.join(subject.split())[:180]}"

    async def financials() -> FinancialBaseline | None:
        if not ticker:
            return None
        return await fetch_fundamentals(ticker)

    async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
        product_task = iphone_prices(client, family) if family else _search_sources(client, f"{query} current products pricing")
        sales_task = iphone_sales(client) if family else _search_sources(client, f"{query} sales earnings")
        products, sales, baseline = await asyncio.gather(
            _bounded("product and pricing", product_task),
            _bounded("sales and earnings", sales_task),
            _bounded("market figures", financials()),
        )

    products = _web_citations(products or [], distinct_titles=bool(family))
    product_urls = {source.url for source in products}
    sales = [source for source in _web_citations(sales or []) if source.url not in product_urls]
    if not family and (products or sales):
        notes.append("Search results are source leads. Check the linked publisher before treating an excerpt or headline as verified pricing or sales.")
    if not products:
        notes.append("No current product prices were verified from the sources checked. The price in your decision is a proposal.")
    if not sales:
        notes.append("No relevant sales figures were retrieved from the sources checked.")
    if ticker and (baseline is None or not any(value is not None for value in (baseline.current_price, baseline.market_cap, baseline.revenue_growth))):
        notes.append("Market figures were unavailable from Yahoo Finance for this lookup.")
    return DecisionResearchPreview(
        fetched_at=datetime.now(timezone.utc).isoformat(),
        product_sources=products,
        sales_sources=sales,
        financial_baseline=baseline,
        notes=notes,
    )
