"""Runs a check for a profile and stores the result as a snapshot."""

from sqlalchemy.orm import Session

from app.db.models import Notification, Profile, Report
from app.services.explanation_service import explain
from app.services.interaction_engine import Medicine, check
from app.services.rule_service import active_rules


def create_report(
    db: Session,
    profile: Profile,
    medicines: list[tuple[Medicine, str]],
    source: str,
    use_ai: bool,
) -> Report:
    """`medicines` pairs each medicine with its match confidence. Does not commit."""
    rules, version = active_rules(db)
    result = check([m for m, _ in medicines], rules)
    lines, explained_by = explain(result, use_ai)
    report = Report(
        profile_id=profile.id,
        source=source,
        ruleset_version=version,
        overall=result.overall,
        snapshot={
            **result.model_dump(by_alias=True, mode="json"),
            "medicines": [
                {"name": m.name, "generic": m.generic, "confidence": confidence}
                for m, confidence in medicines
            ],
            "explanation": lines,
            "explanationSource": explained_by,
        },
    )
    db.add(report)
    if result.overall == "high":
        top = result.findings[0]
        db.add(
            Notification(
                user_id=profile.owner_id,
                profile_id=profile.id,
                tone="danger",
                title=f"High-risk combination for {profile.name}",
                body=f"{top.drug_a.capitalize()} + {top.drug_b} is a {top.severity} interaction. "
                "Talk to a doctor or pharmacist.",
            )
        )
    db.flush()
    return report
