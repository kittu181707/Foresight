import json
import os

from fastapi.testclient import TestClient

from foresight import discovery, market
from foresight.main import create_app


def page(title, extract):
    return {
        "query": {
            "pages": [
                {
                    "title": title,
                    "extract": extract,
                    "fullurl": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
                }
            ]
        }
    }


def test_identity_keeps_an_exact_company_article(monkeypatch):
    calls = []

    def fetch(url, headers=None):
        calls.append(url)
        assert "list=search" not in url
        return json.dumps(
            page(
                "Spotify",
                "Spotify is a Swedish audio streaming and media services provider.",
            )
        ).encode()

    monkeypatch.setattr(discovery.signals, "fetch", fetch)
    found = discovery.identity("Spotify")
    assert found["title"] == "Spotify"
    assert found["alternates"] == []
    assert len(calls) == 1


def test_identity_resolves_a_name_whose_article_is_not_a_company(monkeypatch):
    def fetch(url, headers=None):
        if "list=search" in url:
            return json.dumps(
                {
                    "query": {
                        "search": [
                            {"title": "Apple Inc."},
                            {"title": "Apple Store"},
                        ]
                    }
                }
            ).encode()
        if "Apple_Inc" in url or "Apple+Inc" in url or "Apple%20Inc" in url:
            return json.dumps(
                page(
                    "Apple Inc.",
                    "Apple Inc. is an American multinational technology company.",
                )
            ).encode()
        if "Apple_Store" in url or "Apple+Store" in url or "Apple%20Store" in url:
            return json.dumps(
                page(
                    "Apple Store",
                    "The Apple Store is a chain of retail stores owned by Apple.",
                )
            ).encode()
        return json.dumps(
            page("Apple", "An apple is the round, edible fruit of an apple tree.")
        ).encode()

    monkeypatch.setattr(discovery.signals, "fetch", fetch)
    found = discovery.identity("Apple")
    assert found["title"] == "Apple Inc."
    assert "Apple Store" in found["alternates"]
    assert "technology company" in found["excerpt"]


def test_intelligence_keeps_research_when_model_returns_25_claims():
    quotes = [f"Claim {i} about the public offer." for i in range(25)]
    payload = {
        "claims": [{"topic": "Product", "source": 1, "quote": quote} for quote in quotes],
        "customer_locations": [],
        "industry": None,
    }
    result = discovery.Intelligence.model_validate(payload)
    assert len(result.claims) == 25
    overflow = {
        "claims": [
            {"topic": "Product", "source": 1, "quote": f"Claim {i} about the public offer."}
            for i in range(40)
        ],
        "customer_locations": [],
        "industry": None,
    }
    trimmed = discovery.Intelligence.model_validate(overflow)
    assert len(trimmed.claims) == discovery.CLAIM_LIMIT


def test_intelligence_keeps_unknown_purchase_cycle():
    quote = "Shopify Inc. is a Canadian multinational e-commerce company."
    payload = {
        "claims": [{"topic": "Product", "source": 1, "quote": quote}],
        "customer_locations": [],
        "industry": {
            "sector": "E-commerce",
            "source": 1,
            "quote": quote,
            "purchase_cycle": "",
            "decision_factors": "Merchants compare platform fees and checkout tools.",
            "barriers": "Switching storefronts has migration cost.",
        },
    }
    empty = discovery.Intelligence.model_validate(payload)
    assert empty.industry is not None
    assert empty.industry.purchase_cycle is None
    missing = dict(payload)
    missing["industry"] = {
        key: value for key, value in payload["industry"].items() if key != "purchase_cycle"
    }
    omitted = discovery.Intelligence.model_validate(missing)
    assert omitted.industry is not None
    assert omitted.industry.purchase_cycle is None
    blank = discovery.Intelligence.model_validate(
        {**payload, "industry": {**payload["industry"], "purchase_cycle": "   "}}
    )
    assert blank.industry is not None
    assert blank.industry.purchase_cycle is None


def industry_payload(**overrides):
    quote = "Shopify Inc. is a Canadian multinational e-commerce company."
    industry = {
        "sector": "E-commerce",
        "source": 1,
        "quote": quote,
        "purchase_cycle": "Merchants review plans as stores grow.",
        "decision_factors": "Merchants compare platform fees and checkout tools.",
        "barriers": "Switching storefronts has migration cost.",
    }
    industry.update(overrides)
    return {
        "claims": [{"topic": "Product", "source": 1, "quote": quote}],
        "customer_locations": [],
        "industry": industry,
    }


def test_intelligence_keeps_unknown_decision_factors_and_barriers():
    for field in ("decision_factors", "barriers"):
        empty = discovery.Intelligence.model_validate(industry_payload(**{field: ""}))
        assert empty.industry is not None
        assert getattr(empty.industry, field) is None
        omitted_industry = {
            key: value for key, value in industry_payload()["industry"].items() if key != field
        }
        omitted = discovery.Intelligence.model_validate(
            {**industry_payload(), "industry": omitted_industry}
        )
        assert omitted.industry is not None
        assert getattr(omitted.industry, field) is None
        blank = discovery.Intelligence.model_validate(industry_payload(**{field: "   "}))
        assert blank.industry is not None
        assert getattr(blank.industry, field) is None
    both = discovery.Intelligence.model_validate(
        industry_payload(decision_factors="", barriers="", purchase_cycle="")
    )
    assert both.industry is not None
    assert both.industry.decision_factors is None
    assert both.industry.barriers is None
    assert both.industry.purchase_cycle is None
    assert both.claims


def test_intelligence_keeps_claims_when_optional_fields_are_empty():
    quote = "Shopify Inc. is a Canadian multinational e-commerce company."
    missing_claims = discovery.Intelligence.model_validate(
        {"customer_locations": [], "industry": None}
    )
    assert missing_claims.claims == []
    dropped = discovery.Intelligence.model_validate(
        {
            "claims": [
                {"topic": "Product", "source": 1, "quote": ""},
                {"topic": "Product", "source": 1, "quote": quote},
            ],
            "customer_locations": ["", "Canada", "   "],
            "industry": None,
        }
    )
    assert [claim.quote for claim in dropped.claims] == [quote]
    assert dropped.customer_locations == ["Canada"]
    incomplete = discovery.Intelligence.model_validate(industry_payload(sector="", quote=quote))
    assert incomplete.industry is None
    assert incomplete.claims
    blank_industry = discovery.Intelligence.model_validate(
        {"claims": [{"topic": "Product", "source": 1, "quote": quote}], "industry": ""}
    )
    assert blank_industry.industry is None
    strict = industry_payload()
    kept = discovery.Intelligence.model_validate(strict)
    assert kept.industry is not None
    assert kept.industry.sector == "E-commerce"
    assert kept.industry.quote == quote


def test_population_keeps_groups_when_a_brief_is_empty():
    result = discovery.Population.model_validate(
        {
            "segments": [
                {"name": "Empty brief", "brief": "", "source": 1, "weight": 40},
                {
                    "name": "Independent store owners",
                    "brief": "Merchants comparing checkout tools against their current storefront habit.",
                    "source": 1,
                    "weight": 60,
                },
            ]
        }
    )
    assert [group.name for group in result.segments] == ["Independent store owners"]
    omitted = discovery.Population.model_validate({})
    assert omitted.segments == []


def test_cited_offer_uses_business_model_when_no_product_claim():
    offer = discovery.cited_offer(
        {
            "claims": [
                {
                    "topic": "Business model",
                    "source": 2,
                    "quote": "Netflix is a subscription streaming service.",
                }
            ],
            "items": [
                {
                    "id": 2,
                    "kind": "Company overview · verify identity",
                    "url": "https://en.wikipedia.org/wiki/Netflix",
                    "excerpt": "Netflix is an American streaming service.",
                }
            ],
            "identity": {
                "excerpt": "Netflix is an American streaming service.",
                "url": "https://en.wikipedia.org/wiki/Netflix",
            },
        }
    )
    assert offer["value"] == "Netflix is a subscription streaming service."
    assert offer["source_index"] == 2


SHOPIFY_HEADLINE = "Shopify Unveils Shell: AI-Powered Custom Software for All Entrepreneurs"
SHOPIFY_WIKI = (
    "Shopify Inc. is a Canadian multinational e-commerce company that provides a platform "
    "for online stores and retail point-of-sale systems."
)
SHOPIFY_PAGE = "Shopify is a commerce platform that lets you start, grow, and manage a business."
SHOPIFY_PRICE = "Shopify plans start with a monthly subscription for online stores."
SHOPIFY_MODEL = "Shopify earns revenue from subscriptions and merchant services."


def shopify_research(**overrides):
    result = {
        "claims": [
            {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE},
            {"topic": "Product", "source": 3, "quote": SHOPIFY_WIKI},
            {"topic": "Pricing", "source": 2, "quote": SHOPIFY_PRICE},
            {"topic": "Business model", "source": 2, "quote": SHOPIFY_MODEL},
        ],
        "items": [
            {
                "id": 1,
                "kind": "News headline",
                "url": "https://news.google.com/articles/shopify-shell",
                "excerpt": SHOPIFY_HEADLINE,
            },
            {
                "id": 2,
                "kind": "Public page",
                "url": "https://www.shopify.com/",
                "excerpt": SHOPIFY_PAGE,
            },
            {
                "id": 3,
                "kind": "Company overview · verify identity",
                "url": "https://en.wikipedia.org/wiki/Shopify",
                "excerpt": SHOPIFY_WIKI,
            },
        ],
        "identity": {
            "excerpt": SHOPIFY_WIKI,
            "url": "https://en.wikipedia.org/wiki/Shopify",
        },
    }
    result.update(overrides)
    return result


def test_cited_offer_prefers_product_model_official_wikipedia_then_pricing():
    product = discovery.cited_offer(shopify_research())
    assert product["value"] == SHOPIFY_WIKI
    assert product["source_index"] == 3

    model = discovery.cited_offer(
        shopify_research(
            claims=[
                {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE},
                {"topic": "Pricing", "source": 2, "quote": SHOPIFY_PRICE},
                {"topic": "Business model", "source": 2, "quote": SHOPIFY_MODEL},
            ]
        )
    )
    assert model["value"] == SHOPIFY_MODEL
    assert model["source_index"] == 2

    page = discovery.cited_offer(
        shopify_research(
            claims=[
                {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE},
                {"topic": "Pricing", "source": 2, "quote": SHOPIFY_PRICE},
            ]
        )
    )
    assert page["value"] == SHOPIFY_PAGE
    assert page["source_index"] == 2

    pricing = discovery.cited_offer(
        shopify_research(
            claims=[{"topic": "Pricing", "source": 2, "quote": SHOPIFY_PRICE}],
            items=[
                {
                    "id": 1,
                    "kind": "News headline",
                    "url": "https://news.google.com/articles/shopify-shell",
                    "excerpt": SHOPIFY_HEADLINE,
                },
                {
                    "id": 2,
                    "kind": "Public page",
                    "url": "https://www.shopify.com/pricing",
                    "excerpt": SHOPIFY_PRICE,
                },
            ],
            identity=None,
        )
    )
    assert pricing["value"] == SHOPIFY_PRICE
    assert pricing["source_index"] == 2

    wiki = discovery.cited_offer(
        shopify_research(
            claims=[{"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE}],
            items=[
                {
                    "id": 1,
                    "kind": "News headline",
                    "url": "https://news.google.com/articles/shopify-shell",
                    "excerpt": SHOPIFY_HEADLINE,
                },
                {
                    "id": 2,
                    "kind": "Company overview · verify identity",
                    "url": "https://en.wikipedia.org/wiki/Shopify",
                    "excerpt": SHOPIFY_WIKI,
                },
            ],
        )
    )
    assert wiki["value"] == SHOPIFY_WIKI
    assert wiki["source_index"] == 2


SHOPIFY_WIKI_INTRO = (
    "Shopify Inc. is a Canadian multinational e-commerce company headquartered in Ottawa, Ontario, "
    "that operates a cloud e-commerce management platform (CEMP) for retail point-of-sale systems. "
    "The company has over five million customers and processed US$292.3 billion in transactions in 2024, "
    "of which 57% was in the United States."
)
SHOPIFY_FRAGMENT = (
    "operates a cloud e-commerce management platform (CEMP) for retail point-of-sale systems"
)
SHOPIFY_SENTENCE = (
    "Shopify Inc. is a Canadian multinational e-commerce company headquartered in Ottawa, Ontario, "
    "that operates a cloud e-commerce management platform (CEMP) for retail point-of-sale systems."
)


def test_cited_offer_repairs_mid_sentence_wikipedia_fragment():
    offer = discovery.cited_offer(
        {
            "claims": [{"topic": "Product", "source": 1, "quote": SHOPIFY_FRAGMENT}],
            "items": [
                {
                    "id": 1,
                    "kind": "Company overview · verify identity",
                    "url": "https://en.wikipedia.org/wiki/Shopify",
                    "excerpt": SHOPIFY_WIKI_INTRO,
                }
            ],
            "identity": {
                "excerpt": SHOPIFY_WIKI_INTRO,
                "url": "https://en.wikipedia.org/wiki/Shopify",
            },
        }
    )
    assert offer is not None
    assert offer["value"] == SHOPIFY_SENTENCE
    assert offer["value"].startswith("Shopify Inc.")
    assert not offer["value"].startswith("operates")
    assert SHOPIFY_FRAGMENT in offer["value"]
    assert offer["value"] in SHOPIFY_WIKI_INTRO
    assert offer["source_index"] == 1


def test_cited_offer_uses_nearby_complete_sentence_when_fragment_has_no_subject():
    excerpt = (
        "operates a cloud e-commerce management platform for stores. "
        "Shopify sells checkout software to merchants."
    )
    offer = discovery.cited_offer(
        {
            "claims": [
                {
                    "topic": "Product",
                    "source": 1,
                    "quote": "operates a cloud e-commerce management platform for stores",
                }
            ],
            "items": [
                {
                    "id": 1,
                    "kind": "Company overview · verify identity",
                    "url": "https://en.wikipedia.org/wiki/Shopify",
                    "excerpt": excerpt,
                }
            ],
            "identity": {"excerpt": excerpt, "url": "https://en.wikipedia.org/wiki/Shopify"},
        }
    )
    assert offer is not None
    assert offer["value"] == "Shopify sells checkout software to merchants."
    assert offer["value"] in excerpt


def test_cited_offer_stays_empty_when_only_unrepairable_fragment_exists():
    offer = discovery.cited_offer(
        {
            "claims": [{"topic": "Product", "source": 1, "quote": SHOPIFY_FRAGMENT}],
            "items": [
                {
                    "id": 1,
                    "kind": "Company overview · verify identity",
                    "url": "https://en.wikipedia.org/wiki/Shopify",
                    "excerpt": SHOPIFY_FRAGMENT,
                }
            ],
            "identity": {
                "excerpt": SHOPIFY_FRAGMENT,
                "url": "https://en.wikipedia.org/wiki/Shopify",
            },
        }
    )
    assert offer is None


def test_cited_offer_stays_empty_without_product_copy():
    offer = discovery.cited_offer(
        {
            "claims": [
                {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE},
                {
                    "topic": "Financial baseline",
                    "source": 2,
                    "quote": "Shopify reported quarterly revenue growth.",
                },
            ],
            "items": [
                {
                    "id": 1,
                    "kind": "News headline",
                    "url": "https://news.google.com/articles/shopify-shell",
                    "excerpt": SHOPIFY_HEADLINE,
                },
                {
                    "id": 2,
                    "kind": "Web citation",
                    "url": "https://example.invalid/shopify-earnings",
                    "excerpt": "Shopify reported quarterly revenue growth.",
                },
            ],
            "identity": None,
        }
    )
    assert offer is None


def test_news_http_429_keeps_official_page(monkeypatch):
    from urllib.error import HTTPError

    from foresight import signals

    def fetch(url, headers=None):
        if "news.google.com" in url:
            raise HTTPError(url, 429, "Too Many Requests", hdrs=None, fp=None)
        raise AssertionError(url)

    monkeypatch.setattr(signals, "fetch", fetch)
    monkeypatch.setattr(
        signals,
        "webpage",
        lambda url: (url, [("Page", "Shopify is a commerce platform for online stores.")]),
    )
    items, gaps = signals.sources(
        {
            "query": "Shopify",
            "country": "",
            "urls": ["https://www.shopify.com/"],
            "news": True,
            "store": False,
            "brave": False,
            "indicator": "",
        }
    )
    assert any(item["kind"] == "Public page" for item in items)
    assert any("429" in gap for gap in gaps)
    assert not any(item["kind"] == "News headline" for item in items)


def discover_client(tmp_path, monkeypatch):
    monkeypatch.setenv("FORESIGHT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "offline-unit-test")
    monkeypatch.setattr(market, "lab_info", lambda: {"name": "test"})
    url = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'offer.db'}"
    return TestClient(create_app(url), headers={"X-Foresight": "workspace"})


def test_discover_does_not_prefill_offer_from_news_headline(tmp_path, monkeypatch):
    monkeypatch.setattr(
        discovery,
        "identity",
        lambda _: {
            "kind": "Company overview · verify identity",
            "title": "Shopify",
            "url": "https://en.wikipedia.org/wiki/Shopify",
            "excerpt": SHOPIFY_WIKI,
            "captured": "today",
            "published": None,
            "prices": [],
            "alternates": [],
        },
    )
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "News headline",
                    "excerpt": SHOPIFY_HEADLINE,
                    "url": "https://news.google.com/articles/shopify-shell",
                    "captured": "today",
                    "published": None,
                    "prices": [],
                }
            ],
            [],
        ),
    )
    monkeypatch.setattr(discovery.signals, "benchmark_sources", lambda _: ([], []))
    calls = {"n": 0}

    def complete(*_):
        calls["n"] += 1
        if calls["n"] == 1:
            return {
                "message": {
                    "content": json.dumps(
                        {
                            "claims": [
                                {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE}
                            ],
                            "customer_locations": [],
                            "industry": None,
                        }
                    )
                }
            }
        return {"message": {"content": json.dumps({"segments": []})}}

    monkeypatch.setattr(market, "complete", complete)
    with discover_client(tmp_path, monkeypatch) as client:
        path = (
            "/api/projects/"
            + client.post(
                "/api/projects",
                json={"question": "Research Shopify", "objective": "Review the public offer"},
            ).json()["id"]
        )
        response = client.post(
            path + "/discover",
            json={
                "revision": 1,
                "query": "Shopify",
                "country": "",
                "url": "",
                "company": True,
                "news": True,
                "store": False,
                "brave": False,
                "demographics": False,
            },
        )
        assert response.is_success, response.text
        doc = response.json()
        assert doc["facts"]["offer"]["value"] == discovery.clip_offer(SHOPIFY_WIKI)
        assert SHOPIFY_HEADLINE not in doc["facts"]["offer"]["value"]


def test_discover_prefills_complete_offer_from_mid_sentence_wikipedia_fragment(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(
        discovery,
        "identity",
        lambda _: {
            "kind": "Company overview · verify identity",
            "title": "Shopify",
            "url": "https://en.wikipedia.org/wiki/Shopify",
            "excerpt": SHOPIFY_WIKI_INTRO,
            "captured": "today",
            "published": None,
            "prices": [],
            "alternates": [],
        },
    )
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "News headline",
                    "excerpt": SHOPIFY_HEADLINE,
                    "url": "https://news.google.com/articles/shopify-shell",
                    "captured": "today",
                    "published": None,
                    "prices": [],
                }
            ],
            [],
        ),
    )
    monkeypatch.setattr(discovery.signals, "benchmark_sources", lambda _: ([], []))
    calls = {"n": 0}

    def complete(*_):
        calls["n"] += 1
        if calls["n"] == 1:
            return {
                "message": {
                    "content": json.dumps(
                        {
                            "claims": [
                                {"topic": "Product", "source": 1, "quote": SHOPIFY_HEADLINE},
                                {"topic": "Product", "source": 2, "quote": SHOPIFY_FRAGMENT},
                            ],
                            "customer_locations": [],
                            "industry": None,
                        }
                    )
                }
            }
        return {"message": {"content": json.dumps({"segments": []})}}

    monkeypatch.setattr(market, "complete", complete)
    with discover_client(tmp_path, monkeypatch) as client:
        path = (
            "/api/projects/"
            + client.post(
                "/api/projects",
                json={"question": "Research Shopify", "objective": "Review the public offer"},
            ).json()["id"]
        )
        response = client.post(
            path + "/discover",
            json={
                "revision": 1,
                "query": "Shopify",
                "country": "",
                "url": "",
                "company": True,
                "news": True,
                "store": False,
                "brave": False,
                "demographics": False,
            },
        )
        assert response.is_success, response.text
        offer = response.json()["facts"]["offer"]["value"]
        assert offer == SHOPIFY_SENTENCE
        assert offer.startswith("Shopify Inc.")
        assert not offer.startswith("operates")
        assert SHOPIFY_HEADLINE not in offer
        assert SHOPIFY_FRAGMENT in offer


def test_discover_keeps_wikipedia_when_news_returns_429(tmp_path, monkeypatch):
    monkeypatch.setattr(
        discovery,
        "identity",
        lambda _: {
            "kind": "Company overview · verify identity",
            "title": "Shopify",
            "url": "https://en.wikipedia.org/wiki/Shopify",
            "excerpt": SHOPIFY_WIKI,
            "captured": "today",
            "published": None,
            "prices": [],
            "alternates": [],
        },
    )
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "Public page",
                    "excerpt": SHOPIFY_PAGE,
                    "url": "https://www.shopify.com/",
                    "captured": "today",
                    "published": None,
                    "prices": [],
                }
            ],
            ["News returned HTTP 429."],
        ),
    )
    monkeypatch.setattr(
        discovery.signals,
        "benchmark_sources",
        lambda _: ([], ["Customer metrics · News returned HTTP 429."]),
    )
    monkeypatch.setattr(
        market,
        "complete",
        lambda *_: (_ for _ in ()).throw(OSError("model unavailable")),
    )
    with discover_client(tmp_path, monkeypatch) as client:
        path = (
            "/api/projects/"
            + client.post(
                "/api/projects",
                json={"question": "Research Shopify", "objective": "Review the public offer"},
            ).json()["id"]
        )
        response = client.post(
            path + "/discover",
            json={
                "revision": 1,
                "query": "Shopify",
                "country": "",
                "url": "https://www.shopify.com/",
                "company": True,
                "news": True,
                "store": False,
                "brave": False,
                "demographics": False,
            },
        )
        assert response.is_success, response.text
        research = response.json()["sources"][-1]["research"]
        kinds = {item["kind"] for item in research["items"]}
        assert "Public page" in kinds
        assert "Company overview · verify identity" in kinds
        assert any("429" in gap for gap in research["gaps"])
        assert response.json()["facts"]["offer"]["value"] == SHOPIFY_PAGE


SHOPIFY_GROUP = "Independent store owners"
SHOPIFY_BRIEF = "Merchants comparing checkout tools against their current storefront habit."


def test_discover_keeps_audience_when_purchase_cycle_is_empty(tmp_path, monkeypatch):
    monkeypatch.setattr(
        discovery,
        "identity",
        lambda _: {
            "kind": "Company overview · verify identity",
            "title": "Shopify",
            "url": "https://en.wikipedia.org/wiki/Shopify",
            "excerpt": SHOPIFY_WIKI,
            "captured": "today",
            "published": None,
            "prices": [],
            "alternates": [],
        },
    )
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "Public page",
                    "excerpt": SHOPIFY_PAGE,
                    "url": "https://www.shopify.com/",
                    "captured": "today",
                    "published": None,
                    "prices": [],
                }
            ],
            [],
        ),
    )
    monkeypatch.setattr(discovery.signals, "benchmark_sources", lambda _: ([], []))
    calls = {"n": 0}

    def complete(*_):
        calls["n"] += 1
        if calls["n"] == 1:
            return {
                "message": {
                    "content": json.dumps(
                        {
                            "claims": [{"topic": "Product", "source": 2, "quote": SHOPIFY_WIKI}],
                            "customer_locations": [],
                            "industry": {
                                "sector": "E-commerce",
                                "source": 2,
                                "quote": SHOPIFY_WIKI,
                                "purchase_cycle": "",
                                "decision_factors": "Merchants compare platform fees.",
                                "barriers": "Switching storefronts has migration cost.",
                            },
                        }
                    )
                }
            }
        return {
            "message": {
                "content": json.dumps(
                    {
                        "segments": [
                            {
                                "name": SHOPIFY_GROUP,
                                "brief": SHOPIFY_BRIEF,
                                "source": 1,
                                "weight": 100,
                            }
                        ]
                    }
                )
            }
        }

    monkeypatch.setattr(market, "complete", complete)
    with discover_client(tmp_path, monkeypatch) as client:
        path = (
            "/api/projects/"
            + client.post(
                "/api/projects",
                json={"question": "Research Shopify", "objective": "Review the public offer"},
            ).json()["id"]
        )
        response = client.post(
            path + "/discover",
            json={
                "revision": 1,
                "query": "Shopify",
                "country": "",
                "url": "https://www.shopify.com/",
                "company": True,
                "news": True,
                "store": False,
                "brave": False,
                "demographics": False,
            },
        )
        assert response.is_success, response.text
        research = response.json()["sources"][-1]["research"]
        assert research["industry"]["purchase_cycle"] is None
        assert research["claims"]
        assert research["segments"][0]["name"] == SHOPIFY_GROUP
        assert not any(
            "Company or population analysis unavailable" in gap for gap in research["gaps"]
        )
        assert "No complete audience proposal. Define groups manually." not in research["gaps"]
        offer = response.json()["facts"]["offer"]["value"]
        assert offer == discovery.clip_offer(SHOPIFY_WIKI)
        assert "Shell" not in offer


def test_discover_keeps_audience_when_decision_factors_and_barriers_are_empty(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(
        discovery,
        "identity",
        lambda _: {
            "kind": "Company overview · verify identity",
            "title": "Shopify",
            "url": "https://en.wikipedia.org/wiki/Shopify",
            "excerpt": SHOPIFY_WIKI,
            "captured": "today",
            "published": None,
            "prices": [],
            "alternates": [],
        },
    )
    monkeypatch.setattr(
        discovery.signals,
        "sources",
        lambda _: (
            [
                {
                    "id": 1,
                    "kind": "Public page",
                    "excerpt": SHOPIFY_PAGE,
                    "url": "https://www.shopify.com/",
                    "captured": "today",
                    "published": None,
                    "prices": [],
                }
            ],
            [],
        ),
    )
    monkeypatch.setattr(discovery.signals, "benchmark_sources", lambda _: ([], []))
    calls = {"n": 0}

    def complete(*_):
        calls["n"] += 1
        if calls["n"] == 1:
            return {
                "message": {
                    "content": json.dumps(
                        {
                            "claims": [
                                {"topic": "Product", "source": 2, "quote": SHOPIFY_WIKI},
                                {"topic": "Pricing", "source": 2, "quote": ""},
                            ],
                            "customer_locations": ["", "Canada"],
                            "industry": {
                                "sector": "E-commerce",
                                "source": 2,
                                "quote": SHOPIFY_WIKI,
                                "purchase_cycle": "",
                                "decision_factors": "",
                                "barriers": "   ",
                            },
                        }
                    )
                }
            }
        return {
            "message": {
                "content": json.dumps(
                    {
                        "segments": [
                            {
                                "name": "Incomplete group",
                                "brief": "",
                                "source": 1,
                                "weight": 20,
                            },
                            {
                                "name": SHOPIFY_GROUP,
                                "brief": SHOPIFY_BRIEF,
                                "source": 1,
                                "weight": 80,
                            },
                        ]
                    }
                )
            }
        }

    monkeypatch.setattr(market, "complete", complete)
    with discover_client(tmp_path, monkeypatch) as client:
        path = (
            "/api/projects/"
            + client.post(
                "/api/projects",
                json={"question": "Research Shopify", "objective": "Review the public offer"},
            ).json()["id"]
        )
        response = client.post(
            path + "/discover",
            json={
                "revision": 1,
                "query": "Shopify",
                "country": "",
                "url": "https://www.shopify.com/",
                "company": True,
                "news": True,
                "store": False,
                "brave": False,
                "demographics": False,
            },
        )
        assert response.is_success, response.text
        research = response.json()["sources"][-1]["research"]
        assert research["industry"]["purchase_cycle"] is None
        assert research["industry"]["decision_factors"] is None
        assert research["industry"]["barriers"] is None
        assert research["claims"]
        assert research["customer_mix"] is None
        assert research["segments"][0]["name"] == SHOPIFY_GROUP
        assert sum(group["weight"] for group in research["segments"]) == 100
        assert not any(
            "Company or population analysis unavailable" in gap for gap in research["gaps"]
        )
        assert "No complete audience proposal. Define groups manually." not in research["gaps"]
        offer = response.json()["facts"]["offer"]["value"]
        assert offer == discovery.clip_offer(SHOPIFY_WIKI)
        assert "Shell" not in offer
        dumped = json.dumps(research["industry"])
        assert "Merchants compare" not in dumped
        assert "migration cost" not in dumped


def test_company_news_drops_passing_mentions_and_entertainment_headlines():
    assert discovery.company_news("Spotify", "Spotify Adds User Notes to Playlist Tracks")
    assert discovery.company_news(
        "Spotify", "Can Higher ARPU Keep Spotify's Premium Revenue Growing?"
    )
    assert discovery.company_news(
        "Spotify", "Spotify's 9.3% ARPU Rise Signals Stronger Premium Monetization"
    )
    assert not discovery.company_news(
        "Spotify", "BTS' Jimin earns 1.5 bil. Spotify streams with solo track"
    )
    assert not discovery.company_news(
        "Spotify", "How Long-Term Care Costs Drain the Middle Class"
    )
    assert not discovery.company_news(
        "Spotify", "Spotify’s secret to winning the hiring war? Keep your talent moving"
    )
    assert not discovery.company_news(
        "Spotify",
        "Barcelona projecting annual revenue of €360 million from the Spotify Camp Nou",
    )
    assert not discovery.company_news(
        "Spotify", "Exclusive: See Spotify's Most Streamed Holiday Songs of 2026"
    )
