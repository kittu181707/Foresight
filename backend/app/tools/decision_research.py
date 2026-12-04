"""Bounded, model-free research for the decision setup screen."""

import asyncio
import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Awaitable, TypeVar
from urllib.parse import urlsplit
from xml.etree import ElementTree

import httpx

from app.schemas import Citation, DecisionResearchPreview, DecisionResearchRequest, FinancialBaseline
from app.tools.apple import iphone_family, iphone_prices, iphone_sales
from app.tools.company_news import recent_company_news
from app.tools.market import fetch_fundamentals
from app.tools.public_evidence import company_overview, publisher_excerpt, spotify_prices, spotify_subscribers
from app.tools.search import web_search

logger = logging.getLogger(__name__)
T = TypeVar("T")
PREVIEW_TTL_SECONDS = 900
_COMPANY_SUFFIX = re.compile(r"(?:[,\s]+(?:incorporated|inc|corp(?:oration)?|ltd|limited|plc|llc|s\.a\.|technolog(?:y|ies)|holdings|group)\.?)+$", re.I)
_ACTION_WORDS = re.compile(r"\b(?:raise|increase|lower|decrease|cut|change|make|add|remove|launch|introduce|offer|switch|move|implement|reduce|bump|double|eliminate|replace|the|a|an|of|our|their|its|and|from|by|to|at|for|with|per)\b", re.I)
_AMOUNTS = re.compile(r"(?:[$€£₹]|\b(?:USD|INR|EUR|GBP)\b)\s*[\d,.]+|[\d,.]+\s*(?:[$€£₹%]|\b(?:USD|INR|EUR|GBP)\b)|\b(?:to|by|from)\s+[\d,.]+(?!\w)", re.I)
_PRICE_SIGNAL = re.compile(r"\b(?:prices?|pricing|costs?|plans?|subscriptions?|fees?|tiers?|launch(?:es|ed)?|availability|how much does)\b|[$€£₹]\s*\d", re.I)
_PRICING_TITLE = re.compile(r"\b(?:prices?|pricing|costs?|fees?|how much does)\b|[$€£₹]\s*\d", re.I)
_SALES_SIGNAL = re.compile(r"\b(?:sales|revenue|earnings|shipments?|subscribers?|subscriptions?|units sold|financial results|market share|demand)\b", re.I)
_EQUITY_SIGNAL = re.compile(r"\b(?:stock|shares?|analyst ratings?|valuation|investment)\b", re.I)
_GENERIC_FOCUS = frozenset("price prices pricing cost costs current plan plans subscription subscriptions monthly annually annual month year new base starting increase decision".split())
_VARIANT_WORDS = frozenset("basic standard individual family duo pro max ultra enterprise business plus".split())
_SPOTIFY_COMPETITION = "https://www.sec.gov/Archives/edgar/data/1639920/000162828026006874/ck0001639920-20251231.htm"
_IPHONE_18_COMPETITION = "https://www.dpreview.com/news/iphone-18-pro-vs-pixel-11-pro-vs-galaxy-s26-which-flagship-wins/"
_COMPARISON_TITLE = re.compile(r"^(.{2,60}?)\s+(?:vs\.?|versus)\s+(.{2,60}?)(?:\s*[:|?]|\s+—|$)", re.I)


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


async def _recent_headlines(client: httpx.AsyncClient, query: str) -> list[Citation]:
    response = await client.get("https://news.google.com/rss/search", params={
        "q": f"{query} when:180d", "hl": "en-US", "gl": "US", "ceid": "US:en",
    })
    response.raise_for_status()
    if len(response.content) > 1_000_000:
        return []
    items = ElementTree.fromstring(response.content).findall("channel/item")[:12]
    return [
        Citation(
            title=(item.findtext("title") or "Published headline")[:250],
            url=item.findtext("link") or "",
            snippet=f"Published headline · {item.findtext('pubDate') or 'date unavailable'}",
        )
        for item in items
    ]


def _search_focus(company: str, scenario: str) -> tuple[str, set[str]]:
    subject = _AMOUNTS.sub(" ", scenario)
    subject = re.sub(rf"\b{re.escape(company)}\b", " ", subject, flags=re.I)
    words = re.findall(r"[^\W_]+", _ACTION_WORDS.sub(" ", subject))
    terms = [word for word in words if word.casefold() not in _GENERIC_FOCUS and (len(word) >= 3 or word.isdecimal())]
    keywords = " ".join(terms)[:140]
    return keywords, set(keywords.casefold().split())


def _rank_sources(results: list[Citation], company: str, focus: set[str], *, sales: bool) -> list[Citation]:
    company_words = re.findall(r"[^\W_]+", company.casefold())
    if not company_words:
        return []
    signal = _SALES_SIGNAL if sales else _PRICE_SIGNAL
    requested_models = {word for word in focus if any(character.isdecimal() for character in word)}
    requested_variants = _VARIANT_WORDS & focus
    ranked = []
    for source in _web_citations(results):
        title = source.title.casefold()
        words = set(re.findall(r"[^\W_]+", f"{title} {source.snippet.casefold()}"))
        name_matches = set(company_words) <= words or (len(company_words[0]) >= 5 and company_words[0] in words)
        matched_focus = focus & words
        if not name_matches or not signal.search(f"{title} {source.snippet}"):
            continue
        if sales and focus and not matched_focus:
            continue
        if not sales and (_EQUITY_SIGNAL.search(title) or not requested_models <= words):
            continue
        if not sales and _SALES_SIGNAL.search(title) and not _PRICING_TITLE.search(f"{title} {source.snippet}"):
            continue
        if not sales and focus and not matched_focus and not _PRICING_TITLE.search(title):
            continue
        other_variants = (_VARIANT_WORDS & words) - requested_variants
        if not sales and requested_variants and other_variants and not requested_variants & words:
            continue
        title_words = set(re.findall(r"[^\W_]+", title))
        score = 4 * len(matched_focus) + 2 * len(focus & title_words) + 2 * bool(signal.search(title))
        published = 0.0
        if source.snippet.startswith("Published headline"):
            score += 1
            try:
                published = parsedate_to_datetime(source.snippet.split(" · ", 1)[1]).timestamp()
            except (IndexError, ValueError, OverflowError):
                pass
        ranked.append((score, published, source))
    return [source for _, _, source in sorted(ranked, key=lambda item: item[:2], reverse=True)[:4]]


async def _search_sources(
    client: httpx.AsyncClient, company: str, subject: str, focus: set[str], *, sales: bool = False,
) -> list[Citation]:
    keywords = " ".join(word for word in subject.split() if word.casefold() not in _VARIANT_WORDS) if sales else subject
    purpose = "(sales OR revenue OR subscribers OR earnings)" if sales else "price"
    query = f'"{company}" {keywords or subject} {purpose}'
    results = await asyncio.gather(web_search(query, 10), _recent_headlines(client, query), return_exceptions=True)
    citations = [citation for result in results if isinstance(result, list) for citation in result]
    ranked = _rank_sources(citations, company, focus, sales=sales)
    company_words = set(re.findall(r"[^\W_]+", company.casefold()))
    signal = _SALES_SIGNAL if sales else _PRICE_SIGNAL
    enriched = await asyncio.gather(*(publisher_excerpt(client, source, company_words, focus, signal) for source in ranked))
    return sorted(enriched, key=lambda source: source.snippet.startswith("Published headline"))


async def _competitor_comparison(client: httpx.AsyncClient, company: str, subject: str) -> tuple[list[str], str | None]:
    sources = await _recent_headlines(client, f'"{company}" {subject} (vs OR versus)')
    company_name = company.casefold()
    name_pattern = re.compile(rf"^{re.escape(company_name)}\b")
    for source in _web_citations(sources):
        title = source.title.split(" - ", 1)[0]
        match = _COMPARISON_TITLE.match(title)
        if not match:
            continue
        left, right = (part.strip() for part in match.groups())
        for named, other in ((left, right), (right, left)):
            if name_pattern.match(named.casefold()) and not name_pattern.match(other.casefold()) and len(other.split()) <= 6:
                return [other], source.url
    return [], None


async def fetch_decision_research(request: DecisionResearchRequest) -> DecisionResearchPreview:
    notes = []
    ticker = request.ticker.strip() if request.ticker else ""
    company = request.company_name.strip()
    apple = ticker.upper().split(":")[-1] == "AAPL" or bool(re.fullmatch(r"apple(?: inc\.?)?", company, re.I))
    family = iphone_family(request.scenario_text) if apple else None
    short_company = _COMPANY_SUFFIX.sub("", company) or company
    subject, focus = _search_focus(short_company, request.scenario_text)
    spotify = (ticker.upper().split(":")[-1] == "SPOT" or short_company.casefold() == "spotify") and bool(
        re.search(r"\b(?:premium|subscription|plan|tier)\b", request.scenario_text, re.I)
    )

    async def financials() -> FinancialBaseline | None:
        if not ticker:
            return None
        return await fetch_fundamentals(ticker)

    async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
        async def profile() -> Citation | None:
            # Spotify's first-party catalog and audience paragraph already provides this context.
            return None if spotify else await company_overview(client, short_company)

        if family:
            product_task, sales_task = iphone_prices(client, family), iphone_sales(client)
        elif spotify:
            product_task, sales_task = spotify_prices(client, request.scenario_text), spotify_subscribers(client)
        else:
            product_task = _search_sources(client, short_company, subject, focus)
            sales_task = _search_sources(client, short_company, subject, focus, sales=True)
        products, sales, baseline, overview, news = await asyncio.gather(
            _bounded("product and pricing", product_task),
            _bounded("sales and earnings", sales_task),
            _bounded("market figures", financials()),
            _bounded("company overview", profile()),
            _bounded("recent company news", recent_company_news(client, short_company, subject, focus, decision=request.scenario_text)),
        )
        competitors, competitor_source = [], None
        if not news:
            if spotify:
                competitors = ["Apple Music", "YouTube Music", "Amazon Music", "Deezer"]
                competitor_source = _SPOTIFY_COMPETITION
            elif family == "iphone-18":
                competitors = ["Google Pixel 11 Pro", "Samsung Galaxy S26 Ultra"]
                competitor_source = _IPHONE_18_COMPETITION
            else:
                comparison = await _bounded("competitor comparison", _competitor_comparison(client, short_company, subject))
                if comparison:
                    competitors, competitor_source = comparison

    products = _web_citations(products or [], distinct_titles=bool(family or spotify))
    product_urls = {source.url for source in products}
    sales = [source for source in _web_citations(sales or []) if source.url not in product_urls]
    if not family and not spotify and (products or sales):
        notes.append("Search results are source leads. Check the linked publisher before treating an excerpt or headline as verified pricing or sales.")
    if not products:
        notes.append("No current product prices were verified from the sources checked. The price in your decision is a proposal.")
    if not sales:
        notes.append("No relevant sales figures were retrieved from the sources checked.")
    if ticker and (baseline is None or not any(value is not None for value in (baseline.current_price, baseline.market_cap, baseline.revenue_growth))):
        notes.append("Market figures were unavailable from Yahoo Finance for this lookup.")
    return DecisionResearchPreview(
        fetched_at=datetime.now(timezone.utc).isoformat(),
        company_overview=overview,
        product_sources=products,
        sales_sources=sales,
        recent_news=news or [],
        competitors=competitors,
        competitor_source=competitor_source,
        financial_baseline=baseline,
        notes=notes,
    )
