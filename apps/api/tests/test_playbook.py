from foresight.advisor import Advice, qualify


def advice(**changes):
    payload = {
        "recommendation": "Insufficient evidence",
        "revision_terms": None,
        "revision_arm": None,
        "rationale": "Fixture rationale.",
        "positioning": "Fixture positioning.",
        "diagnosis": "Fixture diagnosis.",
        "counterargument": "Fixture counterargument.",
        "next_test": "Repeat the matched trial.",
        "stop_rule": "Stop if the lead reverses.",
        "sources": [],
        "actions": [{"group": 0, "action": "Hold", "risk": "Unknown demand"}],
    }
    payload.update(changes)
    return Advice.model_validate(payload)


def run(winner, leader, repeats=1, matched=8, profiles=8):
    return (
        {
            "winner": winner,
            "profiles": profiles,
            "rounds": [{"matched": matched, "leader": leader} for _ in range(repeats)],
            "verdict": "fixture",
        },
        {
            "snapshot": {
                "inputs": {
                    "variants": [{"terms": "Add a family plan", "price": "", "name": "Proposed"}]
                }
            },
            "design": {"public_offer": "Current premium plan"},
        },
    )


def test_proceed_stays_locked_on_a_complete_single_trial():
    analysis, data = run(None, 1)
    result = qualify(advice(recommendation="Proceed"), analysis, data)
    assert result.recommendation == "Insufficient evidence"
    assert result.revision_terms is None


def test_single_trial_loss_can_pivot_when_revised_terms_exist():
    analysis, data = run(None, 0)
    result = qualify(
        advice(
            recommendation="Insufficient evidence",
            revision_terms="Keep Premium and add a priced family plan with a clear monthly amount.",
        ),
        analysis,
        data,
    )
    assert result.recommendation == "Pivot"
    assert result.revision_arm == 1
    assert "family plan" in result.revision_terms


def test_single_trial_loss_without_terms_still_offers_a_pivot():
    analysis, data = run(None, 0)
    result = qualify(advice(recommendation="Pivot"), analysis, data)
    assert result.recommendation == "Pivot"
    assert result.revision_arm == 1
    assert result.revision_terms
    assert "price" in result.revision_terms.casefold()


def test_repeatable_proposed_win_can_proceed():
    analysis, data = run(1, 1, repeats=2)
    result = qualify(advice(recommendation="Proceed"), analysis, data)
    assert result.recommendation == "Proceed"


def test_incomplete_coverage_cannot_pivot():
    analysis, data = run(None, 0, matched=3, profiles=8)
    result = qualify(
        advice(recommendation="Pivot", revision_terms="Rewrite the family plan terms."),
        analysis,
        data,
    )
    assert result.recommendation == "Insufficient evidence"
