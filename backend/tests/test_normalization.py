from app.services.normalization_service import normalize_medicine_name


def test_exact_brand_match():
    result = normalize_medicine_name("Tylenol")
    assert result.generic_name == "acetaminophen"
    assert result.confidence == "exact"


def test_case_and_whitespace_insensitive():
    result = normalize_medicine_name("  ADVIL  ")
    assert result.generic_name == "ibuprofen"
    assert result.confidence == "exact"


def test_fuzzy_match_on_misspelling():
    result = normalize_medicine_name("Tylenoll")
    assert result.generic_name == "acetaminophen"
    assert result.confidence == "fuzzy"


def test_unknown_medicine_is_not_silently_guessed():
    result = normalize_medicine_name("Xyzabcqqq123")
    assert result.confidence == "unknown"
    assert result.matched_brand is None
