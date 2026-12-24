import json

from foresight import discovery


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
