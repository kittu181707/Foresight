from types import SimpleNamespace
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
import re

import httpx
import pytest

import app.main as api
from app.db import get_db
from app.schemas import Citation, DecisionResearchRequest, FinancialBaseline
from app.tools import apple, company_news, decision_research, public_evidence


@pytest.mark.asyncio
async def test_apple_preview_reads_store_and_filing_then_caches_for_the_same_decision(monkeypatch, tmp_path) -> None:
    base = "https://www.apple.com"
    product = "/shop/buy-iphone/iphone-18-pro"
    report = "/newsroom/2026/11/apple-reports-fourth-quarter-results/"
    statement = "/newsroom/pdfs/fy2026q4/FY26_Q4_Consolidated_Financial_Statements.pdf"
    pages = {
        "/w/api.php": httpx.Response(200, json={"query": {"pages": [
            {"title": "Apple", "extract": "An apple is an edible fruit.", "fullurl": "https://en.wikipedia.org/wiki/Apple"},
            {"title": "Apple Inc.", "extract": "Apple Inc. is a technology company that develops and sells consumer electronics.", "fullurl": "https://en.wikipedia.org/wiki/Apple_Inc."},
        ]}}),
        "/rss/search": "<rss><channel/></rss>",
        "/shop/buy-iphone": f'<a href="{product}">iPhone 18 Pro</a>',
        product: (
            '<script type="application/ld+json">{"@type":"Product","name":"iPhone 18 Pro",'
            '"offers":[{"lowPrice":1199,"priceCurrency":"USD"}]}</script>'
            '<script type="application/ld+json">{"@type":"Product","name":"iPhone 18 Pro Max",'
            '"offers":[{"lowPrice":1299,"priceCurrency":"USD"}]}</script>'
        ),
        "/newsroom/rss-feed.rss": f'<link href="{base}{report}"/>',
        report: f'<a href="{statement}">Quarterly statements</a>',
        statement: "%PDF-fixture",
    }
    def sources(req: httpx.Request) -> httpx.Response:
        result = pages[req.url.path]
        return result if isinstance(result, httpx.Response) else httpx.Response(200, text=result)

    upstream = httpx.MockTransport(sources)
    monkeypatch.setattr(decision_research.httpx, "AsyncClient", lambda **kw: _AsyncClient(transport=upstream, **kw))
    page = SimpleNamespace(extract_text=lambda: "Three Months Ended\nSeptember 26, 2026\n(1) Net sales by category:\niPhone $ 57,583 $ 49,025")
    monkeypatch.setattr(apple, "PdfReader", lambda _: SimpleNamespace(pages=[page]))

    async def market(ticker: str) -> FinancialBaseline:
        return FinancialBaseline(ticker=ticker, current_price=345.0)

    monkeypatch.setattr(decision_research, "fetch_fundamentals", market)
    db = get_db(str(tmp_path / "research.db"))
    await db.init()
    monkeypatch.setattr(api, "get_db", lambda: db)
    request = DecisionResearchRequest(company_name="Apple Inc.", ticker="AAPL", scenario_text="Raise iPhone 18 Pro to $1500")
    async with _AsyncClient(transport=httpx.ASGITransport(app=api.app), base_url="http://test") as client:
        response = await client.post("/api/research-preview", json=request.model_dump())

    assert response.status_code == 200
    preview = response.json()
    assert preview["company_overview"]["title"] == "Apple Inc. — company overview"
    assert "consumer electronics" in preview["company_overview"]["snippet"]
    assert [result["snippet"] for result in preview["product_sources"]] == ["Starts at $1,199.00 USD.", "Starts at $1,299.00 USD."]
    assert "$57.583 billion" in preview["sales_sources"][0]["snippet"]
    assert "does not break out sales or units by model" in preview["sales_sources"][0]["snippet"]
    assert preview["financial_baseline"]["current_price"] == 345.0
    assert preview["competitors"] == ["Google Pixel 11 Pro", "Samsung Galaxy S26 Ultra"]
    assert await db.get_cache(decision_research.preview_key(request)) == preview
    other_decision = request.model_copy(update={"scenario_text": "Raise MacBook prices"})
    assert await db.get_cache(decision_research.preview_key(other_decision)) is None


@pytest.mark.asyncio
async def test_preview_researches_the_named_plan_and_filters_stock_prices(monkeypatch) -> None:
    queries = []

    async def search(query: str, limit: int) -> list[Citation]:
        queries.append(query)
        return [
            Citation(title="StreamWave stock pricing and outlook", url="https://example.com/stock", snippet="Stock price: $500."),
            Citation(title="StreamWave Premium Family plan price", url="https://example.com/family", snippet="The Family plan costs $18."),
            Citation(title="StreamWave Premium Individual price", url="https://example.com/individual", snippet="The plan costs $12."),
            Citation(title="StreamWave Premium subscriber growth", url="https://example.com/subscribers", snippet="Earnings disclosure: subscriber growth, no plan-level sales."),
            Citation(title="SoundWave Premium Individual price", url="https://example.com/other", snippet="The plan costs $10."),
        ]

    async def headlines(client, query):
        return []

    async def company_profile(client, company):
        return None

    async def recent_news(client, company, subject, focus, *, decision):
        return []

    monkeypatch.setattr(decision_research, "web_search", search)
    monkeypatch.setattr(decision_research, "_recent_headlines", headlines)
    monkeypatch.setattr(decision_research, "company_overview", company_profile)
    monkeypatch.setattr(decision_research, "recent_company_news", recent_news)
    preview = await decision_research.fetch_decision_research(DecisionResearchRequest(
        company_name="StreamWave Technology S.A.", scenario_text="Raise the StreamWave Premium Individual price to $1,500",
    ))
    assert all('"StreamWave" Premium' in query and "1,500" not in query for query in queries)
    assert [citation.url for citation in preview.product_sources] == ["https://example.com/individual"]
    assert [citation.url for citation in preview.sales_sources] == ["https://example.com/subscribers"]


@pytest.mark.asyncio
async def test_spotify_findings_use_official_regular_price_and_company_wide_subscribers() -> None:
    public_paragraph = (
        "Today, more listeners than ever can discover, manage and enjoy over 100 million tracks, "
        "8 million podcast titles, and 800,000 audiobooks in select markets on Spotify. "
        "We are the world’s most popular audio streaming subscription service with 788 million users, "
        "including 306 million subscribers, in 184 markets."
    )
    pages = {
        public_evidence.SPOTIFY_PRICING: (
            '<div data-event-plan-name="Premium Individual">$0 for 3 months $12.99 / month after</div>'
            '<div data-event-plan-name="Premium Family">$21.99 / month</div>'
        ),
        public_evidence.SPOTIFY_COMPANY: f'<main><p>{public_paragraph}</p></main>',
    }
    upstream = httpx.MockTransport(lambda req: httpx.Response(200, headers={"content-type": "text/html"}, text=pages[str(req.url)]))
    async with _AsyncClient(transport=upstream) as client:
        prices = await public_evidence.spotify_prices(client, "Increase Premium Individual price by 25%")
        subscribers = await public_evidence.spotify_subscribers(client)

    assert len(prices) == 1 and "$12.99 per month in the U.S. after the introductory offer" in prices[0].snippet
    assert "$0" not in prices[0].snippet and "Family" not in prices[0].title
    assert subscribers[0].snippet == public_paragraph


@pytest.mark.asyncio
async def test_publisher_finding_uses_matching_article_text() -> None:
    article = "<article><p>A competing service charges $25 per month for its own Creator subscription.</p>"
    article += "<p>StreamWave now charges $16 per month for the Creator subscription in the United States.</p></article>"
    upstream = httpx.MockTransport(lambda req: httpx.Response(200, headers={"content-type": "text/html"}, text=article))
    source = Citation(title="StreamWave Creator subscription pricing", url="https://www.cnbc.com/example", snippet="Search result.")
    async with _AsyncClient(transport=upstream) as client:
        result = await public_evidence.publisher_excerpt(client, source, {"streamwave"}, {"creator"}, re.compile(r"\bsubscription\b"))

    assert result.snippet == "StreamWave now charges $16 per month for the Creator subscription in the United States."
    assert result.url == source.url


@pytest.mark.asyncio
async def test_company_news_keeps_only_matches_for_the_company_and_pricing_decision() -> None:
    now = datetime.now(timezone.utc)

    def item(title: str, path: str, days_ago: int, description: str = "") -> str:
        return (f"<item><title>{title}</title><link>https://example.com/{path}</link>"
                f"<pubDate>{format_datetime(now - timedelta(days=days_ago))}</pubDate>"
                f"<source>Tech Press</source><description><![CDATA[{description}]]></description></item>")

    def feed(req: httpx.Request) -> httpx.Response:
        if req.url.host == "newsroom.spotify.com":
            entries = (item("Spotify changes Premium Family pricing", "newsroom", 2, "<p>The monthly Family rate changes next quarter.</p>")
                       + item("Bad Bunny Is Spotify’s Global Top Artist", "artist", 1, "<p>Spotify Wrapped streams hit a record.</p>"))
        else:
            assert '"Spotify" "Premium" "family"' in req.url.params["q"]
            assert "when:30d" in req.url.params["q"] and "price OR pricing" in req.url.params["q"]
            entries = (
                item("Spotify introduces a Premium family discount - Tech Press", "premium", 3)
                + item("Spotify introduces a Premium family discount - Tech Press", "duplicate", 3)
                + item("Spotify expands artist tools", "tools", 1)
                + item("Spotify announces new Premium Family pricing", "stale", 50)
                + item("Another company announces a new Premium plan", "unrelated", 1)
                + item("Dodgers fans going wild for Spotify Wrapped", "wrapped", 1)
                + item("9 Ways to Get Spotify Premium for Free", "workaround", 1)
                + item("Spotify Premium price target raised by analysts", "stock", 1)
                + item("Spotify Premium Individual pricing changes", "different-plan", 1)
            )
        return httpx.Response(200, text=f"<rss><channel>{entries}</channel></rss>")

    async with _AsyncClient(transport=httpx.MockTransport(feed)) as client:
        news = await company_news.recent_company_news(client, "Spotify", "Premium family", {"premium", "family"}, decision="Raise Spotify Premium Family price")

    assert [article.url for article in news] == ["https://example.com/newsroom", "https://example.com/premium"]
    assert news[0].publisher == "Spotify Newsroom" and news[0].description == "The monthly Family rate changes next quarter."
    assert news[1].publisher == "Tech Press" and not news[1].description


_AsyncClient = httpx.AsyncClient


@pytest.mark.asyncio
async def test_absent_news_uses_spotify_named_streaming_competitors(monkeypatch) -> None:
    async def no_results(*args, **kwargs):
        return []

    monkeypatch.setattr(decision_research, "recent_company_news", no_results)
    monkeypatch.setattr(decision_research, "spotify_prices", no_results)
    monkeypatch.setattr(decision_research, "spotify_subscribers", no_results)
    result = await decision_research.fetch_decision_research(DecisionResearchRequest(
        company_name="Spotify", scenario_text="Increase Premium subscription prices",
    ))
    assert result.recent_news == []
    assert result.competitors == ["Apple Music", "YouTube Music", "Amazon Music", "Deezer"]
    assert result.competitor_source and result.competitor_source.startswith("https://www.sec.gov/")
