"""The chatbot. Questions and answers are not stored."""

from fastapi import APIRouter

from app.api.deps import CurrentUser, Db, accessible_profiles, audit, get_access, has_consent
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import FailureLimiter
from app.db.models import Medication
from app.schemas.schemas import ChatIn
from app.services.ai_client import AIUnavailable, active_provider
from app.services.assistant import OTHER_SCRIPT, answer, urgent_reply
from app.services.question_reader import find_topics, has_other_script, read_basic, read_with_ai
from app.services.rule_service import active_rules

router = APIRouter(prefix="/api", tags=["chat"])

MESSAGES_PER_MINUTE = 30
# The limiter counts events per key; here an event is a message or an AI call.
message_limiter = FailureLimiter()
ai_limiter = FailureLimiter()


def _too_many(limiter: FailureLimiter, user_id: str, limit: int) -> bool:
    if limiter.blocked(user_id, limit, 60):
        return True
    limiter.fail(user_id)
    return False


@router.get("/chat/status")
def chat_status(user: CurrentUser, db: Db) -> dict:
    provider = active_provider()
    return {"provider": provider.label if provider else None, "consented": has_consent(db, user.id, "aiChat")}


@router.post("/profiles/{profile_id}/chat")
def ask(profile_id: str, payload: ChatIn, user: CurrentUser, db: Db) -> dict:
    """Read the question, run the checker, build the answer. Viewing rights are enough: nothing is saved."""
    access = get_access(db, user, profile_id)
    if _too_many(message_limiter, user.id, MESSAGES_PER_MINUTE):
        raise AppError(429, "That is a lot of questions at once. Wait a minute and try again.")
    if not access.is_owner:
        audit(db, user, "asked the assistant", access.profile.name, access.owner.id)
        db.commit()

    # Word lists first: someone in danger must not wait for an AI, and the message stays on this computer.
    urgent = urgent_reply(find_topics(payload.message))
    if urgent:
        return {**urgent, "readBy": "basic", "aiProblem": None}

    ai_problem = None
    understood = payload.understood
    if understood is None and active_provider() and has_consent(db, user.id, "aiChat"):
        if _too_many(ai_limiter, user.id, get_settings().ai_calls_per_minute):
            ai_problem = "limit"
        else:
            people = [user.name, access.owner.name, *(a.profile.name for a in accessible_profiles(db, user))]
            try:
                understood = read_with_ai(payload.message, payload.earlier, people)
            except AIUnavailable:
                ai_problem = "unavailable"
    if understood is None:
        understood = read_basic(payload.message, payload.earlier)

    current = (
        db.query(Medication)
        .filter(Medication.profile_id == profile_id, Medication.status == "current")
        .order_by(Medication.added_at)
        .all()
    )
    rules, version = active_rules(db)
    reply = answer(understood, payload.confirmed, payload.rejected, access.profile, current, rules, version)
    if understood.read_by == "basic" and has_other_script(payload.message):
        reply["notices"].insert(0, OTHER_SCRIPT)
    if reply["kind"] == "confirm":
        reply["understood"] = understood.model_dump(by_alias=True)
    return {**reply, "readBy": understood.read_by, "aiProblem": ai_problem}
