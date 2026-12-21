import json
from functools import lru_cache

from rapidfuzz import fuzz, process

from app.core.config import get_settings
from app.schemas.schemas import NormalizedMedicine

FUZZY_MATCH_THRESHOLD = 80.0


@lru_cache
def _load_brand_map() -> dict[str, str]:
    settings = get_settings()
    with open(settings.brand_to_generic_path, encoding="utf-8") as f:
        raw: dict[str, str] = json.load(f)
    return {brand.lower().strip(): generic.lower().strip() for brand, generic in raw.items()}


def normalize_medicine_name(input_name: str) -> NormalizedMedicine:
    """Resolve a free-text medicine name (brand or generic, possibly misspelled)
    to a canonical generic name using an exact lookup first, then fuzzy matching.
    """
    brand_map = _load_brand_map()
    cleaned = input_name.lower().strip()

    if cleaned in brand_map:
        return NormalizedMedicine(
            input_name=input_name,
            generic_name=brand_map[cleaned],
            matched_brand=cleaned,
            match_score=100.0,
            confidence="exact",
        )

    match = process.extractOne(cleaned, brand_map.keys(), scorer=fuzz.WRatio)
    if match is not None:
        matched_key, score, _ = match
        if score >= FUZZY_MATCH_THRESHOLD:
            return NormalizedMedicine(
                input_name=input_name,
                generic_name=brand_map[matched_key],
                matched_brand=matched_key,
                match_score=float(score),
                confidence="fuzzy",
            )

    # No confident match: fall through as an "unknown" medicine rather than
    # silently guessing, so downstream interaction lookups can flag it clearly.
    return NormalizedMedicine(
        input_name=input_name,
        generic_name=cleaned,
        matched_brand=None,
        match_score=float(match[1]) if match else 0.0,
        confidence="unknown",
    )


def normalize_medicine_list(names: list[str]) -> list[NormalizedMedicine]:
    return [normalize_medicine_name(name) for name in names]
