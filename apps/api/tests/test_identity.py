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
