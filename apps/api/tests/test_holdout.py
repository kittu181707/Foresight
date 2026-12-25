from copy import deepcopy

import pytest

from foresight import holdout


@pytest.fixture
def pilot():
    event = "first-month paid conversion"
    window = {
        "observation_start": "2015-10-27T00:00:00Z",
        "observation_end": "2015-11-18T00:00:00Z",
    }
    reveal = {
        "nonce": "00" * 16,  # Deterministic test nonce; use a random nonce in studies.
        "cases": [
            {
                "brief_id": "hiring-price",
                "source": "Dube and Misra, randomized ZipRecruiter field experiment, Table 7",
                "outcome": event,
                "rates": {"control": 23, "variant": 15},
                **window,
            }
        ],
    }
    manifest = {
        "commitment": holdout.commit(reveal),
        "engines": ["foresight", "reference"],
        "cases": [
            {
                "brief_id": "hiring-price",
                "campaign": "hiring-2015",
                "arms": ["control", "variant"],
                "control": "control",
                "outcome": event,
                "evidence_cutoff": "2015-10-26T23:59:59Z",
                "prior_rates": {"control": 24, "variant": 17},
                **window,
            }
        ],
    }
    prediction = {
        "brief_id": "hiring-price",
        "engine": "foresight",
        "model": "invented fixture, not a model result",
        "generated_at": "2026-12-24T00:00:00Z",
        "kind": "simulated_intent",
        "outcome": event,
        "rates": {"control": 25, "variant": 16},
    }
    return manifest, [prediction], reveal


def test_scores_observed_benchmark_without_imputing_other_engine(pilot):
    result = holdout.score(*pilot)
    row = result["cases"]["hiring-price"]
    assert row["flat_prior"]["arm_mae_pp"] == 5
    assert row["flat_prior"]["lift_mae_pp"] == 8
    assert row["prior_by_arm"]["arm_mae_pp"] == 1.5
    assert row["prior_by_arm"]["lift_mae_pp"] == 1
    assert row["predictions"]["foresight"]["lift_mae_pp"] == 1
    assert row["predictions"]["foresight"]["timing"] == "retrospective"
    assert row["predictions"]["reference"]["status"] == "missing"
    assert result["shared_complete_briefs"] == []


def test_tampered_reveal_rejected(pilot):
    manifest, predictions, reveal = pilot
    reveal = deepcopy(reveal)
    reveal["cases"][0]["rates"]["variant"] = 19
    with pytest.raises(ValueError, match="does not match"):
        holdout.score(manifest, predictions, reveal)


def test_mismatched_outcome_is_not_numerically_scored(pilot):
    manifest, predictions, reveal = pilot
    predictions[0]["outcome"] = "sentiment"
    result = holdout.score(manifest, predictions, reveal)
    outcome = result["cases"]["hiring-price"]["predictions"]["foresight"]
    assert outcome == {"status": "outcome_mismatch"}


@pytest.mark.parametrize("bad", [True, float("nan"), 101, -1])
def test_invalid_prediction_rates_rejected(pilot, bad):
    manifest, predictions, reveal = pilot
    predictions[0]["rates"]["variant"] = bad
    with pytest.raises(ValueError, match="finite percentage"):
        holdout.score(manifest, predictions, reveal)
