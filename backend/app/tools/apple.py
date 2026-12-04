"""Read current iPhone offers and category net sales from Apple's public sources."""

import asyncio
import io
import json
import re
from urllib.parse import urljoin

import httpx
from pypdf import PdfReader

from app.schemas import Citation

APPLE = "https://www.apple.com"
IPHONE_STORE = f"{APPLE}/shop/buy-iphone"
NEWSROOM_FEED = f"{APPLE}/newsroom/rss-feed.rss"
_STORE_PATH = re.compile(r"/shop/buy-iphone/(iphone-[a-z0-9-]+)")
_STORE_JSON = re.compile(r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.I | re.S)
_EARNINGS_PATH = re.compile(r"/newsroom/\d{4}/\d{2}/apple-reports-[a-z-]+-quarter-results/")
_STATEMENTS_PATH = re.compile(r"/newsroom/pdfs/[^\s\"'<>]+_Consolidated_Financial_Statements\.pdf", re.I)


def iphone_family(decision: str) -> str | None:
    match = re.search(r"\biphone\s*(\d{1,2}e?|duo|air)\b", decision, re.I)
    return f"iphone-{match[1].lower()}" if match else None


def _store_offers(page: str, source: str) -> list[Citation]:
    prices = []
    for block in _STORE_JSON.findall(page):
        try:
            item = json.loads(block)
        except json.JSONDecodeError:
            continue
        if not isinstance(item, dict) or item.get("@type") != "Product":
            continue
        name, offers = item.get("name"), item.get("offers", [])
        if isinstance(offers, dict):
            offers = [offers]
        if not isinstance(name, str) or not name.startswith("iPhone ") or not isinstance(offers, list):
            continue
        for offer in offers:
            if not isinstance(offer, dict) or offer.get("priceCurrency") != "USD":
                continue
            try:
                price = float(offer.get("lowPrice", offer.get("price", 0)))
            except (TypeError, ValueError):
                continue
            if 0 < price < 100_000:
                prices.append(Citation(title=f"{name} — Apple Store (U.S.)", url=source, snippet=f"Starts at ${price:,.2f} USD."))
                break
    return prices


async def iphone_prices(client: httpx.AsyncClient, family: str) -> list[Citation]:
    catalog = await client.get(IPHONE_STORE)
    catalog.raise_for_status()
    models = dict.fromkeys(_STORE_PATH.findall(catalog.text))
    paths = [model for model in models if model == family or model.startswith(f"{family}-")][:3]

    async def read_store(model: str) -> list[Citation]:
        url = f"{IPHONE_STORE}/{model}"
        page = await client.get(url)
        page.raise_for_status()
        return _store_offers(page.text, url)

    results = await asyncio.gather(*(read_store(model) for model in paths), return_exceptions=True)
    return [citation for result in results if isinstance(result, list) for citation in result]


def _sales_from_pdf(content: bytes, url: str) -> Citation | None:
    page = PdfReader(io.BytesIO(content)).pages[0].extract_text()
    period = re.search(r"Three Months Ended[\s\S]{0,180}?([A-Z][a-z]+\s+\d{1,2},\s+\d{4})", page)
    category = re.search(r"Net sales by category:[\s\S]{0,200}?\biPhone\s+\$?\s*([\d,]+)\s+\$?\s*([\d,]+)", page)
    if not period or not category:
        return None
    current, prior = (int(value.replace(",", "")) for value in category.groups())
    if not current or not prior:
        return None
    return Citation(
        title="iPhone category net sales — Apple quarterly financial statements",
        url=url,
        snippet=(f"${current / 1000:,.3f} billion USD for the quarter ended {period[1]} "
                 f"({(current / prior - 1) * 100:+.1f}% year over year). Covers the entire iPhone category; "
                 "the filing does not break out sales or units by model."),
    )


async def iphone_sales(client: httpx.AsyncClient) -> list[Citation]:
    feed = await client.get(NEWSROOM_FEED)
    feed.raise_for_status()
    paths = _EARNINGS_PATH.findall(feed.text)
    if not paths:
        return []
    # Dates in the canonical Apple Newsroom paths sort chronologically.
    article = await client.get(urljoin(APPLE, max(paths)))
    article.raise_for_status()
    statement = _STATEMENTS_PATH.search(article.text)
    if not statement:
        return []
    url = urljoin(APPLE, statement[0])
    content = bytearray()
    async with client.stream("GET", url) as pdf:
        pdf.raise_for_status()
        async for chunk in pdf.aiter_bytes(64 * 1024):
            content.extend(chunk)
            if len(content) > 8 * 1024 * 1024:
                return []
    if not content.startswith(b"%PDF"):
        return []
    sales = await asyncio.to_thread(_sales_from_pdf, bytes(content), url)
    return [sales] if sales else []
