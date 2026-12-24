"""Recover a dated customer mix from a single cited source without inferring missing shares."""

import re
from datetime import UTC, datetime
from decimal import Decimal

from .cohorts import Evidence

PERCENT = re.compile(r"(?<![\d.])(\d{1,3}(?:\.\d{1,2})?)\s*%")
AGE = re.compile(
    r"(?<!\d)(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})(?![\d%])|(?<!\d)(\d{1,2})\s*\+", re.IGNORECASE
)
AUDIENCE = re.compile(
    r"\b(?:customers|subscribers|members|buyers|users|clients|shoppers)\b", re.IGNORECASE
)
EXCLUDE = re.compile(
    r"\b(?:forecast|projected|expected|visitors|website traffic|employees|prospects|followers|respondents|potential customers)\b",
    re.IGNORECASE,
)
YEAR = re.compile(r"\b(?:19|20)\d{2}\b")
# Keep units explicit. A bare dollar sign cannot establish a currency.
MONEY = r"\s*[:=]?\s*([A-Z]{3})\s*([\d,]+(?:\.\d+)?)\b(?!\s*(?:million|billion|thousand|%))"


def monetary(row, label):
    match = re.search(f"(?i:{label})" + MONEY, row)
    if not match:
        return None, None
    unit, number = match.groups()
    if not re.fullmatch(r"(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?", number):
        return None, None
    value = float(number.replace(",", ""))
    return (unit, value) if value <= 1e15 else (None, None)


def distribution(source, passage, places):
    # Reject fragments spanning unrelated source excerpts, periods or metrics.
    years = set(YEAR.findall(passage))
    if len(years) != 1 or int(next(iter(years))) > datetime.now(UTC).year:
        return None
    entries = []
    currency = set()
    ages = []
    locations = set()
    for row in re.split(r";|,(?!\d)|\s+and\s+|(?<=[.!?])\s+", passage):
        shares = PERCENT.findall(row)
        if not shares:
            continue
        if len(shares) != 1 or len(entries) >= 20 or not 0 < Decimal(shares[0]) < 100:
            return None
        brackets = list(AGE.finditer(row))
        # Geographic labels must occur literally on the same row as the share.
        matches = [p for p in places if re.search(r"(?<!\w)" + re.escape(p) + r"(?!\w)", row)]
        if len(brackets) > 1 or len(matches) > 1 or not (brackets or matches):
            return None
        if brackets:
            if not re.search(r"\b(?:ages?|aged|years? old|year-olds?)\b", passage, re.IGNORECASE):
                return None
            first, last, plus = brackets[0].groups()
            lo, hi = int(first or plus), int(last or 120)
            if lo > hi or any(lo <= b and hi >= a for a, b in ages):
                return None
            ages.append((lo, hi))
        elif matches[0].casefold() in locations:
            return None
        if matches:
            locations.add(matches[0].casefold())
        unit, income = monetary(row, r"(?:median |mean |average )?annual (?:household )?income")
        revenue_unit, revenue = monetary(row, r"ARPU|average revenue per (?:user|customer)")
        currency.update(c for c in (unit, revenue_unit) if c)
        entries.append(
            {
                "group": None,
                "count": int(Decimal(shares[0]) * 100),
                "age_band": brackets[0].group() if brackets else "",
                "location": matches[0] if matches else None,
                "income": income,
                "revenue": revenue,
            }
        )
    if not entries or sum(b["count"] for b in entries) != 10000 or len(currency) > 1:
        return None
    if ages and len(ages) != len(entries):
        return None
    return Evidence(
        source=f"Research source [{source['id']}] · customer share in basis points",
        period=next(iter(years)),
        currency=next(iter(currency), None),
        bands=entries,
    ).model_dump()


def extract(company, country, items, places):
    if not company:
        return None
    country_names = [x["excerpt"].split(" · ")[0] for x in items if x["kind"] == "World Bank"]
    places = {
        p.strip() for p in places if 2 <= len(p.strip()) <= 60 and re.fullmatch(r"[^\d%|;:]+", p)
    }
    records = []
    for item in items:
        if item["kind"] not in {
            "Public page",
            "Web citation",
            "Web search excerpt",
            "News headline",
        }:
            continue
        for passage in item["excerpt"].split(" | "):
            if not re.search(r"(?<!\w)" + re.escape(company) + r"(?!\w)", passage, re.IGNORECASE):
                continue
            if not AUDIENCE.search(passage) or EXCLUDE.search(passage):
                continue
            if country and not any(
                re.search(r"\b" + re.escape(scope) + r"\b", passage)
                for scope in [country, *country_names]
            ):
                continue
            if len(PERCENT.findall(passage)) < 2:
                continue
            data = distribution(item, passage, places)
            if data and country and not data["bands"][0]["age_band"]:
                # A mention of one selected country in a global country breakdown
                # cannot establish the population within that country.
                continue
            if data:
                records.append({"evidence": data, "quote": passage, "source": item["id"]})
    if not records:
        return None
    latest = max(r["evidence"]["period"] for r in records)
    candidates = [r for r in records if r["evidence"]["period"] == latest]
    # Conflicting distributions need human review, even for the same year.
    if any(r["evidence"]["bands"] != candidates[0]["evidence"]["bands"] for r in candidates):
        return None
    return candidates[0]
