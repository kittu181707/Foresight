"""Read only aggregate experiment outcomes. Never accept an endpoint or query from the UI."""

import json
import os
import re
from http.client import HTTPException as TransportError
from urllib.request import Request, build_opener

from fastapi import HTTPException

from .providers import FixedHost

EVENTS = {
    "purchases": "purchase",
    "signups": "sign_up",
    "adoption": "foresight_adoption",
    "retention": "foresight_retention",
    "referral": "foresight_referral",
    "reactivation": "foresight_reactivation",
}


def configuration():
    """Return only static environment variable names, never IDs or tokens."""
    missing = {"GA4": [], "PostHog": []}
    for service, fields in (
        ("GA4", ("GA4_PROPERTY", "GA4_TOKEN")),
        ("PostHog", ("POSTHOG_PROJECT", "POSTHOG_KEY")),
    ):
        for field in fields:
            try:
                setting(field, field.endswith(("_PROPERTY", "_PROJECT")))
            except HTTPException:
                missing[service].append("FORESIGHT_" + field)
    if region() not in ("us", "eu"):
        missing["PostHog"].append("FORESIGHT_POSTHOG_REGION")
    return missing


def region():
    return os.getenv("FORESIGHT_POSTHOG_REGION", "us").strip().lower()


def setting(name, numeric=False):
    value = os.getenv("FORESIGHT_" + name, "").strip()
    if (
        not value
        or not value.isascii()
        or not value.isprintable()
        or (numeric and not re.fullmatch("[1-9][0-9]*", value))
    ):
        raise HTTPException(503, "Configure FORESIGHT_" + name + " on the API server.")
    return value


def post(url, key, data):
    req = Request(url, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    req.add_unredirected_header("Authorization", "Bearer " + key)
    with build_opener(FixedHost).open(req, timeout=30) as response:
        return json.loads(response.read(500000))


def ga4(cid, window):
    prop = setting("GA4_PROPERTY", True)
    goal = EVENTS[window.outcome]
    custom = "customEvent:foresight_"
    data = post(
        f"https://analyticsdata.googleapis.com/v1beta/properties/{prop}:runReport",
        setting("GA4_TOKEN"),
        {
            "dateRanges": [
                {"startDate": window.start.isoformat(), "endDate": window.end.isoformat()}
            ],
            "metrics": [{"name": "totalUsers"}],
            "dimensions": [{"name": custom + "variant"}, {"name": "eventName"}],
            "dimensionFilter": {
                "andGroup": {
                    "expressions": [
                        {
                            "filter": {
                                "fieldName": custom + "check",
                                "stringFilter": {
                                    "matchType": "EXACT",
                                    "value": cid,
                                    "caseSensitive": True,
                                },
                            }
                        },
                        {
                            "filter": {
                                "fieldName": "eventName",
                                "inListFilter": {
                                    "values": ["foresight_exposure", goal],
                                    "caseSensitive": True,
                                },
                            }
                        },
                    ]
                }
            },
        },
    )
    meta = data.get("metadata", {})
    if (
        meta.get("subjectToThresholding")
        or meta.get("samplingMetadatas")
        or meta.get("dataLossFromOtherRow")
        or data.get("rowCount") != len(data["rows"])
    ):
        raise ValueError
    values = {}
    for row in data["rows"]:
        arm, event = [x["value"] for x in row["dimensionValues"]]
        if not arm.isdecimal() or event not in ("foresight_exposure", goal):
            raise ValueError
        events = values.setdefault(int(arm), {})
        if event in events:
            raise ValueError
        events[event] = int(row["metricValues"][0]["value"])
    return "GA4 property " + prop, [
        (k, v["foresight_exposure"], v.get(goal, 0)) for k, v in values.items()
    ]


def posthog(cid, window):
    project = setting("POSTHOG_PROJECT", True)
    host = region()
    if host not in ("eu", "us"):
        raise HTTPException(503, "Set FORESIGHT_POSTHOG_REGION to us or eu on the API server.")
    if not re.fullmatch("[0-9a-f]{32}", cid):
        raise ValueError
    goal = EVENTS[window.outcome]
    # Only the generated check ID, ISO dates and allowlisted event names enter HogQL.
    query = f"""SELECT arm, count(), countIf(conversions>0 AND latest>=first_seen)
      FROM (SELECT person_id, any(toString(properties.foresight_variant)) AS arm,
       minIf(timestamp,event='foresight_exposure') AS first_seen,
       maxIf(timestamp,event='{goal}') AS latest, countIf(event='{goal}') AS conversions
       FROM events WHERE properties.foresight_check='{cid}'
       AND event IN ('foresight_exposure','{goal}')
       AND toDate(timestamp) BETWEEN toDate('{window.start.isoformat()}') AND toDate('{window.end.isoformat()}')
       AND person_id IS NOT NULL
       GROUP BY person_id HAVING countIf(event='foresight_exposure')>0
       AND countIf(properties.foresight_variant IS NULL)=0
       AND uniqExact(toString(properties.foresight_variant))=1)
       GROUP BY arm"""
    data = post(
        f"https://{host}.posthog.com/api/projects/{project}/query/",
        setting("POSTHOG_KEY"),
        {"query": {"kind": "HogQLQuery", "query": query}, "refresh": "force_blocking"},
    )
    if data.get("hasMore") or data.get("error") or data.get("is_partial"):
        raise ValueError
    return "PostHog " + host + " project " + project, data["results"]


def read(cid, window):
    try:
        source, rows = {"ga4": ga4, "posthog": posthog}[window.connector](cid, window)
        if not rows:
            raise ValueError
        lines = ["variant_id,exposures,events"]
        for arm, n, k in rows:
            if not all(re.fullmatch("[0-9]+", str(x)) for x in (arm, n, k)):
                raise ValueError
            lines.append(f"{arm},{n},{k}")
        return source, "\n".join(lines)
    except (
        OSError,
        TransportError,
        ValueError,
        KeyError,
        IndexError,
        TypeError,
        AttributeError,
    ) as exc:
        raise HTTPException(
            502,
            "No complete, unsampled aggregate response. Check credentials, event mapping, dates and coverage.",
        ) from exc
