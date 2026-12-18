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


def test_video_frames_have_timecodes(tmp_path):
    import cv2
    import numpy as np

    image = np.full((300, 600, 3), 255, np.uint8)
    cv2.putText(image, "Price: $65", (30, 165), cv2.FONT_HERSHEY_SIMPLEX, 2, (0, 0, 0), 3)
    path = tmp_path / "input.mp4"
    output = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 4, (600, 300))
    try:
        for _ in range(3):
            output.write(image)
    finally:
        output.release()
    frames = read_file("input.mp4", path.read_bytes())
    assert frames[0][0] == "Frame at 0.00s"
    assert "65" in frames[0][1]
