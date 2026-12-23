"""After the medicine data grows, looks again at medicines that were once "not recognised"."""

import logging

from sqlalchemy.orm import Session

from app.db.models import Medication
from app.services.normalization_service import normalize_medicine_name

logger = logging.getLogger("medisense")


def rematch_unknown(db: Session) -> int:
    """Runs at start. A guess still waits for the user, exactly as if they had just typed the name."""
    changed = 0
    for med in db.query(Medication).filter(Medication.confidence == "unknown"):
        match = normalize_medicine_name(med.raw_name)
        if match.confidence == "unknown":
            continue
        med.generic, med.brand = match.generic_name, match.matched_brand
        med.confidence, med.match_score = match.confidence, match.match_score
        med.user_confirmed = match.confidence == "exact"
        changed += 1
    db.commit()
    if changed:
        logger.info("Recognised %d medicine(s) that were unknown before", changed)
    return changed
