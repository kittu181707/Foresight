"""Live market evidence. Only explicit search terms leave the project."""

import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from bs4 import BeautifulSoup

from .imports import MONEY, webpage


def fetch(url, headers=None):
    request = Request(url, headers={"User-Agent": "Foresight/1.0"})
    for key, value in (headers or {}).items():
        request.add_unredirected_header(key, value)
    # Retry a single transient failure on free public reads. Never repeat a paid request.
    for attempt in range(2):
        try:
            with urlopen(request, timeout=18) as response:
                limit = (
                    5_000_000
                    if urlsplit(url).hostname in ("www.sec.gov", "data.sec.gov")
                    else 1_500_000
                )
                if url.startswith("https://data.sec.gov/api/xbrl/companyfacts/"):
                    limit = 24_000_000
                raw = response.read(limit + 1)
                if len(raw) > limit:
                    raise ValueError
                return raw
        except (OSError, HTTPException) as exc:
            if (
                attempt
                or headers
                or (isinstance(exc, HTTPError) and exc.code not in (408, 500, 502, 503, 504))
            ):
                raise
            time.sleep(1)


BENCHMARK = re.compile(
    r"\b(?:NPS|net promoter score|(?:churn|retention|conversion|acquisition|renewal) rate|"
    r"ARPU|average revenue per (?:customer|user|subscriber)|customer acquisition cost|"
    r"cost per unit|unit cost|customer lifetime value|annual revenue|gross profit)\b",
    re.IGNORECASE,
)
AUDIENCE = re.compile(
    r"\b(?:customer|subscriber|segment|audience|demographic|retention|income|loyalty|age group)s?\b",
    re.IGNORECASE,
)


def excerpt(parts, query, limit=850):
    """Preserve literal sentences. Do not turn neighboring page fragments into a single claim."""
    body = "\n".join(t for _, t in parts)[:150000]
    phrases = list(
        dict.fromkeys(
            " ".join(s.split()) for s in re.split(r"[\r\n]+|(?<=[.!?])\s+", body) if s.strip()
        )
    )
    if not phrases:
        return ""
    # Reserve separate space for company measures, pricing and audience context.
    name = query.strip().casefold()
    candidates = [s for s in phrases if 5 <= len(s) <= 480]
    priority = []
    for kind in (BENCHMARK, MONEY, AUDIENCE):
        relevant = [s for s in candidates if kind.search(s)]
        relevant.sort(key=lambda s: name not in s.casefold())
        priority.append(relevant)
    # Keep complete percentage breakdowns together, including semicolon-separated bands.
    mixes = [
        s
        for s in phrases
        if len(s) <= limit and s.count("%") >= 2 and AUDIENCE.search(s) and name in s.casefold()
    ]
    text = []
    left = limit
    for s in [
        *mixes[:1],
        *priority[0][:2],
        phrases[0],
        *priority[1][:2],
        *priority[2][:2],
        *phrases,
    ]:
        if left < 5:
            break
        if s not in text and len(s) <= left:
            text.append(s)
            left -= len(s) + 3
    return " | ".join(text) or phrases[0][:limit]


def sources(settings):
    query = settings["query"]
    country = settings["country"]
    errors = []
    results = []

    def add(kind, url, text, published=None):
        if urlsplit(url).scheme not in {"https", "http"} or not urlsplit(url).hostname:
            return
        excerpt = " ".join(str(text).split())[:850]
        if not excerpt or any(x["url"] == url for x in results):
            return
        results.append(
            {
                "id": len(results) + 1,
                "kind": kind,
                "url": url,
                "excerpt": excerpt,
                "published": published,
                "captured": datetime.now(UTC).isoformat(),
                "prices": list(dict.fromkeys(m.group() for m in MONEY.finditer(excerpt)))[:6],
            }
        )

    def collect(name, fn):
        before = len(results)
        try:
            fn()
            if len(results) == before:
                errors.append(name + " returned no new readable evidence.")
        except HTTPError as exc:
            errors.append(f"{name} returned HTTP {exc.code}.")
        except (OSError, HTTPException):
            errors.append(name + " connection failed after the allowed attempts.")
        except (ValueError, TypeError, LookupError, ElementTree.ParseError):
            errors.append(name + " unavailable or malformed.")

    def page(url):
        final, parts = webpage(url)
        add("Public page", final, excerpt(parts, query))

    for url in settings["urls"]:
        collect(url, lambda url=url: page(url))

    def news():
        params = {"q": query}
        if country:
            params.update(gl=country, hl="en-" + country, ceid=country + ":en")
        raw = fetch("https://news.google.com/rss/search?" + urlencode(params))
        if b"<!ENTITY" in raw.upper() or b"<!DOCTYPE" in raw.upper():
            raise ValueError
        for item in ElementTree.fromstring(raw).findall("./channel/item")[:10]:
            add(
                "News headline",
                item.findtext("link") or "",
                item.findtext("title") or "",
                item.findtext("pubDate"),
            )

    def search():
        key = os.getenv("BRAVE_SEARCH_API_KEY")
        if not key:
            errors.append("Brave Search requires a server API key.")
            return
        params = {"q": query, "count": 5}
        if country:
            params["country"] = country
        raw = fetch(
            "https://api.search.brave.com/res/v1/web/search?" + urlencode(params),
            {"X-Subscription-Token": key, "Accept": "application/json"},
        )
        for item in json.loads(raw)["web"]["results"][:5]:
            text = BeautifulSoup(
                item["title"] + " " + item.get("description", ""), "html.parser"
            ).get_text(" ", strip=True)
            add("Web search excerpt", item["url"], text, item.get("age"))

    def apps():
        params = {"term": query, "entity": "software", "country": country, "limit": 5}
        raw = fetch("https://itunes.apple.com/search?" + urlencode(params))
        for item in json.loads(raw)["results"][:5]:
            price = (
                f"{item['currency']} {item['price']}"
                if item.get("price") is not None and item.get("currency")
                else ""
            )
            add(
                "App Store listing",
                item["trackViewUrl"],
                " | ".join([item["trackName"], price, item.get("description", "")]),
                item.get("currentVersionReleaseDate"),
            )

    def economy():
        code = settings["indicator"]
        url = f"https://api.worldbank.org/v2/country/{country}/indicator/{code}?format=json&per_page=12"
        rows = [r for r in json.loads(fetch(url))[1] if r["value"] is not None]
        points = [str(r["date"]) + " = " + str(r["value"]) for r in rows[:5]]
        if points:
            add(
                "World Bank",
                url,
                rows[0]["country"]["value"]
                + " · "
                + rows[0]["indicator"]["value"]
                + " · "
                + ", ".join(points),
                str(rows[0]["date"]),
            )

    if settings["news"]:
        collect("News", news)
    if settings["store"]:
        collect("App Store", apps)
    if settings["brave"]:
        collect("Brave Search", search)
    if settings["indicator"]:
        collect("World Bank", economy)
    return results, errors


def benchmark_sources(settings):
    """Independent free news queries keep popular general news from crowding out metrics."""
    topics = {
        "Customer metrics": '"net promoter score" OR "churn rate" OR "retention rate"',
        "Audience": '"customer demographics" OR "age distribution" OR "household income"',
        "Economics": '"ARPU" OR "customer acquisition cost" OR "unit cost" OR "annual revenue"',
    }

    def collect(topic):
        lookup = f"{settings['query']} ({topic})"
        return sources(
            dict(settings, query=lookup, urls=[], brave=False, store=False, indicator="")
        )

    rows, gaps = [], []
    with ThreadPoolExecutor(max_workers=len(topics)) as pool:
        for label, (items, errors) in zip(topics, pool.map(collect, topics.values())):
            rows.extend(items)
            gaps.extend(f"{label} · {error}" for error in errors)
    return rows, gaps


def extracts(items, query):
    """Allocate a bounded model context across source types and query-relevant snippets."""
    words = set(re.findall(r"\w+", query.lower()))
    selected = []
    ordered = sorted(
        items,
        key=lambda x: len(words.intersection(re.findall(r"\w+", x["excerpt"].lower()))),
        reverse=True,
    )
    for item in ordered:
        if not any(s["kind"] == item["kind"] for s in selected):
            selected.append(item)
    selected.extend(x for x in ordered if x not in selected)
    return [
        {"id": s["id"], "type": s["kind"], "text": s["excerpt"][:380], "date": s["published"]}
        for s in selected[:8]
    ]
