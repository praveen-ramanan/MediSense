from app.schemas.schemas import NormalizedMedicine
from app.services.interaction_engine import compute_overall_risk, find_interactions


def _med(generic: str) -> NormalizedMedicine:
    return NormalizedMedicine(
        input_name=generic, generic_name=generic, matched_brand=None, match_score=100.0,
        confidence="exact",
    )


def test_known_major_interaction_is_detected():
    meds = [_med("warfarin"), _med("aspirin")]
    interactions, unknown = find_interactions(meds)
    assert len(interactions) == 1
    assert interactions[0].severity == "major"
    assert unknown == []


def test_interaction_lookup_is_order_independent():
    a, _ = find_interactions([_med("warfarin"), _med("aspirin")])
    b, _ = find_interactions([_med("aspirin"), _med("warfarin")])
    assert a[0].severity == b[0].severity


def test_unknown_pair_reported_when_no_data():
    meds = [_med("acetaminophen"), _med("loratadine")]
    interactions, unknown = find_interactions(meds)
    assert interactions == []
    assert len(unknown) == 1


def test_no_interaction_checked_for_single_medicine():
    interactions, unknown = find_interactions([_med("acetaminophen")])
    assert interactions == []
    assert unknown == []


def test_overall_risk_prioritizes_major():
    meds = [_med("warfarin"), _med("aspirin"), _med("acetaminophen")]
    interactions, _ = find_interactions(meds)
    assert compute_overall_risk(interactions) == "high"


def test_overall_risk_none_when_no_interactions():
    assert compute_overall_risk([]) == "none"
