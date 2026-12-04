"""Extract decision evidence from public product and publisher pages."""

import re
from urllib.parse import urlsplit

import httpx
from bs4 import BeautifulSoup

from app.schemas import Citation

SPOTIFY_PRICING = "https://www.spotify.com/us/premium/"
SPOTIFY_COMPANY = "https://newsroom.spotify.com/company-info/"
WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php"
_WIKI_HEADERS = {"User-Agent": "MarketMirror/1.0 (https://github.com/kittu181707/Market-Mirror)"}
_PUBLISHER_HOSTS = frozenset({
    "www.reuters.com", "www.cnbc.com", "finance.yahoo.com", "variety.com", "www.hollywoodreporter.com",
    "deadline.com", "nltimes.nl", "www.nerdwallet.com", "help.netflix.com", "about.netflix.com",
    "ir.netflix.net", "newsroom.spotify.com", "investors.spotify.com", "www.apple.com",
})
_SPOTIFY_PLAN = re.compile(r"\b(individual|duo|family|student)\b", re.I)
_MONTHLY_PRICE = re.compile(r"(\$\d[\d,]*\.\d{2})\s*(?:/|per)\s*month\b", re.I)
_PRICE_PROMOTION = re.compile(r"\bafter\b", re.I)
_SUBSCRIBERS = re.compile(r"([\d,.]+\s+million)\s+(?:paid\s+|premium\s+)?subscribers\b", re.I)
_BUSINESS = re.compile(r"\b(?:compan(?:y|ies)|corporation|business|service|manufactur(?:es|er)|retailer|brand|developer|publisher)\b", re.I)


async def _read_page(client: httpx.AsyncClient, url: str) -> BeautifulSoup | None:
    try:
        async with client.stream("GET", url, follow_redirects=False) as response:
            if not response.is_success or "text/html" not in response.headers.get("content-type", ""):
                return None
            body = bytearray()
            async for chunk in response.aiter_bytes():
                body.extend(chunk)
                if len(body) > 2 * 1024 * 1024:
                    return None
            return BeautifulSoup(bytes(body), "html.parser", from_encoding=response.encoding)
    except httpx.HTTPError:
        return None


async def spotify_prices(client: httpx.AsyncClient, decision: str) -> list[Citation]:
    page = await _read_page(client, SPOTIFY_PRICING)
    if page is None:
        return []
    plans = {word.casefold() for word in _SPOTIFY_PLAN.findall(decision)} or {"individual"}
    prices: dict[str, Citation] = {}
    for offer in page.select("[data-event-plan-name]"):
        title = offer.get("data-event-plan-name", "")
        if not isinstance(title, str) or title.casefold().removeprefix("premium ") not in plans:
            continue
        text = offer.get_text(" ", strip=True)
        match = _MONTHLY_PRICE.search(text)
        if match:
            qualifier = " after the introductory offer" if _PRICE_PROMOTION.match(text[match.end():].lstrip()) else ""
            prices.setdefault(title, Citation(title=f"Spotify {title} — U.S. plan pricing", url=SPOTIFY_PRICING,
                                              snippet=f"Spotify lists this plan at {match[1]} per month in the U.S.{qualifier}."))
    return list(prices.values())


async def spotify_subscribers(client: httpx.AsyncClient) -> list[Citation]:
    page = await _read_page(client, SPOTIFY_COMPANY)
    if page is None:
        return []
    for paragraph in page.select("main p, article p, .entry-content p"):
        text = " ".join(paragraph.get_text(" ", strip=True).split())
        if _SUBSCRIBERS.search(text) and len(text) <= 650:
            return [Citation(
                title="Spotify’s audience and catalog — Spotify Newsroom",
                url=SPOTIFY_COMPANY,
                snippet=text,
            )]
    return []


async def company_overview(client: httpx.AsyncClient, company: str) -> Citation | None:
    words = re.findall(r"[^\W_]+", company.casefold())
    if not words:
        return None
    response = await client.get(WIKIPEDIA_API, headers=_WIKI_HEADERS, params={
        "action": "query", "format": "json", "formatversion": 2,
        "generator": "search", "gsrsearch": f'"{" ".join(words)}"', "gsrlimit": 5,
        "prop": "extracts|info|pageprops", "exintro": 1, "explaintext": 1, "exsentences": 3, "inprop": "url",
    })
    response.raise_for_status()
    for page in response.json().get("query", {}).get("pages", []):
        if "disambiguation" in page.get("pageprops", {}):
            continue
        title = re.findall(r"[^\W_]+", page.get("title", "").casefold())
        if title[:len(words)] != words:
            continue
        text = " ".join(page.get("extract", "").split())
        if not text or not _BUSINESS.search(text):
            continue
        if len(text) > 550:
            end = text.rfind(". ", 110, 550)
            text = text[:end + 1] if end != -1 else text[:547].rsplit(" ", 1)[0] + "…"
        return Citation(title=f"{page['title']} — company overview", url=page.get("fullurl", ""), snippet=text)
    return None


async def publisher_excerpt(
    client: httpx.AsyncClient, source: Citation, company_words: set[str], focus: set[str], signal: re.Pattern[str],
) -> Citation:
    url = urlsplit(source.url)
    if url.scheme != "https" or url.netloc not in _PUBLISHER_HOSTS:
        return source
    page = await _read_page(client, source.url)
    if page is None:
        return source
    paragraphs = [tag.get_text(" ", strip=True) for tag in page.select("article p, main p")[:60]]
    summary = page.select_one('meta[property="og:description"], meta[name="description"]')
    if summary and isinstance(summary.get("content"), str):
        paragraphs.insert(0, str(summary["content"]))

    best = ""
    best_score = 0
    for paragraph in paragraphs:
        candidates = [paragraph] if len(paragraph) <= 550 else re.split(r"(?<=[.!?])\s+(?=[A-Z])", paragraph)
        for excerpt in candidates:
            if not 45 <= len(excerpt) <= 550 or not signal.search(excerpt):
                continue
            words = set(re.findall(r"[^\W_]+", excerpt.casefold()))
            matches = words & focus
            if not words & company_words or (focus and not matches):
                continue
            score = 2 * len(matches) + 2 * bool(re.search(r"\d", excerpt)) + 1
            if score > best_score:
                best, best_score = excerpt, score
    return source.model_copy(update={"snippet": best}) if best else source
