"""Recent company news from publisher feeds and Google News search."""

import asyncio
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree

import httpx
from bs4 import BeautifulSoup

from app.schemas import ResearchNewsItem

GOOGLE_NEWS = "https://news.google.com/rss/search"
_COMPANY_FEEDS = {
    "apple": ("Apple Newsroom", "https://www.apple.com/newsroom/rss-feed.rss"),
    "spotify": ("Spotify Newsroom", "https://newsroom.spotify.com/feed/"),
}
_PRICING_DECISION = re.compile(r"\b(?:pric(?:e|es|ing)|rates?|subscriptions?|plans?|tiers?|fees?|costs?)\b", re.I)
_PRICING_NEWS = re.compile(r"\b(?:pric(?:e|es|ing)|rates?|discounts?|fees?|costs?|revenue|monetization|ARPU|subscribers?)\b", re.I)
_OFF_TOPIC_HEADLINE = re.compile(r"\b(?:price targets?|stock ratings?|stock valuation|how to get|ways to get|workarounds?)\b|^opinion\s*[|:]", re.I)
_GENERIC_TOPIC_WORDS = frozenset("rate rates price prices pricing monthly month annually year plan plans subscription subscriptions tier tiers".split())
_PLAN_VARIANTS = frozenset("individual student family duo basic standard plus enterprise ultra max".split())


def _date(value: str) -> datetime | None:
    try:
        date = parsedate_to_datetime(value)
    except (ValueError, TypeError, OverflowError):
        try:
            date = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    return date.replace(tzinfo=timezone.utc) if date.tzinfo is None else date.astimezone(timezone.utc)


def _plain_text(html: str) -> str:
    return " ".join(BeautifulSoup(html, "html.parser").get_text(" ", strip=True).split())


def _items(xml: bytes, official_publisher: str | None = None) -> list[ResearchNewsItem]:
    root = ElementTree.fromstring(xml)
    items = []
    for entry in (root.findall("channel/item") or root.findall("{*}entry"))[:30]:
        publisher = official_publisher or (entry.findtext("source") or "Google News").strip()
        title = (entry.findtext("{*}title") or "").strip().removesuffix(f" - {publisher}").strip()
        url = (entry.findtext("{*}link") or "").strip()
        if not url:
            url = next((link.get("href", "") for link in entry.findall("{*}link") if link.get("rel", "alternate") == "alternate"), "")
        date = _date(entry.findtext("pubDate") or entry.findtext("{*}published") or entry.findtext("{*}updated") or "")
        if not title or not date or not url.startswith("https://"):
            continue
        description = ""
        if official_publisher:
            description = _plain_text(entry.findtext("description") or entry.findtext("{*}summary") or "")
            description = re.sub(r"\s*\[\s*(?:…|\.\.\.)\s*\].*$", "", description)
            if len(description) > 420:
                stop = description.rfind(". ", 120, 420)
                description = description[:stop + 1] if stop != -1 else description[:417].rsplit(" ", 1)[0] + "…"
        items.append(ResearchNewsItem(title=title, publisher=publisher, published_at=date, description=description, url=url))
    return items


async def recent_company_news(
    client: httpx.AsyncClient, company: str, subject: str, focus: set[str], *, decision: str,
) -> list[ResearchNewsItem]:
    pricing = bool(_PRICING_DECISION.search(decision))
    topic_words = focus - _GENERIC_TOPIC_WORDS
    if not topic_words and not pricing:
        return []

    async def read_feed(url: str, *, publisher: str | None = None, query: str | None = None) -> list[ResearchNewsItem]:
        params = {"q": f"{query} when:30d", "hl": "en-US", "gl": "US", "ceid": "US:en"} if query else None
        response = await client.get(url, params=params)
        response.raise_for_status()
        return _items(response.content, publisher) if len(response.content) <= 1_000_000 else []

    quoted_company = company.replace('"', "")
    company_query = f'"{quoted_company}"'
    topic_query = " ".join(f'"{word}"' for word in subject.split() if word.casefold() in topic_words)
    query = f"{company_query} {topic_query}"
    if pricing:
        query += " (price OR pricing OR subscription OR subscribers OR revenue)"
    feeds = [read_feed(GOOGLE_NEWS, query=query)]
    if (official := _COMPANY_FEEDS.get(company.casefold())):
        publisher, url = official
        feeds.append(read_feed(url, publisher=publisher))

    results = await asyncio.gather(*feeds, return_exceptions=True)
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=30)
    company_words = set(re.findall(r"[^\W_]+", company.casefold()))
    plan_variants = topic_words & _PLAN_VARIANTS
    model_words = {word for word in topic_words if any(char.isdecimal() for char in word)}
    ranked = []
    for result in results:
        if not isinstance(result, list):
            continue
        for article in result:
            text = f"{article.title} {article.description}"
            words = set(re.findall(r"[^\W_]+", text.casefold()))
            if not cutoff <= article.published_at <= now or (not article.description and not company_words <= words):
                continue
            if _OFF_TOPIC_HEADLINE.search(article.title) or (topic_words and not words & topic_words) or not model_words <= words:
                continue
            if pricing and not _PRICING_NEWS.search(text):
                continue
            if plan_variants and words & (_PLAN_VARIANTS - plan_variants) and not words & plan_variants:
                continue
            ranked.append((len(words & topic_words), article))

    selected: list[ResearchNewsItem] = []
    seen_titles: list[set[str]] = []
    ranked.sort(key=lambda row: (row[0], row[1].published_at, bool(row[1].description)), reverse=True)
    for _, article in ranked:
        title_words = set(re.findall(r"[^\W_]+", article.title.casefold())) - company_words
        duplicate = any(title_words and len(title_words & old) >= min(len(title_words), len(old)) * 0.68 for old in seen_titles)
        if duplicate or any(existing.url == article.url for existing in selected):
            continue
        selected.append(article)
        seen_titles.append(title_words)
        if len(selected) == 5:
            break
    return selected
