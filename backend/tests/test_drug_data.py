"""Checks on the imported data and on how the engine uses it."""

import json
import sys
from pathlib import Path

import pytest

from app.services.ingredients import canonical_ingredient
from app.services.interaction_engine import (
    SEVERITY_RANK,
    Medicine,
    check,
    pair_key,
    prescribed_together,
    class_rules,
    curated_rules,
    dataset_rules,
    label_rules,
    va_rules,
)
from app.services.normalization_service import normalize_medicine_name, search_names

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_label_data  # noqa: E402

CLASS_RULES = Path(__file__).resolve().parent.parent / "app" / "data" / "class_rules.json"


def _med(name: str) -> Medicine:
    match = normalize_medicine_name(name)
    return Medicine(name, match.generic_name, match.confidence != "unknown", match.reason or "", bool(match.note))


def test_import_did_not_lose_rows():
    """A parser bug once dropped a third of the VA pairs (drugs whose code contains a dot, like dasatinib)."""
    assert len(va_rules()) > 9_900
    assert frozenset({"dasatinib", "lansoprazole"}) in va_rules()


def test_every_rule_names_its_source_and_two_clean_ingredients():
    for key, rule in dataset_rules().items():
        assert rule.source and rule.evidence_level and rule.mechanism and rule.recommendation
        assert len(key) == 2
        assert {canonical_ingredient(d) for d in key} == key


def test_overlapping_sources_never_lower_a_severity():
    # The label sentence chosen for this pair is about a trial, not about a danger. Our own reviewed text stays.
    kept = {frozenset({"lisinopril", "losartan"})}
    for source in (va_rules(), class_rules(), label_rules(), curated_rules()):
        for key, rule in source.items():
            if key in kept or key in prescribed_together() and key not in curated_rules():
                continue
            assert SEVERITY_RANK[dataset_rules()[key].severity] >= SEVERITY_RANK[rule.severity], key


@pytest.mark.brand_list
@pytest.mark.parametrize(
    ("name", "generic"),
    [
        ("Paracetamol", "acetaminophen"),
        ("Amoxycillin", "amoxicillin"),
        ("Metformin Hydrochloride", "metformin"),
        ("Warfarin sodium", "warfarin"),
        ("Salbutamol", "albuterol"),
        ("Dolo 650 Tablet", "acetaminophen"),
        ("Pan", "pantoprazole"),
        ("Zerodol SP", "aceclofenac + acetaminophen"),
        ("Zerodol-SP", "aceclofenac + acetaminophen"),
    ],
)
def test_indian_names_and_salts(name, generic):
    match = normalize_medicine_name(name)
    assert (match.generic_name, match.confidence) == (generic, "exact")


@pytest.mark.brand_list
def test_brand_that_may_hold_more_than_the_list_says_is_never_an_all_clear():
    """Zerodol-SP has a third ingredient that the brand list does not record."""
    assert normalize_medicine_name("Zerodol-SP").note
    assert normalize_medicine_name("Dolo 650").note is None
    result = check([_med("Pan-D"), _med("Dolo 650")])
    assert "Pan-D" in {n.name for n in result.not_assessed}


@pytest.mark.brand_list
@pytest.mark.parametrize("name", ["Allegra", "Doloo"])
def test_name_with_several_meanings_is_not_guessed(name):
    match = normalize_medicine_name(name)
    assert match.confidence == "unknown"
    assert "different products" in match.reason


def test_name_that_means_something_else_in_india_must_be_confirmed():
    assert normalize_medicine_name("Benadryl").confidence == "fuzzy"


def test_search_puts_ingredients_before_brands():
    assert search_names("warfa")[0]["label"] == "warfarin"


@pytest.mark.brand_list
def test_every_ingredient_of_a_combination_is_checked():
    result = check([_med("Combiflam"), _med("warfarin")])
    assert {(f.drug_a, f.drug_b) for f in result.findings} >= {("ibuprofen", "warfarin")}


def test_ingredients_of_one_tablet_are_not_compared_with_each_other():
    result = check([Medicine("Both", "aspirin + warfarin"), Medicine("Loratadine", "loratadine")])
    assert result.findings == []


@pytest.mark.brand_list
def test_drug_without_any_data_is_not_assessed_instead_of_none_found():
    result = check([_med("Nise"), _med("Dolo 650")])
    assert result.no_known_pairs == []
    assert "nimesulide" in result.not_assessed[0].reason


def test_single_medicine_is_not_a_duplicate_of_itself():
    assert check([_med("Dolo 650"), _med("warfarin")]).duplicates == []


@pytest.mark.brand_list
def test_medicines_unknown_before_the_update_are_matched_at_start(person, db_factory):
    from app.db.models import Medication
    from app.services.rematch import rematch_unknown

    asha = person()
    ids = {n: asha.add(n).json()["id"] for n in ("Dolo 650", "Coumadn", "Xyzrol")}
    with db_factory() as db:
        for med in db.query(Medication):
            med.confidence, med.generic, med.brand, med.user_confirmed = "unknown", med.raw_name.lower(), None, False
        db.commit()
        assert rematch_unknown(db) == 2
        assert rematch_unknown(db) == 0  # safe to run at every start
        rows = {n: db.get(Medication, i) for n, i in ids.items()}
        assert (rows["Dolo 650"].generic, rows["Dolo 650"].user_confirmed) == ("acetaminophen", True)
        assert (rows["Coumadn"].confidence, rows["Coumadn"].user_confirmed) == ("fuzzy", False)
        assert rows["Xyzrol"].confidence == "unknown"


@pytest.mark.brand_list
def test_prescription_with_another_brand_of_a_listed_medicine_is_flagged(person):
    asha = person()
    asha.add("Glucophage")
    scan = asha.http.post(f"/api/profiles/{asha.profile}/scans/text", json={"text": "Tab. Glycomet 500 mg"}).json()
    item = {"name": "Glycomet", "confirmedGeneric": "metformin"}
    done = asha.http.post(f"/api/scans/{scan['id']}/confirm", json={"items": [item]}).json()
    assert asha.report(done["id"])["duplicates"] == [
        {"ingredient": "metformin", "medicines": ["Glucophage", "Glycomet"]}
    ]


def test_staff_cannot_write_a_rule_for_a_combination_product(staff):
    body = {
        "drugA": "Combiflam", "drugB": "warfarin", "severity": "major",
        "mechanism": "Long enough reason.", "recommendation": "Long enough advice.", "source": "Test source",
    }
    assert staff("Meera").post("/api/admin/rules", json=body).status_code == 422


def test_label_rules_quote_the_label_and_link_to_it():
    rule = label_rules()[frozenset({"clopidogrel", "omeprazole"})]
    assert rule.severity == "major"
    assert "Avoid concomitant use of clopidogrel with omeprazole" in rule.mechanism
    assert rule.source_url.startswith("https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=")


@pytest.mark.parametrize(
    "pair",
    [
        ("omeprazole", "amoxicillin"),
        ("esomeprazole", "clarithromycin"),
        ("carbidopa", "levodopa"),
        ("sulfamethoxazole", "trimethoprim"),
        ("atazanavir", "ritonavir"),
        ("lisinopril", "hydrochlorothiazide"),
        ("aspirin", "clopidogrel"),
        ("metformin", "sitagliptin"),
        ("glyburide", "insulin"),
    ],
)
def test_medicines_prescribed_together_on_purpose_are_not_called_dangerous(pair):
    """The first version read "see the contraindications of amoxicillin" as "never with amoxicillin"."""
    rule = dataset_rules().get(frozenset(pair))
    assert rule is None or rule.severity in ("minor", "moderate")


@pytest.mark.brand_list
def test_medicine_known_only_by_its_group_gets_the_warning_and_a_note():
    result = check([_med("Zerodol"), _med("warfarin")])
    assert [(f.drug_a, f.drug_b) for f in result.findings] == [("aceclofenac", "warfarin")]
    assert "not its own data" in result.not_assessed[0].reason


@pytest.mark.brand_list
@pytest.mark.parametrize(
    ("sentence", "found"),
    [
        ("Avoid concomitant use with ketoconazole.", {"ketoconazole": "major"}),
        ("Ketoconazole increased the exposure of testdrug.", {"ketoconazole": "moderate"}),
        ("Testdrug is contraindicated in patients taking ketoconazole.", {"ketoconazole": "contraindicated"}),
        ("Coadministration of ketoconazole did not affect the exposure of testdrug.", {}),
        ("No clinically relevant pharmacokinetic or pharmacodynamic interaction with warfarin was seen.", {}),
        ("Tolbutamide;", {}),
        ("Use an alternative such as pravastatin.", {}),
        ("Testdrug is contraindicated in patients with an allergy to naproxen.", {}),
        ("Like other NSAIDs, testdrug can cause bleeding.", {}),
        ("Naloxone, an opioid antagonist, reduces the effect of testdrug.", {"naloxone": "moderate"}),
        ("Warfarin showed a stronger anticoagulant effect with testdrug.", {"warfarin": "moderate"}),
    ],
)
def test_label_sentences_are_read_as_they_are_meant(sentence, found):
    phrases = build_label_data.vocabulary({"ketoconazole", "pravastatin", "naproxen", "naloxone", "warfarin", "testdrug"})
    label = {"drug": "testdrug", "id": "x", "date": "2026", "drug_interactions": sentence, "contraindications": ""}
    assert {drug: hit["severity"] for drug, hit in build_label_data.pairs_in(label, phrases)} == found


@pytest.mark.brand_list
def test_sentence_that_only_lists_names_is_not_an_interaction():
    """About 8% of the first version's pairs came from table leftovers like "Lorazepam Similar to diazepam."."""
    phrases = build_label_data.vocabulary({"warfarin", "ketoconazole", "testdrug"})
    label = {"drug": "testdrug", "id": "x", "date": "2026", "contraindications": "", "qt": [],
             "drug_interactions": "Warfarin, ketoconazole."}
    assert list(build_label_data.pairs_in(label, phrases)) == []


def test_heart_rhythm_group_is_built_from_the_labels():
    rule = next(r for r in json.loads(CLASS_RULES.read_text(encoding="utf-8")) if r["title"].startswith("Two medi"))
    assert len(rule["group_a"]) > 100
    assert rule["group_a"] == rule["group_b"]
    # Found because its own label warns about it, and because three other labels name it.
    assert {"ondansetron", "cisapride"} <= set(rule["group_a"])
    assert "paracetamol" not in rule["group_a"]


@pytest.mark.brand_list
@pytest.mark.parametrize(("named_by", "expected"), [(3, True), (2, False), (0, False)])
def test_a_medicine_joins_the_heart_rhythm_group_only_on_enough_evidence(named_by, expected):
    """Two labels naming a medicine is often a coincidence; three is a pattern."""
    sentence = "QT prolongation has been reported with sparfloxacin."
    labels = [{"drug": f"other{i}", "qt": [sentence]} for i in range(named_by)]
    phrases = build_label_data.vocabulary({"sparfloxacin", "testdrug"})
    assert ("sparfloxacin" in build_label_data.qt_named_by_others(labels, phrases)) is expected


def test_a_medicine_whose_own_label_warns_about_the_heart_rhythm_is_in_the_group():
    own = {"drug": "testdrug", "qt": ["QT prolongation has been reported with testdrug."]}
    assert build_label_data.lengthens_qt(own)
    assert not build_label_data.lengthens_qt({"drug": "testdrug", "qt": ["Torsade with sparfloxacin."]})


@pytest.mark.brand_list
def test_medicines_in_one_tablet_are_not_warned_about():
    """Rifampicin and isoniazid are one TB tablet, but each label warns about the other."""
    assert pair_key("rifampin", "isoniazid") in label_rules()
    assert pair_key("rifampin", "isoniazid") not in dataset_rules()
    assert check([_med("R Cinex"), _med("warfarin")]).findings
