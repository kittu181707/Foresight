from types import SimpleNamespace

import httpx
import pytest

import app.main as api
from app.db import get_db
from app.schemas import Citation, DecisionResearchRequest, FinancialBaseline
from app.tools import apple, decision_research


@pytest.mark.asyncio
async def test_apple_preview_reads_store_and_filing_then_caches_for_the_same_decision(monkeypatch, tmp_path) -> None:
    base = "https://www.apple.com"
    product = "/shop/buy-iphone/iphone-18-pro"
    report = "/newsroom/2026/11/apple-reports-fourth-quarter-results/"
    statement = "/newsroom/pdfs/fy2026q4/FY26_Q4_Consolidated_Financial_Statements.pdf"
    pages = {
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
    upstream = httpx.MockTransport(lambda req: httpx.Response(200, text=pages[req.url.path]))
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
    assert [result["snippet"] for result in preview["product_sources"]] == ["Starts at $1,199.00 USD.", "Starts at $1,299.00 USD."]
    assert "$57.583 billion" in preview["sales_sources"][0]["snippet"]
    assert "does not break out sales or units by model" in preview["sales_sources"][0]["snippet"]
    assert preview["financial_baseline"]["current_price"] == 345.0
    assert await db.get_cache(decision_research.preview_key(request)) == preview
    other_decision = request.model_copy(update={"scenario_text": "Raise MacBook prices"})
    assert await db.get_cache(decision_research.preview_key(other_decision)) is None


@pytest.mark.asyncio
async def test_preview_researches_the_named_plan_and_filters_stock_prices(monkeypatch) -> None:
    queries = []

    async def search(query: str, limit: int) -> list[Citation]:
        queries.append(query)
        return [
            Citation(title="Spotify stock pricing and outlook", url="https://example.com/stock", snippet="Stock price: $500."),
            Citation(title="Spotify Premium Family plan price", url="https://example.com/family", snippet="The Family plan costs $18."),
            Citation(title="Spotify Premium Individual price", url="https://example.com/individual", snippet="The plan costs $12."),
            Citation(title="Spotify Premium subscriber growth", url="https://example.com/subscribers", snippet="Earnings disclosure: subscriber growth, no plan-level sales."),
            Citation(title="SoundWave Premium Individual price", url="https://example.com/other", snippet="The plan costs $10."),
        ]

    async def headlines(client, query):
        return []

    monkeypatch.setattr(decision_research, "web_search", search)
    monkeypatch.setattr(decision_research, "_recent_headlines", headlines)
    preview = await decision_research.fetch_decision_research(DecisionResearchRequest(
        company_name="Spotify Technology S.A.", scenario_text="Raise the Spotify Premium Individual price to $1,500",
    ))
    assert all('"Spotify" Premium' in query and "1,500" not in query for query in queries)
    assert [citation.url for citation in preview.product_sources] == ["https://example.com/individual"]
    assert [citation.url for citation in preview.sales_sources] == ["https://example.com/subscribers"]


_AsyncClient = httpx.AsyncClient
