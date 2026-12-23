import pytest

from app.core.config import get_settings
from app.services import normalization_service
from app.services.interaction_engine import dataset_rules
from app.services.normalization_service import known_names, normalize_medicine_name, search_names


def test_exact_brand_match():
    result = normalize_medicine_name("Tylenol")
    assert (result.generic_name, result.confidence, result.matched_brand) == ("acetaminophen", "exact", "tylenol")


@pytest.mark.parametrize("name", ["  ADVIL  ", "Advil 200 mg", "advil 200mg"])
def test_case_spaces_and_strength_are_ignored(name):
    result = normalize_medicine_name(name)
    assert (result.generic_name, result.confidence) == ("ibuprofen", "exact")


@pytest.mark.parametrize("generic", sorted({d for pair in dataset_rules() for d in pair}))
def test_every_drug_in_the_rules_is_recognised_by_its_generic_name(generic):
    """Regression: "clarithromycin" typed directly used to come back as unknown."""
    result = normalize_medicine_name(generic)
    assert (result.generic_name, result.confidence) == (generic, "exact")


@pytest.mark.parametrize(
    ("typo", "generic"),
    [("Tylenoll", "acetaminophen"), ("Coumadn", "warfarin"), ("clarithromicin", "clarithromycin")],
)
def test_misspelling_is_a_guess_that_needs_confirming(typo, generic):
    result = normalize_medicine_name(typo)
    assert (result.generic_name, result.confidence) == (generic, "fuzzy")
    assert result.suggestion


@pytest.mark.brand_list
@pytest.mark.parametrize("name", ["Tylenol Extra Strength", "Dolo 650 Xyz"])
def test_known_name_with_extra_words_needs_confirming(name):
    assert normalize_medicine_name(name).confidence == "fuzzy"


def test_two_medicines_in_one_box_are_not_reduced_to_one():
    result = normalize_medicine_name("aspirin + clopidogrel")
    assert result.confidence == "unknown"
    assert "separately" in result.reason


@pytest.mark.parametrize("name", ["Xyzabcqqq123", "5 mg", "💊", "amox"])
def test_unknown_is_never_guessed(name):
    result = normalize_medicine_name(name)
    assert result.confidence == "unknown"
    assert result.reason


def test_search_puts_prefix_matches_first():
    labels = [r["label"] for r in search_names("lo")]
    assert labels[0].startswith("lo")
    assert search_names("l") == []
    assert {r["generic"] for r in search_names("coumad")} == {"warfarin"}
    assert set(labels) <= set(known_names())


@pytest.fixture()
def no_brand_list(monkeypatch, tmp_path):
    """The app as it runs from a copy without app/data/india_brands.csv."""
    cached = (
        normalization_service.indian_brands, normalization_service.ingredient_names,
        normalization_service.known_names, normalization_service._all_keys,
    )
    for function in cached:
        function.cache_clear()
    monkeypatch.setattr(get_settings(), "indian_brands_path", tmp_path / "missing.csv")
    yield
    for function in cached:
        function.cache_clear()


@pytest.mark.parametrize(
    "name, generic, confidence",
    [
        ("Coumadin", "warfarin", "exact"),
        ("paracetamol", "acetaminophen", "exact"),
        ("Dolo 650", "dolo 650", "unknown"),
        ("Benadryl", "diphenhydramine", "fuzzy"),  # another medicine in India, so still confirmed
        ("Zocor", "simvastatin", "fuzzy"),
    ],
)
def test_without_the_brand_list_the_rest_still_works(no_brand_list, name, generic, confidence):
    result = normalize_medicine_name(name)
    assert (result.generic_name, result.confidence) == (generic, confidence)


def test_search_works_without_the_brand_list(no_brand_list):
    assert {r["generic"] for r in search_names("coumad")} == {"warfarin"}
