"""Creates the demo accounts for trying the app on your own computer.

    python -m app.seed            create them if they are missing
    python -m app.seed --reset    delete and recreate them (other accounts are kept)

Refuses to run in production, because the password is public.
"""

import datetime
import sys

from sqlalchemy.orm import Session

DEMO_PASSWORD = "Demo-pass-2026"
DEMO_ACCOUNTS = [
    {"portal": "patient", "name": "Asha Kumar", "email": "asha@example.com"},
    {"portal": "caregiver", "name": "Karthik Kumar", "email": "karthik@example.com"},
    {"portal": "admin", "name": "Dr. Meera", "email": "meera@medisense.example"},
    {"portal": "admin", "name": "Rahul", "email": "rahul@medisense.example"},
]


def seed(db: Session, reset: bool = False) -> bool:
    """Returns False when the demo accounts already exist."""
    from app.api.deps import audit, set_consent
    from app.api.routes.profiles import to_engine
    from app.core.security import hash_password, hash_token
    from app.db.models import Grant, Medication, Profile, RuleDraft, User, utcnow
    from app.services.normalization_service import normalize_medicine_name
    from app.services.report_service import create_report

    emails = [a["email"] for a in DEMO_ACCOUNTS]
    existing = db.query(User).filter(User.email.in_(emails)).all()
    if existing and not reset:
        return False
    demo_ids = [u.id for u in existing]
    # Published rules are part of reports other accounts may have, so they stay.
    db.query(RuleDraft).filter(RuleDraft.maker_id.in_(demo_ids), RuleDraft.status != "published").delete()
    for user in existing:
        db.delete(user)
    db.flush()

    password = hash_password(DEMO_PASSWORD)
    users = {}
    for a in DEMO_ACCOUNTS:
        role = "admin" if a["portal"] == "admin" else "user"
        user = User(name=a["name"], email=a["email"], password_hash=password, role=role)
        db.add(user)
        db.flush()
        users[a["name"]] = user
        if role == "user":
            for key in ("account", "healthData"):
                set_consent(db, user.id, key, True)
            for key in ("aiExplanation", "caregiverAccess", "communications"):
                set_consent(db, user.id, key, False)

    asha, karthik = users["Asha Kumar"], users["Karthik Kumar"]
    asha.plan, asha.billing_cycle = "family", "yearly"
    set_consent(db, asha.id, "caregiverAccess", True)

    now = utcnow()

    def profile(owner: User, order: int, name: str, dob: str, sex: str, **extra) -> Profile:
        p = Profile(owner_id=owner.id, name=name, dob=dob, sex=sex, **extra)
        p.created_at = now + datetime.timedelta(milliseconds=order)
        db.add(p)
        db.flush()
        return p

    me = profile(asha, 0, "Asha Kumar", "1988-04-12", "female", conditions=["Hypothyroidism"], allergies=["Penicillin"])
    mother = profile(
        asha, 1, "Lakshmi Kumar", "1956-09-03", "female", is_managed=True, relation="Mother",
        conditions=["Type 2 diabetes", "Hypertension", "Atrial fibrillation"],
    )
    father = profile(
        asha, 2, "Ravi Kumar", "1952-01-20", "male", is_managed=True, relation="Father",
        conditions=["High cholesterol"], allergies=["Sulfa drugs"],
    )
    profile(karthik, 3, "Karthik Kumar", "1992-07-08", "male")

    def med(p: Profile, name: str, strength: str, times: list[str], with_food=False, status="current") -> Medication:
        n = normalize_medicine_name(name)
        m = Medication(
            profile_id=p.id, raw_name=name, generic=n.generic_name, brand=n.matched_brand, strength=strength,
            confidence=n.confidence, match_score=n.match_score, user_confirmed=True, times=times,
            with_food=with_food, status=status,
        )
        db.add(m)
        return m

    mine = [med(me, "Synthroid", "50 mcg", ["07:00"]), med(me, "Prilosec", "20 mg", ["08:00"])]
    hers = [
        med(mother, "Coumadin", "5 mg", ["20:00"]),
        med(mother, "Aspirin", "75 mg", ["09:00"], True),
        med(mother, "Glucophage", "500 mg", ["08:00", "20:00"], True),
        med(mother, "Zestril", "10 mg", ["08:00"]),
    ]
    his = [med(father, "Zocor", "20 mg", ["21:00"]), med(father, "Norvasc", "5 mg", ["08:00"])]
    his_old = med(father, "Biaxin", "500 mg", ["08:00", "20:00"], status="past")
    db.flush()

    for p, meds, days_ago in ((me, mine, 9), (father, [*his, his_old], 12), (mother, hers, 5), (father, his, 2)):
        report = create_report(db, p, [to_engine(m) for m in meds], "manual", use_ai=False)
        report.created_at = now - datetime.timedelta(days=days_ago)

    db.add(
        Grant(
            profile_id=mother.id, caregiver_name=karthik.name, caregiver_email=karthik.email,
            caregiver_id=karthik.id, scopes=["view", "reminders"], status="active",
            code_hash=hash_token("demo"), expires_at=(now.date() + datetime.timedelta(days=180)).isoformat(),
        )
    )
    meera = users["Dr. Meera"]
    db.add(
        RuleDraft(
            drug_a="clopidogrel", drug_b="esomeprazole", severity="major",
            mechanism="Esomeprazole blocks the liver enzyme CYP2C19, which clopidogrel needs to become active, "
            "so clopidogrel may protect less against clots.",
            recommendation="Ask the doctor whether another stomach medicine, such as pantoprazole, fits better.",
            source="Clopidogrel prescribing information, section 7 (check before clinical use)",
            maker_id=meera.id, maker_name=meera.name,
        )
    )
    audit(db, asha, "created account")
    db.commit()
    return True


def main() -> None:
    from app.core.config import get_settings
    from app.db.database import SessionLocal, init_db

    if get_settings().is_production:
        sys.exit("Refusing to create demo accounts in production: their password is public.")
    init_db()
    with SessionLocal() as db:
        created = seed(db, reset="--reset" in sys.argv)
    print("Demo accounts created." if created else "Demo accounts already exist. Use --reset to recreate them.")
    for a in DEMO_ACCOUNTS:
        print(f"  {a['portal']:<10} {a['email']:<28} {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
