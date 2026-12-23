"""Turns what the user typed into ingredients we know, or says honestly that it can't.

Names come from four places: ingredients in the interaction data, spelling
aliases (paracetamol), a small hand-checked brand list, and a large Indian brand
list. The large list makes near-misses far more likely, so a guess is only
offered when no similar name has different ingredients.
"""

import csv
import json
import logging
from bisect import bisect_left
from functools import lru_cache
from heapq import nsmallest

from rapidfuzz import fuzz, process

from app.core.config import get_settings
from app.schemas.schemas import NormalizedMedicine
from app.services.ingredients import JOINER, aliases, canonical_ingredient, clean_brand
from app.services.interaction_engine import dataset_rules

logger = logging.getLogger("medisense")

FUZZY_MATCH_THRESHOLD = 80.0
# Another product this close to the best match, with other ingredients, makes the guess unsafe.
LOOKALIKE_MARGIN = 8.0
# The Indian brand list records at most this many ingredients per product.
BRAND_LIST_CAP = 2
# Hand-checked brands sold in India with other ingredients. Kept here so that they still
# need confirming when the optional Indian brand list is missing.
DIFFERENT_IN_INDIA = frozenset({"benadryl", "zocor"})

NOT_RECOGNISED = "Not recognised in the MediSense dataset. Check the spelling or ask your pharmacist."
SEVERAL_MEDICINES = "This looks like more than one medicine. Enter each one separately."
CHECK_PACK = (
    "Our brand list records at most two ingredients per product, so this one may contain more. "
    "Compare it with the pack and add any missing ingredient as its own medicine."
)


def name_key(name: str) -> str:
    """The form in which names are compared: "Zerodol-SP Tablet" -> "zerodol sp"."""
    return " ".join(clean_brand(name).replace("-", " ").split())


@lru_cache
def load_brand_map() -> dict[str, str]:
    """The small hand-checked list."""
    with open(get_settings().brand_to_generic_path, encoding="utf-8") as f:
        raw: dict[str, str] = json.load(f)
    return {name_key(brand): generic.lower().strip() for brand, generic in raw.items()}


@lru_cache
def indian_brands() -> dict[str, frozenset[str]]:
    """brand -> every ingredient list sold under that name.

    The file is optional, because its licence is not settled and a public copy of the
    project may leave it out. Names only it knows are then "not assessed".
    """
    path = get_settings().indian_brands_path
    if not path.is_file():
        logger.warning("%s is missing: only ingredients and the hand-checked brands are recognised", path.name)
        return {}
    found: dict[str, frozenset[str]] = {}
    with open(path, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            key = name_key(row["brand"])
            if key:
                found[key] = found.get(key, frozenset()) | frozenset(row["ingredients"].split("|"))
    return found


@lru_cache
def ingredient_names() -> frozenset[str]:
    """Every single ingredient we can recognise, with or without interaction data."""
    names = {drug for pair in dataset_rules() for drug in pair} | set(load_brand_map().values())
    for lists in indian_brands().values():
        for text in lists:
            names.update(text.split(JOINER))
    return frozenset(names)


@lru_cache
def known_names() -> dict[str, str]:
    """Every name with one clear answer -> its ingredients ("amoxicillin + clavulanic acid")."""
    names = {brand: next(iter(lists)) for brand, lists in indian_brands().items() if len(lists) == 1}
    names.update(load_brand_map())
    names.update({name_key(alias): name for alias, name in aliases().items() if name in ingredient_names()})
    names.update({name_key(name): name for name in ingredient_names()})
    names.pop("", None)
    return names


@lru_cache
def _all_keys() -> list[str]:
    return sorted(known_names().keys() | indian_brands().keys())


def _options(key: str) -> frozenset[str]:
    """Every ingredient list a name can stand for."""
    return frozenset({known_names()[key]}) if key in known_names() else indian_brands()[key]


def _disputed(key: str) -> bool:
    """The name means something else in India than in our hand-checked (mostly US) list."""
    if key not in load_brand_map() or key in ingredient_names() or key in aliases():
        return False
    return key in DIFFERENT_IN_INDIA or bool(indian_brands().get(key, frozenset()) - {load_brand_map()[key]})


def may_have_more_ingredients(matched: str | None) -> bool:
    if not matched or matched in load_brand_map() or matched not in indian_brands():
        return False
    return any(len(text.split(JOINER)) >= BRAND_LIST_CAP for text in indian_brands()[matched])


def _variants(prefix: str) -> list[str]:
    """Known names that start with this one: "zerodol" -> "zerodol p", "zerodol sp"..."""
    keys, start = _all_keys(), prefix + " "
    i = bisect_left(keys, start)
    out = []
    while i < len(keys) and keys[i].startswith(start):
        out.append(keys[i])
        i += 1
    return out


def _several(name: str, options: list[str]) -> str:
    shown = "; ".join(options[:3]) + ("; and others" if len(options) > 3 else "")
    return f"“{name}” can mean different products: {shown}. Type the full name on the pack, or its ingredients."


def normalize_medicine_name(input_name: str) -> NormalizedMedicine:
    """Resolve a free-text medicine name (brand or generic, possibly misspelled).

    exact   - the whole name is known and has one meaning.
    fuzzy   - our best guess. The user must confirm it before any check runs.
    unknown - never guessed; it is reported as "not assessed".
    """
    names = known_names()
    cleaned = name_key(input_name)

    def result(matched: str, score: float, confidence: str) -> NormalizedMedicine:
        generic = names[matched]
        return NormalizedMedicine(
            input_name=input_name,
            generic_name=generic,
            matched_brand=matched if matched != generic else None,
            match_score=round(score, 1),
            confidence=confidence,
            suggestion=matched if confidence == "fuzzy" else None,
            note=CHECK_PACK if may_have_more_ingredients(matched) else None,
        )

    def unknown(score: float, reason: str) -> NormalizedMedicine:
        return NormalizedMedicine(
            input_name=input_name,
            generic_name=cleaned or input_name.lower().strip(),
            matched_brand=None,
            match_score=round(score, 1),
            confidence="unknown",
            reason=reason,
        )

    if not cleaned:
        return unknown(0.0, NOT_RECOGNISED)
    if cleaned in names:
        return result(cleaned, 100.0, "fuzzy" if _disputed(cleaned) else "exact")
    if cleaned in indian_brands():
        return unknown(0.0, _several(input_name.strip(), sorted(indian_brands()[cleaned])))
    without_salt = name_key(canonical_ingredient(cleaned))
    if without_salt in names and names[without_salt] in ingredient_names():
        return result(without_salt, 100.0, "exact")

    words = cleaned.replace("+", " ").replace("/", " ").replace(",", " ").split()
    if len({names[w] for w in words if w in names and names[w] in ingredient_names()}) > 1:
        return unknown(0.0, SEVERAL_MEDICINES)

    # "Tylenol Extra Strength": a known name plus other words. The other words can
    # mean another product ("Telma AM" is not "Telma"), so look at its siblings.
    for size in range(len(words) - 1, 0, -1):
        start = " ".join(words[:size])
        if len(start) < 4 or not (start in names or start in indian_brands()):
            continue
        meanings = set(_options(start))
        if not all(w.isdigit() for w in words[size:]):
            for sibling in _variants(start):
                meanings |= _options(sibling)
        if len(meanings) > 1:
            return unknown(0.0, _several(input_name.strip(), sorted(meanings)))
        return result(start, 90.0, "fuzzy")

    # Whole-string similarity. A partial-match scorer would turn "pan" into "panadol".
    close = process.extract(
        cleaned, _all_keys(), scorer=fuzz.ratio, score_cutoff=FUZZY_MATCH_THRESHOLD - LOOKALIKE_MARGIN, limit=25
    )
    if not close or close[0][1] < FUZZY_MATCH_THRESHOLD:
        return unknown(close[0][1] if close else 0.0, NOT_RECOGNISED)
    best, best_score, _ = close[0]
    rivals = [key for key, score, _ in close if score >= best_score - LOOKALIKE_MARGIN]
    if len(set().union(*(_options(key) for key in rivals))) > 1:
        labels = [f"{key} ({' or '.join(sorted(_options(key)))})" for key in rivals]
        return unknown(best_score, _several(input_name.strip(), labels))
    return result(best, best_score, "fuzzy")


def normalize_medicine_list(names: list[str]) -> list[NormalizedMedicine]:
    return [normalize_medicine_name(name) for name in names]


def search_names(query: str, limit: int = 8) -> list[dict[str, str]]:
    """Autocomplete: names that start with the query first, ingredients before brands, short names first."""
    q = query.lower().strip()
    if len(q) < 2:
        return []
    names, plain = known_names(), ingredient_names()
    hits = nsmallest(
        limit, ((not name.startswith(q), name not in plain, len(name), name) for name in names if q in name)
    )
    return [{"label": name, "generic": names[name]} for *_, name in hits]
