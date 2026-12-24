"""Bounded source imports. Never retain raw media or forward user credentials."""

import gzip
import io
import ipaddress
import re
import socket
import time
import zlib
from functools import lru_cache
from pathlib import Path
from threading import Lock
from urllib.parse import urljoin, urlsplit, urlunsplit

import certifi
import urllib3
from bs4 import BeautifulSoup

MAX_FILE = 16 * 1024 * 1024
MAX_PAGE = 5 * 1024 * 1024
MAX_TEXT = 40000
MEDIA_LOCK = Lock()


def public_address(host):
    addresses = {
        ipaddress.ip_address(r[4][0])
        for r in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    }
    if not addresses or any(
        not a.is_global
        or a.is_multicast
        or a.is_reserved
        or (
            a.version == 6
            and (
                a.ipv4_mapped
                or a.sixtofour
                or a.teredo
                or a in ipaddress.ip_network("64:ff9b::/96")
            )
        )
        for a in addresses
    ):
        raise ValueError("Use a publicly accessible website.")
    return str(min(addresses, key=lambda a: a.version))


def fetch(url):
    """Resolve and check every redirect. Connect to the checked IP, preserving TLS identity."""
    deadline = time.monotonic() + 18
    for _ in range(5):
        u = urlsplit(url)
        if (
            u.scheme not in ("http", "https")
            or not u.hostname
            or u.username is not None
            or u.port not in (None, 443 if u.scheme == "https" else 80)
            or "\\" in u.netloc
            or any(ord(c) < 32 for c in url)
        ):
            raise ValueError(
                "Enter a public http or https address without credentials or a custom port."
            )
        host = u.hostname.encode("idna").decode()
        ip = public_address(host)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ValueError("Page timed out. Paste the relevant text instead.")
        if u.scheme == "https":
            pool = urllib3.HTTPSConnectionPool(
                ip,
                443,
                server_hostname=host,
                assert_hostname=host,
                ca_certs=certifi.where(),
                cert_reqs="CERT_REQUIRED",
            )
        else:
            pool = urllib3.HTTPConnectionPool(ip, 80)
        with pool:
            response = pool.urlopen(
                "GET",
                urlunsplit(("", "", u.path or "/", u.query, "")),
                headers={
                    "Host": f"[{host}]" if ":" in host else host,
                    "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
                    "Accept-Encoding": "gzip, deflate, identity",
                    "Accept-Language": "en-US,en;q=0.8",
                    "User-Agent": "Foresight/1.0 (public evidence reader)",
                },
                timeout=urllib3.Timeout(total=min(remaining, 10), connect=5),
                redirect=False,
                retries=False,
                preload_content=False,
                decode_content=False,
            )
            try:
                if response.status in (301, 302, 303, 307, 308) and response.headers.get(
                    "location"
                ):
                    url = urljoin(url, response.headers["location"])
                    continue
                if response.status != 200:
                    raise ValueError(
                        f"Page returned HTTP {response.status}. Paste the text instead."
                    )
                mime = response.headers.get("content-type", "").split(";")[0].lower()
                if mime not in ("text/html", "text/plain", "application/xhtml+xml"):
                    raise ValueError("Use a public text or HTML page. Upload documents directly.")
                encoding = response.headers.get("content-encoding", "identity").lower()
                raw = response.read(MAX_PAGE + 1)
                data = decode_page(raw, encoding)
                if len(data) > MAX_PAGE:
                    data = data[:MAX_PAGE]
                return url, data, mime
            finally:
                response.close()
    raise ValueError("Too many redirects. Paste the page text instead.")


def decode_page(raw, encoding):
    encoding = (encoding or "identity").lower()
    if encoding in ("", "identity"):
        data = raw
    elif encoding in ("gzip", "x-gzip"):
        data = gzip.decompress(raw)
    elif encoding == "deflate":
        try:
            data = zlib.decompress(raw)
        except zlib.error:
            data = zlib.decompress(raw, -zlib.MAX_WBITS)
    else:
        raise ValueError("Compressed page unavailable. Paste the text instead.")
    if len(data) > MAX_PAGE:
        return data[:MAX_PAGE]
    return data


def meta_copy(soup):
    texts = []
    for attrs in (
        {"name": "description"},
        {"property": "og:description"},
        {"name": "twitter:description"},
        {"property": "og:title"},
    ):
        tag = soup.find("meta", attrs=attrs)
        content = " ".join(str((tag or {}).get("content") or "").split())
        if content and content not in texts:
            texts.append(content)
    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = script.string or script.get_text() or ""
        for match in re.finditer(r'"description"\s*:\s*"((?:\\.|[^"\\]){12,400})"', raw):
            content = " ".join(match.group(1).replace(r"\"", '"').replace(r"\\", "\\").split())
            if content and content not in texts:
                texts.append(content)
    return texts


def webpage(url):
    try:
        final, data, mime = fetch(url)
    except (urllib3.exceptions.HTTPError, OSError, UnicodeError) as e:
        raise ValueError("Cannot reach that page. Check the address or paste the text.") from e
    if mime == "text/plain":
        return final, [("Page", data.decode("utf-8-sig"))]
    soup = BeautifulSoup(data, "html.parser")
    summary = meta_copy(soup)
    for tag in soup(["script", "style", "template", "noscript", "svg", "nav", "footer"]):
        tag.decompose()
    title = soup.title.get_text(" ", strip=True) if soup.title else ""
    body = soup.find("main") or soup.body or soup
    page = body.get_text("\n", strip=True)
    parts = [("Page title", title)]
    if summary:
        parts.append(("Page summary", "\n".join(summary)))
    parts.append(("Page", page))
    return final, parts


@lru_cache(maxsize=1)
def reader():
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1, print_verbose=False)


def ocr(frame):
    import cv2

    scale = min(1, 1500 / max(frame.shape[:2]))
    if scale < 1:
        frame = cv2.resize(frame, None, fx=scale, fy=scale)
    words, _ = reader()(frame, use_cls=False)
    return "\n".join(row[1] for row in (words or []))


def read_file(name, data):
    ext = Path(name).suffix.lower()
    if not data or len(data) > MAX_FILE:
        raise ValueError("Choose a nonempty file up to 16 MiB.")
    if ext in (".txt", ".md", ".csv"):
        try:
            return [("Text", data.decode("utf-8-sig"))]
        except UnicodeError as e:
            raise ValueError("Save text as UTF-8 and retry.") from e
    if ext == ".pdf":
        from pypdf import PdfReader

        pdf = PdfReader(io.BytesIO(data))
        if pdf.is_encrypted or len(pdf.pages) > 25:
            raise ValueError("Choose an unlocked text PDF with up to 25 pages.")
        return [(f"Page {i + 1}", p.extract_text() or "") for i, p in enumerate(pdf.pages)]
    with MEDIA_LOCK:
        if ext in (".jpg", ".jpeg", ".png", ".webp"):
            import numpy as np
            from PIL import Image, ImageOps

            with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as im:
                if im.width * im.height > 20000000:
                    raise ValueError("Use an image under 20 megapixels.")
                image = ImageOps.exif_transpose(im).convert("RGB")
                return [("Image · OCR", ocr(np.asarray(image)[:, :, ::-1].copy()))]
    raise ValueError("Use PDF, TXT, MD, CSV, JPG, PNG or WebP.")


def normalize(parts):
    output = []
    for location, text in parts:
        lines = [" ".join(line.split()) for line in text.replace("\0", "").splitlines()]
        clean = "\n".join(line for line in lines if line)
        if clean:
            output.append({"location": location, "text": clean})
    if not output:
        raise ValueError("No readable text found. Paste a transcript or a text excerpt.")
    if sum(len(p["text"]) for p in output) > MAX_TEXT:
        raise ValueError("Source exceeds 40,000 characters. Import a smaller excerpt.")
    return output


LABELS = {
    "offer": r"offer|product(?: name)?|service|includes?|offering",
    "audience": r"audience|target(?: audience| market)?|customers?|designed for|intended for",
    "alternatives": r"alternatives?|competitors?|competes with",
    "eligibility": r"eligibility|requirements?|restrictions?|eligible",
    "price": r"(?:ticket |unit |base |sale )?price|fee|tuition",
    "currency": r"currency",
    "cost": r"(?:variable |unit )?cost(?: per (?:seat|unit|ticket|person|attendee))?",
    "capacity": r"capacity|seats?|limit|stock|inventory|availability",
}
LABEL = re.compile(
    r"(?<!\w)(" + "|".join(f"(?P<{k}>{v})" for k, v in LABELS.items()) + r")\s*(?::|=|\bis\b)\s*",
    re.IGNORECASE,
)
MONEY = re.compile(
    r"(?:[$€₹£¥]|[A-Z]{3}\b)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*/\s*\w+)?|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:[$€₹£¥]|[A-Z]{3}\b)"
)
SEATS = re.compile(r"\b\d[\d,]*\s+(?:seats|spaces|spots|tickets|places)\b", re.IGNORECASE)


def candidates(parts):
    """Only return literal, locatable excerpts. Never infer a currency from an ambiguous symbol."""
    found = []
    seen = set()

    def add(field, quote, n):
        quote = quote.strip(" \t.,;")
        key = (field, quote.casefold())
        if not quote or key in seen or len(quote) > 400:
            return
        if sum(x["field"] == field for x in found) >= 8:
            return
        seen.add(key)
        found.append({"field": field, "value": quote, "part": n})

    for n, p in enumerate(parts):
        if p["location"] == "Page title":
            add("offer", p["text"], n)
        for line in re.split(r"[\n;|]|(?<=[.!?])\s+", p["text"]):
            matches = list(LABEL.finditer(line))
            for i, m in enumerate(matches):
                end = matches[i + 1].start() if i + 1 < len(matches) else len(line)
                field = next(k for k in LABELS if m.group(k))
                add(field, line[m.end() : end], n)
            if not matches:
                if not re.search(
                    r"\b(cost|expense|saving|discount|off|save)\b", line, re.IGNORECASE
                ):
                    for token in MONEY.finditer(line):
                        add("price", token.group(), n)
                for token in SEATS.finditer(line):
                    add("capacity", token.group(), n)
    return found
