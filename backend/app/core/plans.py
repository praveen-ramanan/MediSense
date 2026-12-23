"""Plan limits. Billing is a labelled demo, but the limits are enforced here on the server."""

from dataclasses import dataclass


@dataclass(frozen=True)
class PlanLimits:
    profiles: int
    scan: bool
    history_days: int | None


PLANS = {
    "free": PlanLimits(profiles=1, scan=False, history_days=30),
    "premium": PlanLimits(profiles=3, scan=True, history_days=None),
    "family": PlanLimits(profiles=6, scan=True, history_days=None),
}

PRICES_PAISE = {
    "free": {"monthly": 0, "yearly": 0},
    "premium": {"monthly": 14900, "yearly": 119900},
    "family": {"monthly": 24900, "yearly": 199900},
}
