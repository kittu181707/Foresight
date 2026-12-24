"""Freeze dated, explicitly attributed survey and behavior measurements."""

import re
from datetime import UTC, datetime
from urllib.parse import urlsplit

# Require score syntax rather than treating arbitrary numbers near NPS as scores.
_SCORE = re.compile(
    r"\b(?:net promoter score(?:\s*\(NPS\))?|NPS(?: score)?)(?!\w)"
    r"\s*(?:for\s+|in\s+)?(?:(?:FY\s*)?(?:19|20)\d{2}\s*)?"
    r"(?:is|was|of|stood at|stands at|reached|equals)?\s*[:=]?\s*"
    r"(?P<value>[+−-]?\d{1,3}(?:\.\d+)?)"
    r"(?![\w]|[.,]\d|\s*(?:%|percent|points?\b|/|[-–—]|to\s+[+−-]?\d))",
    re.IGNORECASE,
)
_UNCERTAIN = re.compile(
    r"\b(?:estimate\w*|projected|target\w*|would|could|may|might|will|if|hypothetical|predict\w*|"
    r"forecast\w*|simulat\w*|expect\w*|goal|employee|industry average|benchmark|sample|"
    r"example|not|increase\w*|declin\w*|change\w*|drop\w*|improv\w*|fell|rose)\b",
    re.IGNORECASE,
)


_BEHAVIOR = re.compile(
    r"\b(?P<metric>churn|retention|acquisition|conversion|renewal)\s+rate"
    r"(?:\s+(?:in|for)\s+(?:FY\s*)?(?:19|20)\d{2})?"
    r"\s*(?:is|was|of|stood at|stands at|reached|equals)?\s*[:=]?\s*"
    r"(?P<value>\d{1,3}(?:\.\d+)?)\s*(?:%|percent\b)"
    r"(?!\s*(?:[-–—]|to\b|increase|decrease|improvement|lower|higher|of\b))",
    re.IGNORECASE,
)


_MONETARY = re.compile(
    r"\b(?P<metric>ARPU|average revenue per (?:customer|user|subscriber)|"
    r"customer acquisition cost|cost per unit|unit cost|customer lifetime value|"
    r"annual revenue|gross profit|operating income|net income|revenue)"
    r"(?:\s+\((?:ARPU|CAC|CLV)\))?"
    r"(?:\s+(?:in|for)\s+(?:FY\s*)?(?:19|20)\d{2})?"
    r"\s*(?:is|was|of|stood at|stands at|reached|equals)?\s*[:=]?\s*"
    r"(?P<currency>USD|US\$|EUR|€|GBP|£|CAD|C\$|AUD|A\$|INR|₹|JPY|CNY|BRL|CHF|NZD|SGD|HKD|KRW|MXN)"
    r"\s*(?P<value>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)"
    r"(?:\s*(?P<scale>thousand|million|billion|trillion|bn|[kmb]))?"
    r"(?![\w]|[.,]\d|\s*(?:%|percent|/|[-–—]|to\b|increase|decrease|higher|lower))",
    re.IGNORECASE,
)
_CURRENCY = {"US$": "USD", "€": "EUR", "£": "GBP", "C$": "CAD", "A$": "AUD", "₹": "INR"}
_SCALE = {
    "k": 1e3,
    "thousand": 1e3,
    "m": 1e6,
    "million": 1e6,
    "b": 1e9,
    "bn": 1e9,
    "billion": 1e9,
    "trillion": 1e12,
}


def _match(text, company, pattern=_SCORE):
    subject = re.compile(
        r"(?<!\w)"
        + re.escape(company)
        + r"(?!\w)(?:\s+(?:Inc\.?|Corp\.?|Ltd\.?|plc))?(?:['’]s)?\s*"
        r"(?:(?:reported|reports|has|had|recorded|achieved|earned|posted)\s+)?"
        r"(?:an?\s+|the\s+|its\s+)?(?:(?:FY\s*)?(?:19|20)\d{2}\s+)?"
        r"(?:(?:customer|subscriber|annual|yearly|monthly|quarterly|average|paid)\s+){0,3}$",
        re.IGNORECASE,
    )
    for raw in re.split(r"[\r\n|]+|(?<=[.!?;])\s+", text):
        line = " ".join(raw.split())
        if not line or len(line) > 480 or _UNCERTAIN.search(line):
            continue
        hits = list(pattern.finditer(line))
        if len(hits) != 1 or not subject.search(line[: hits[0].start()]):
            continue
        value = float(hits[0]["value"].replace("−", "-").replace(",", ""))
        before, after = hits[0].span("value")
        years = set(
            re.findall(
                r"\b(?:FY\s*)?((?:19|20)\d{2})\b", line[:before] + " " + line[after:], re.IGNORECASE
            )
        )
        if (pattern is not _MONETARY and abs(value) > 100) or len(years) > 1:
            continue
        period = next(iter(years), None)
        if period and int(period) > datetime.now(UTC).year:
            continue
        if pattern is _MONETARY:
            if not period:
                continue
            hit = hits[0]
            scale = (hit["scale"] or "").lower()
            if not scale and re.match(
                r"\s*(?:thousand|million|billion|trillion|lakh|crore|bn)\b",
                line[hit.end() :],
                re.IGNORECASE,
            ):
                continue
            amount = value * _SCALE.get(scale, 1)
            if not 0 <= amount <= 1e16:
                continue
            symbol = hit["currency"].upper()
            cadence = re.search(
                r"\b(monthly|quarterly|annual|yearly)\b", line[: hit.end()], re.IGNORECASE
            )
            yield {
                "metric": hit["metric"],
                "value": amount,
                "currency": _CURRENCY.get(symbol, symbol),
                "period": period,
                "cadence": cadence[0].lower() if cadence else None,
                "quote": line,
            }
        elif pattern is _BEHAVIOR:
            if period:
                yield hits[0]["metric"].lower(), value, line, period
        else:
            yield value, line, period


def extract(doc):
    """Freeze cited observations and withhold an aggregate when attribution is ambiguous."""
    sources = doc.get("sources", [])
    companies = {
        s["name"].strip().casefold(): s["name"].strip()
        for s in sources
        if (s.get("research") or {}).get("company") and s["name"].strip()
    }
    result = {
        "nps": None,
        "candidates": [],
        "behavior": [],
        "economics": [],
        "note": "Research a single named company to attribute its reported NPS.",
    }
    if len(companies) != 1:
        return result
    company = next(iter(companies.values()))
    seen = set()
    behavioral_seen = set()
    for s in sources:
        if s.get("research"):
            snippets = (
                (item["excerpt"], item.get("url"), s["name"] + " · " + item.get("kind", "Research"))
                for item in s["research"]["items"]
            )
        else:
            snippets = (
                (
                    part["text"],
                    s["name"] if s.get("kind") == "url" else None,
                    s["name"] + " · " + part["location"],
                )
                for part in s.get("parts", [])
            )
        for text, url, label in snippets:
            try:
                if url and (
                    urlsplit(url).scheme not in ("https", "http") or not urlsplit(url).hostname
                ):
                    url = None
            except ValueError:
                url = None
            if len(result["economics"]) < 30:
                for observation in _match(text, company, _MONETARY):
                    record = dict(observation, source=label, url=url)
                    if record not in result["economics"]:
                        result["economics"].append(record)
                    if len(result["economics"]) >= 30:
                        break
            if len(result["behavior"]) < 30:
                for metric, value, line, period in _match(text, company, _BEHAVIOR):
                    identity = (url or label, line)
                    if identity in behavioral_seen:
                        continue
                    behavioral_seen.add(identity)
                    result["behavior"].append(
                        {
                            "metric": metric,
                            "value": value,
                            "period": period,
                            "quote": line,
                            "source": label,
                            "url": url,
                        }
                    )
                    if len(result["behavior"]) >= 30:
                        break
            for nps, line, period in _match(text, company):
                identity = (url or label, line)
                if identity in seen:
                    continue
                seen.add(identity)
                if len(result["candidates"]) >= 30:
                    result["note"] = (
                        "Too many possible NPS observations. Narrow the source set before comparing."
                    )
                    return result
                result["candidates"].append(
                    {"nps": nps, "quote": line, "source": label, "url": url, "period": period}
                )
    candidates = result["candidates"]
    if not candidates:
        result["note"] = (
            "No explicit company NPS found. Include a dated source naming the company and its reported Net Promoter Score."
        )
    elif any(not x["period"] for x in candidates):
        result["note"] = "Undated NPS evidence. Verify the survey period before comparing."
    else:
        period = max(x["period"] for x in candidates)
        values = {x["nps"] for x in candidates if x["period"] == period}
        if len(values) == 1:
            result["nps"] = next(iter(values))
            result["note"] = (
                f"Reported {period} NPS for {company}. Check the source, respondent mix and survey method. Differences from simulated ratings are descriptive only."
            )
        else:
            result["note"] = (
                f"Conflicting {period} scores. Verify the source and audience before comparing."
            )
    return result


def report(run):
    if "baseline" in run:
        return run["baseline"]
    # Legacy snapshots lack company attribution and should not use new project sources.
    return {
        "nps": None,
        "candidates": [],
        "behavior": [],
        "economics": [],
        "note": "This run did not freeze company NPS evidence. Create a new study with dated sources.",
    }
