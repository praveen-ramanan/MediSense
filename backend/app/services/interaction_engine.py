import json
from functools import lru_cache
from itertools import combinations

from app.core.config import get_settings
from app.schemas.schemas import InteractionResult, NormalizedMedicine, UnknownPair

SEVERITY_RANK = {"major": 3, "moderate": 2, "minor": 1}


@lru_cache
def _load_interactions() -> dict[frozenset, dict]:
    settings = get_settings()
    with open(settings.interaction_dataset_path, encoding="utf-8") as f:
        raw: list[dict] = json.load(f)

    lookup: dict[frozenset, dict] = {}
    for entry in raw:
        key = frozenset({entry["drug_a"].lower().strip(), entry["drug_b"].lower().strip()})
        lookup[key] = entry
    return lookup


def find_interactions(
    medicines: list[NormalizedMedicine],
) -> tuple[list[InteractionResult], list[UnknownPair]]:
    """Deterministically check every unique pair of generic drug names against
    the curated interaction dataset. This is a lookup, not an LLM guess, so the
    result is reproducible and auditable.
    """
    lookup = _load_interactions()
    interactions: list[InteractionResult] = []
    unknown_pairs: list[UnknownPair] = []

    unique_generics = sorted({m.generic_name for m in medicines})
    for drug_a, drug_b in combinations(unique_generics, 2):
        key = frozenset({drug_a, drug_b})
        entry = lookup.get(key)
        if entry is not None:
            interactions.append(
                InteractionResult(
                    drug_a=drug_a,
                    drug_b=drug_b,
                    severity=entry["severity"],
                    mechanism=entry["mechanism"],
                    recommendation=entry["recommendation"],
                )
            )
        else:
            unknown_pairs.append(
                UnknownPair(
                    drug_a=drug_a,
                    drug_b=drug_b,
                    reason="No known interaction record exists for this combination in the "
                    "curated dataset. This does NOT mean the combination is safe — it means "
                    "it has not been catalogued here.",
                )
            )

    interactions.sort(key=lambda r: SEVERITY_RANK.get(r.severity, 0), reverse=True)
    return interactions, unknown_pairs


def compute_overall_risk(interactions: list[InteractionResult]) -> str:
    if any(i.severity == "major" for i in interactions):
        return "high"
    if any(i.severity == "moderate" for i in interactions):
        return "moderate"
    if any(i.severity == "minor" for i in interactions):
        return "low"
    return "none"
