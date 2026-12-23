from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import Account, Db
from app.core.config import get_settings
from app.core.plans import PLANS
from app.db.models import User
from app.schemas.schemas import NormalizedMedicine
from app.seed import DEMO_ACCOUNTS, DEMO_PASSWORD
from app.services.normalization_service import normalize_medicine_name, search_names

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/medicines/search")
def search(_: Account, q: Annotated[str, Query(max_length=120)] = "") -> list[dict[str, str]]:
    return search_names(q)


@router.get("/medicines/match", response_model=NormalizedMedicine)
def match(_: Account, name: Annotated[str, Query(min_length=1, max_length=120)]):
    return normalize_medicine_name(name)


@router.get("/meta")
def meta(db: Db) -> dict:
    """Public. The demo logins are only listed outside production, and only if they were created."""
    demo = []
    if not get_settings().is_production:
        existing = {email for (email,) in db.query(User.email)}
        demo = [a for a in DEMO_ACCOUNTS if a["email"] in existing]
    return {
        "plans": {
            name: {"profiles": p.profiles, "scan": p.scan, "historyDays": p.history_days}
            for name, p in PLANS.items()
        },
        "demoAccounts": demo,
        "demoPassword": DEMO_PASSWORD if demo else None,
    }
