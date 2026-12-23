"""The rules in force: the curated dataset plus rules published by two staff members."""

from sqlalchemy.orm import Session

from app.db.models import RuleDraft
from app.services.interaction_engine import DATASET_VERSION, Finding, PairKey, dataset_rules, pair_key

EVIDENCE = "Approved by two MediSense reviewers"


def active_rules(db: Session) -> tuple[dict[PairKey, Finding], str]:
    """Returns the rules and the version that every report records."""
    rules = dict(dataset_rules())
    published = (
        db.query(RuleDraft).filter(RuleDraft.status == "published").order_by(RuleDraft.published_at).all()
    )
    for r in published:
        rules[pair_key(r.drug_a, r.drug_b)] = Finding(
            drug_a=r.drug_a,
            drug_b=r.drug_b,
            severity=r.severity,
            mechanism=r.mechanism,
            recommendation=r.recommendation,
            source=r.source,
            evidence_level=EVIDENCE,
        )
    version = f"{DATASET_VERSION}+{len(published)}" if published else DATASET_VERSION
    return rules, version
