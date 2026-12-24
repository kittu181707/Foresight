"""Annual issuer-level figures from SEC XBRL. Never infer product costs from them."""

import json
import math
import re
from datetime import UTC, date, datetime
from http.client import HTTPException

from . import signals

CONCEPTS = {
    "us-gaap": {
        "RevenueFromContractWithCustomerExcludingAssessedTax": "revenue",
        "Revenues": "revenue",
        "SalesRevenueNet": "revenue",
        "GrossProfit": "gross profit",
        "OperatingIncomeLoss": "operating income",
        "NetIncomeLoss": "net income",
    },
    "ifrs-full": {
        "Revenue": "revenue",
        "GrossProfit": "gross profit",
        "ProfitLossFromOperatingActivities": "operating income",
        "ProfitLoss": "net income",
    },
}
ERRORS = (ValueError, KeyError, TypeError, OSError, HTTPException, AttributeError)


def annual(rows):
    # Use the last filing of each fiscal period, including amended and restated figures.
    years = {}
    for row in rows:
        try:
            if row["form"] not in ("10-K", "10-K/A", "20-F", "20-F/A", "40-F", "40-F/A"):
                continue
            end = date.fromisoformat(row["end"])
            start = date.fromisoformat(row["start"])
            filed = date.fromisoformat(row["filed"])
            if (
                row.get("fp") != "FY"
                or not 350 <= (end - start).days <= 380
                or not end <= filed <= datetime.now(UTC).date()
                or not math.isfinite(row["val"])
                or not row.get("accn")
            ):
                continue
            if end not in years or row["filed"] > years[end]["filed"]:
                years[end] = row
        except ERRORS:
            continue
    if not years:
        return []
    end = max(years)
    prior = [d for d in years if 350 <= (end - d).days <= 380]
    return [years[end]] + ([years[max(prior)]] if prior else [])


def statements(company, cik, headers):
    """One bulk read normally replaces numerous per-concept requests."""
    root = "https://data.sec.gov/api/xbrl"
    try:
        payload = json.loads(signals.fetch(f"{root}/companyfacts/CIK{cik}.json", headers))
        if int(payload["cik"]) != int(cik):
            return []
        facts = payload["facts"]
    except ValueError:
        # Large issuers may exceed the bulk reader's size bound.
        facts = None
    candidates = {}
    for taxonomy, names in CONCEPTS.items():
        for concept, measure in names.items():
            url = f"{root}/companyconcept/CIK{cik}/{taxonomy}/{concept}.json"
            try:
                raw = (
                    facts[taxonomy][concept]
                    if facts is not None
                    else json.loads(signals.fetch(url, headers))
                )
                for currency, entries in raw["units"].items():
                    if not re.fullmatch("[A-Z]{3}", currency):
                        continue
                    rows = annual(entries)
                    if not rows:
                        continue
                    bucket = candidates.setdefault((taxonomy, currency), {})
                    # A company can retire a revenue tag. Never splice two tags to calculate growth.
                    rank = (rows[0]["end"], len(rows), rows[0]["filed"])
                    if measure not in bucket or bucket[measure][0] < rank:
                        bucket[measure] = (rank, concept, rows, url)
            except ERRORS:
                continue
        if facts is None and candidates:
            break
    if not candidates:
        return []

    def coverage(key):
        metrics = candidates[key]
        latest = max(item[0][0] for item in metrics.values())
        return (
            latest,
            "revenue" in metrics and metrics["revenue"][0][0] == latest,
            sum(item[0][0] == latest for item in metrics.values()),
        )

    taxonomy, currency = max(candidates, key=coverage)
    results = []
    for measure, (_, concept, rows, url) in candidates[taxonomy, currency].items():
        for row in rows:
            issuer, ticker = company["title"], company["ticker"]
            text = (
                f"{issuer} ({ticker}) \u00b7 {concept} \u00b7 {currency} {row['val']:,} \u00b7 "
                f"{row['start']} to {row['end']} \u00b7 {row['form']} {row['accn']}"
            )
            results.append(
                {
                    "kind": "SEC annual filing",
                    "measure": measure,
                    "amount": row["val"],
                    "unit": currency,
                    "issuer": issuer,
                    "ticker": ticker,
                    "period": row["end"],
                    "start": row["start"],
                    "url": url,
                    "excerpt": text,
                    "published": row["filed"],
                    "captured": datetime.now(UTC).isoformat(),
                    "prices": [],
                    "accession": row["accn"],
                    "form": row["form"],
                    "concept": concept,
                }
            )
    return results
