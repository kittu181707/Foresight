import io
import os
import secrets
import socket

import pytest
from fastapi.testclient import TestClient

from foresight.imports import candidates, normalize, public_address, read_file, webpage
from foresight.main import create_app

headers = {"X-Foresight": "workspace"}
brief = {"question": "Should we offer a studio pass?", "objective": "Fill all the places"}


@pytest.fixture
def client(tmp_path):
    url = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'case.db'}"
    with TestClient(create_app(url), headers=headers) as c:
        yield c


def new(c):
    r = c.post("/api/projects", json=brief)
    assert r.status_code == 201, r.text
    return "/api/projects/" + r.json()["id"]


def test_import_confirm_reload_and_delete(client):
    path = new(client)
    token = secrets.token_hex(10)
    r = client.post(
        path + "/sources",
        data={"text": f"Product: {token}\nPrice: EUR 75\nCapacity: 17 seats", "revision": 1},
    )
    assert r.status_code == 200, r.text
    source = r.json()["sources"][0]
    assert [s["field"] for s in source["suggestions"]] == ["offer", "price", "capacity"]
    assert r.json()["facts"] == {}
    evidence = {"value": token, "source": source["id"], "part": 0}
    body = dict(
        **brief, revision=2, confirm=True, facts={"offer": evidence, "cost": {"value": "EUR 30"}}
    )
    confirmed = client.put(path, json=body)
    assert confirmed.status_code == 200 and confirmed.json()["confirmed"]
    assert client.get(path).json()["facts"] == body["facts"]
    assert client.get("/api/projects").json()[0]["confirmed"]
    assert client.put(path, json=body).status_code == 409
    cleared = client.delete(path + "/sources/" + source["id"], params={"revision": 3}).json()
    assert cleared["facts"] == {"cost": {"value": "EUR 30"}} and not cleared["confirmed"]
    assert client.delete(path, params={"revision": 4}).status_code == 200
    assert client.get(path).status_code == 404


def test_cookie_isolation(client):
    path = new(client)
    client.cookies.clear()
    assert client.get("/api/projects").json() == []
    assert client.get(path).status_code == 404
    assert client.delete(path, params={"revision": 1}).status_code == 404


def test_invalid_review(client):
    path = new(client)
    for facts in (
        {},
        {"offer": {"value": "test", "source": "unknown", "part": 0}},
        {"offer": {"value": "test"}, "arbitrary": {"value": "bad"}},
    ):
        assert (
            client.put(path, json=dict(**brief, revision=1, confirm=True, facts=facts)).status_code
            == 422
        )
    assert client.get(path).json()["revision"] == 1


def test_conflicting_source_values(client):
    path = new(client)
    text = b"Price: $9\nPrice: $19"
    res = client.post(path + "/sources", data={"revision": 1}, files={"file": ("price.txt", text)})
    source = res.json()["sources"][0]
    assert [s["value"] for s in source["suggestions"]] == ["$9", "$19"]
    assert not res.json()["facts"]
    fake = {"value": "$25", "source": source["id"], "part": 0}
    assert (
        client.put(path, json=dict(**brief, revision=2, facts={"price": fake})).status_code == 422
    )


@pytest.mark.parametrize(
    "ip", ["127.0.0.1", "::1", "192.168.5.25", "169.254.169.254", "::ffff:127.0.0.1"]
)
def test_non_public_url_denied(monkeypatch, ip):
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **kw: [(0, 0, 0, "", (ip, 443))])
    with pytest.raises(ValueError):
        public_address("unit.test")


def test_html(monkeypatch):
    from foresight import imports

    monkeypatch.setattr(
        imports,
        "fetch",
        lambda url: (
            url,
            b"<script>Price: EUR 72</script><main><h1>Launch</h1><p>Price: EUR 12</p></main>",
            "text/html",
        ),
    )
    _name, parts = webpage("https://unit.test")
    assert [x["value"] for x in candidates(normalize(parts))] == ["EUR 12"]


def test_homepage_keeps_readable_public_copy(monkeypatch):
    from foresight import imports

    html = b"""<!doctype html><html><head>
    <title>Netflix - Watch TV Shows Online, Watch Movies Online</title>
    <meta name="description" content="Unlimited movies, TV shows, and more. Starts at $8.99. Cancel anytime.">
    </head><body>
    <script>window.boot = true;</script>
    <main><h1>Unlimited movies, TV shows, and more</h1>
    <p>Watch Netflix on your smartphone, tablet, Smart TV, laptop, or streaming device.</p></main>
    </body></html>"""
    monkeypatch.setattr(imports, "fetch", lambda url: (url, html, "text/html"))
    _name, parts = webpage("https://www.netflix.com/")
    text = " ".join(part[1] for part in parts)
    assert "Unlimited movies, TV shows, and more" in text
    assert "Starts at $8.99" in text
    assert "window.boot" not in text


def test_gzip_pages_decode_to_html():
    from foresight.imports import decode_page

    html = b"<html><body><p>Unlimited movies, TV shows, and more</p></body></html>"
    assert b"Unlimited movies" in decode_page(__import__("gzip").compress(html), "gzip")


def test_bad_import(client):
    path = new(client)
    for file in [("blank.txt", b""), ("broken.pdf", b"error"), ("unknown.bin", b"123")]:
        assert (
            client.post(path + "/sources", data={"revision": 1}, files={"file": file}).status_code
            == 422
        )
    assert not client.get(path).json()["sources"]


def test_ocr():
    import cv2
    import numpy as np

    image = np.full((320, 650, 3), 255, np.uint8)
    cv2.putText(image, "Price: $47", (30, 165), cv2.FONT_HERSHEY_SIMPLEX, 2, (0, 0, 0), 3)
    data = cv2.imencode(".png", image)[1].tobytes()
    assert "47" in read_file("scan.png", data)[0][1]


def test_text_pdf():
    from pypdf import PdfWriter
    from pypdf.generic import DecodedStreamObject, NameObject

    writer = PdfWriter()
    page = writer.add_blank_page(600, 400)
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 80 90 Td (Hello) Tj ET")
    page[NameObject("/Contents")] = stream
    buf = io.BytesIO()
    writer.write(buf)
    assert read_file("test.pdf", buf.getvalue())[0][0] == "Page 1"


def comparison():
    return {
        "revision": 2,
        "currency": "INR",
        "units": 80,
        "baseline": {"price": "499", "cost": "199", "capacity": 100},
        "variants": [{"name": "Trial", "price": "399", "cost": "199", "capacity": 100}],
    }


def test_versions(client):
    path = new(client)
    body = comparison()
    assert client.post(path + "/compare", json=body).status_code == 409
    review = dict(**brief, revision=1, confirm=True, facts={"offer": {"value": "Course"}})
    assert client.put(path, json=review).is_success
    url = path + "/compare?save=true"
    original = client.post(url, json=body).json()["comparisons"][0]
    row = original["rows"][1]
    assert row["changes"] == ["price"]
    assert row["contribution"]["floor"] == "439.00"
    assert row["contribution"]["required"] == 120
    assert row["contribution"]["shortfall"] == "4000.00"
    assert row["revenue"]["required"] == 101
    assert client.post(url, json=body).status_code == 409
    body.update(revision=3, units=60)
    saved = client.post(url, json=body).json()["comparisons"]
    assert saved[1]["rows"][1]["contribution"]["required"] == 90
    assert saved[0] == original
    review.update(revision=4, objective="new objective")
    assert client.put(path, json=review).is_success
    assert client.get(path).json()["comparisons"] == saved
    client.cookies.clear()
    assert client.post(url, json=body).status_code == 404


def test_capacity_and_cost():
    from foresight.comparison import Comparison, calculate

    data = comparison()
    alternative = data["variants"][0]
    alternative.update(cost=None, capacity=None)
    row = calculate(Comparison(**data))[1]
    assert row["contribution"]["required"] is None
    assert row["revenue"]["status"] == "Capacity unknown"
    assert len(row["changes"]) == 3
    alternative.update(cost="399")
    assert calculate(Comparison(**data))[1]["contribution"]["status"] == "Nonpositive per unit"
    data["units"] = 101
    with pytest.raises(ValueError):
        calculate(Comparison(**data))


def test_round_up():
    from foresight.comparison import Comparison, calculate

    data = comparison()
    data.update(units=1, baseline={"price": "1.01", "cost": "0"})
    data["variants"][0].update(price="0.34", cost="0", capacity=3)
    row = calculate(Comparison(**data))[1]["contribution"]
    assert row["floor"] == "0.34" and row["required"] == 3
