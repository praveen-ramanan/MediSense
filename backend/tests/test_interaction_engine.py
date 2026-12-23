import pytest

from app.services.interaction_engine import Medicine, check, dataset_rules, overall_risk, run_golden_set


def _meds(*generics: str) -> list[Medicine]:
    return [Medicine(g, g) for g in generics]


def test_known_major_interaction_is_detected():
    result = check(_meds("warfarin", "aspirin"))
    assert [f.severity for f in result.findings] == ["major"]
    assert result.no_known_pairs == []
    assert result.overall == "high"


def test_output_does_not_depend_on_input_order():
    meds = _meds("warfarin", "aspirin", "ibuprofen", "lisinopril")
    assert check(meds) == check(list(reversed(meds)))


def test_pair_without_a_rule_is_listed_not_hidden():
    result = check(_meds("acetaminophen", "loratadine"))
    assert result.findings == []
    assert result.no_known_pairs == [("acetaminophen", "loratadine")]
    assert result.overall == "none"


def test_single_medicine_has_nothing_to_compare():
    result = check(_meds("acetaminophen"))
    assert result.findings == [] and result.no_known_pairs == []


def test_unrecognised_medicine_is_reported_and_never_paired():
    result = check([*_meds("warfarin"), Medicine("Xyzrol", "xyzrol", False, "why")])
    assert [n.name for n in result.not_assessed] == ["Xyzrol"]
    assert result.no_known_pairs == []


def test_same_drug_twice_is_not_a_pair():
    result = check([Medicine("Tylenol", "acetaminophen"), Medicine("Panadol", "acetaminophen")])
    assert result.no_known_pairs == []


def test_most_serious_finding_comes_first():
    result = check(_meds("warfarin", "acetaminophen", "phenytoin", "aspirin"))
    assert [f.severity for f in result.findings] == ["major", "moderate", "moderate"]


@pytest.mark.parametrize(
    ("severity", "expected"),
    [("contraindicated", "high"), ("major", "high"), ("moderate", "moderate"), ("minor", "low")],
)
def test_overall_risk(severity, expected):
    finding = next(iter(dataset_rules().values())).model_copy(update={"severity": severity})
    assert overall_risk([finding]) == expected
    assert overall_risk([]) == "none"


def test_golden_set_passes_in_both_orders():
    golden = run_golden_set(dataset_rules())
    assert len(golden) == 25
    assert [g for g in golden if not g["pass"]] == []


def test_golden_set_notices_a_changed_rule():
    rules = dict(dataset_rules())
    key = frozenset({"warfarin", "aspirin"})
    rules[key] = rules[key].model_copy(update={"severity": "minor"})
    assert [g["pair"] for g in run_golden_set(rules) if not g["pass"]] == ["warfarin + aspirin"]
