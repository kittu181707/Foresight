"""Score frozen decision forecasts against separately committed observations."""

import argparse
import hashlib
import hmac
import json
from datetime import UTC, datetime
from math import isfinite
from pathlib import Path
from statistics import mean

from .benchmark import index


def commit(reveal):
    nonce = reveal["nonce"]
    if not isinstance(nonce, str) or len(bytes.fromhex(nonce)) < 16:
        raise ValueError("Reveal requires a nonce of at least 16 bytes.")
    canonical = json.dumps(reveal, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def utc(value):
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        raise ValueError("Timestamps must include an offset.")
    return parsed.astimezone(UTC)


def arm_rates(mapping, arms):
    if mapping.keys() != arms or any(
        type(v) not in (int, float) or not isfinite(v) or not 0 <= v <= 100
        for v in mapping.values()
    ):
        raise ValueError("Provide one finite percentage for each registered arm.")
    return mapping


def errors(forecast, actual, control):
    e = {arm: forecast[arm] - value for arm, value in actual.items()}
    lift = [value - e[control] for arm, value in e.items() if arm != control]
    return {
        "arm_mae_pp": mean(map(abs, e.values())),
        "lift_mae_pp": mean(map(abs, lift)),
        "lift_bias_pp": mean(lift),
    }


def score(manifest, predictions, reveal):
    if not hmac.compare_digest(manifest["commitment"], commit(reveal)):
        raise ValueError("Observation reveal does not match the commitment.")
    cases = index(manifest["cases"], "brief_id")
    observations = index(reveal["cases"], "brief_id")
    engines = manifest["engines"]
    if not cases or not engines or len(set(engines)) != len(engines):
        raise ValueError("Register at least one case and unique engines.")
    if cases.keys() != observations.keys():
        raise ValueError("Reveal and manifest contain different cases.")
    expected = {(brief, engine) for brief in cases for engine in engines}
    submitted = {}
    for p in predictions:
        key = (p["brief_id"], p["engine"])
        if key not in expected or key in submitted:
            raise ValueError("Duplicate or unregistered prediction.")
        submitted[key] = p

    rows = {}
    for brief, case in cases.items():
        control = case["control"]
        arms = set(case["arms"])
        if len(arms) < 2 or len(arms) != len(case["arms"]) or control not in arms:
            raise ValueError("Register unique arms and a valid control.")
        start, end = utc(case["observation_start"]), utc(case["observation_end"])
        if not utc(case["evidence_cutoff"]) < start < end:
            raise ValueError("Observation must follow the evidence cutoff.")
        observation = observations[brief]
        if any(
            observation[key] != case[key]
            for key in ("outcome", "observation_start", "observation_end")
        ):
            raise ValueError("The observation event and window must match the manifest.")
        if not observation.get("source"):
            raise ValueError("Observed outcomes require provenance.")
        observed = arm_rates(observation["rates"], arms)
        prior = arm_rates(case["prior_rates"], arms)
        rows[brief] = {
            "campaign": case["campaign"],
            "flat_prior": errors(dict.fromkeys(arms, prior[control]), observed, control),
            "prior_by_arm": errors(prior, observed, control),
            "predictions": {},
        }
        for engine in engines:
            p = submitted.get((brief, engine))
            if not p:
                rows[brief]["predictions"][engine] = {"status": "missing"}
                continue
            generated = utc(p["generated_at"])
            if generated < utc(case["evidence_cutoff"]) or not p.get("model"):
                raise ValueError("Forecast must identify its model and follow the evidence cutoff.")
            if p["kind"] not in {"simulated_intent", "calibrated_probability"}:
                raise ValueError("Distinguish simulated intent from calibrated probability.")
            if p["outcome"] != case["outcome"]:
                rows[brief]["predictions"][engine] = {"status": "outcome_mismatch"}
                continue
            forecast = arm_rates(p["rates"], arms)
            rows[brief]["predictions"][engine] = {
                "status": "scored",
                "timing": "before_observation_start" if generated < start else "retrospective",
                "kind": p["kind"],
                **errors(forecast, observed, control),
            }

    paired = [
        brief
        for brief, row in rows.items()
        if all(p["status"] == "scored" for p in row["predictions"].values())
    ]
    independent = {rows[brief]["campaign"] for brief in paired}
    return {
        "cases": rows,
        "registered_briefs": len(cases),
        "shared_complete_briefs": paired,
        "independent_campaigns": len(independent),
        "interpretation": (
            "Comparative evidence needs independent campaigns and prospectively frozen, calibrated "
            "predictions. A commitment verifies the reveal bytes, not the forecast timestamp."
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("predictions", type=Path)
    parser.add_argument("reveal", type=Path)
    args = parser.parse_args()
    try:
        data = [
            json.loads(p.read_text(encoding="utf-8"))
            for p in (args.manifest, args.predictions, args.reveal)
        ]
        report = score(*data)
    except (KeyError, OSError, TypeError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
