"""Freeze dated, explicitly attributed survey and behavior measurements."""

from datetime import UTC, datetime
import re
from urllib.parse import urlsplit

# Require score syntax rather than treating arbitrary numbers near NPS as scores.
_SCORE = re.compile(
    r"\b(?:net promoter score(?:\s*\(NPS\))?|NPS(?: score)?)(?!\w)"
    r"\s*(?:for\s+|in\s+)?(?:(?:FY\s*)?(?:19|20)\d{2}\s*)?"
    r"(?:is|was|of|stood at|stands at|reached|equals)?\s*[:=]?\s*"
    r"(?P<value>[+−-]?\d{1,3}(?:\.\d+)?)"
    r"(?![\w]|[.,]\d|\s*(?:%|percent|points?\b|/|[-–—]|to\s+[+−-]?\d))",
    re.I,
)
_UNCERTAIN = re.compile(
    r"\b(?:estimate\w*|projected|target\w*|would|could|may|might|will|if|hypothetical|predict\w*|"
    r"forecast\w*|simulat\w*|expect\w*|goal|employee|industry average|benchmark|sample|"
    r"example|not|increase\w*|declin\w*|change\w*|drop\w*|improv\w*|fell|rose)\b",
    re.I,
)


_BEHAVIOR = re.compile(
    r"\b(?P<metric>churn|retention|acquisition|conversion|renewal)\s+rate"
    r"(?:\s+(?:in|for)\s+(?:FY\s*)?(?:19|20)\d{2})?"
    r"\s*(?:is|was|of|stood at|stands at|reached|equals)?\s*[:=]?\s*"
    r"(?P<value>\d{1,3}(?:\.\d+)?)\s*(?:%|percent\b)"
    r"(?!\s*(?:[-–—]|to\b|increase|decrease|improvement|lower|higher|of\b))",
    re.I,
)


def _match(text, company, pattern=_SCORE):
    subject = re.compile(
        r"(?<!\w)"
        + re.escape(company)
        + r"(?!\w)(?:\s+(?:Inc\.?|Corp\.?|Ltd\.?|plc))?(?:['’]s)?\s*"
        r"(?:(?:reported|reports|has|had|recorded|achieved|earned|posted)\s+)?"
        r"(?:an?\s+|the\s+|its\s+)?(?:(?:FY\s*)?(?:19|20)\d{2}\s+)?"
        r"(?:(?:customer|subscriber|annual|yearly|monthly|quarterly|average|paid)\s+){0,3}$",
        re.I,
    )
    for raw in re.split(r"[\r\n|]+|(?<=[.!?;])\s+", text):
        line = " ".join(raw.split())
        if not line or len(line) > 480 or _UNCERTAIN.search(line):
            continue
        hits = list(pattern.finditer(line))
        if len(hits) != 1 or not subject.search(line[: hits[0].start()]):
            continue
        nps = float(hits[0]["value"].replace("−", "-"))
        years = set(re.findall(r"\b(?:FY\s*)?((?:19|20)\d{2})\b", line, re.I))
        if abs(nps) > 100 or len(years) > 1:
            continue
        period = next(iter(years), None)
        if period and int(period) > datetime.now(UTC).year:
            continue
        if pattern is _BEHAVIOR:
            if period:
                yield hits[0]["metric"].lower(), nps, line, period
        else:
            yield nps, line, period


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
            if len(result["behavior"]) < 30:
                for metric, value, line, period in _match(text, company, _BEHAVIOR):
                    identity = (url or label, line)
                    if identity in behavioral_seen:
                        continue
                    behavioral_seen.add(identity)
                    result["behavior"].append(
                        dict(
                            metric=metric,
                            value=value,
                            period=period,
                            quote=line,
                            source=label,
                            url=url,
                        )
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
                    dict(nps=nps, quote=line, source=label, url=url, period=period)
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
        "note": "This run did not freeze company NPS evidence. Create a new study with dated sources.",
    }
