"""Answers a chat question. Every sentence about safety is written here or comes from the checker.

The AI (see question_reader.py) only says which medicines a question is about.
The answer is built from `interaction_engine.check`, so the chatbot can't say
anything that a report would not say.
"""

from collections.abc import Iterable

from app.db.models import Medication, Profile
from app.schemas.schemas import ConfirmedName, Understood
from app.services.explanation_service import NO_KNOWN
from app.services.interaction_engine import CheckResult, Medicine, Rules, check, overall_risk
from app.services.normalization_service import (
    ingredient_names,
    known_names,
    may_have_more_ingredients,
    name_key,
    normalize_medicine_name,
)
from app.services.question_reader import plain_guess

EMERGENCY = (
    "This could be an emergency. Call 112 (India) or your local emergency number now, or go to the nearest hospital. "
    "Take the medicine packs with you. Do not wait for an answer from this chat."
)
SELF_HARM = (
    "I’m really glad you wrote this. You deserve support from a person right now. In India you can call Tele-MANAS "
    "on 14416, free and open day and night. If you are in danger or have already taken something, call 112 or go to "
    "the nearest hospital. If you can, tell someone near you."
)
NOT_NOW = "If nobody is in danger, ask again and leave that part out."

TOPIC_TEXT = {
    "dosage": "I can’t tell you how much to take, how often or how far apart. Follow the label or your prescription, "
    "and ask your doctor or pharmacist.",
    "stop_or_change": "I can’t tell you to start, stop or switch a medicine. Don’t change one on your own: ask the "
    "doctor who prescribed it.",
    "pregnancy_or_child": "I don’t check medicines for pregnancy, breastfeeding or children. Ask a doctor before "
    "taking or giving anything.",
    "allergy_or_condition": "I don’t check allergies or health conditions. Tell your doctor or pharmacist about them "
    "before taking anything new.",
    "food_or_alcohol": "I don’t check food, drinks, alcohol or herbal products. Ask your pharmacist about those.",
    "symptoms": "I can’t judge symptoms or side effects, or say what is causing them. Ask a doctor. If they are "
    "severe or came on suddenly, call 112 or your local emergency number.",
}
HELP = (
    "I check whether medicines are known to interact. Name one or more, for example “Can I take ibuprofen with my "
    "current medicines?”, or ask “Do my medicines go together?” In an "
    "emergency, call 112 (India) or your local emergency number."
)
OTHER_SCRIPT = (
    "I can’t read this script without AI. Please type the medicine names in English letters, as printed on the pack. "
    "In an emergency, call 112 (India) or your local emergency number."
)
LIMITS = (
    "I only compare pairs of medicines. Doses, allergies, health conditions, pregnancy, food and alcohol are not checked."
)
TITLE = {
    "known": "Known interaction",
    "duplicate": "Same ingredient twice",
    "incomplete": "Not everything could be checked",
    "not_assessed": "Could not be checked",
    "none_found": "None found in our data",
    "nothing_to_compare": "Nothing to compare",
}


def _notices(topics: Iterable[str]) -> list[str]:
    return [TOPIC_TEXT[t] for t in TOPIC_TEXT if t in topics]


def urgent_reply(topics: Iterable[str]) -> dict | None:
    """Comes before everything else. No medicine check next to it, because that would distract."""
    if "self_harm" in topics:
        return {"kind": "crisis", "text": SELF_HARM, "notices": []}
    if "emergency" in topics:
        return {"kind": "emergency", "text": EMERGENCY, "notices": [NOT_NOW]}
    return None


def _listed(med: Medication) -> Medicine:
    if med.confidence == "unknown":
        return Medicine(med.raw_name, med.generic, False, normalize_medicine_name(med.raw_name).reason or "")
    if med.confidence == "fuzzy" and not med.user_confirmed:
        reason = "On the medicine list but not confirmed yet, so it was left out of this check."
        return Medicine(med.raw_name, med.generic, False, reason)
    return Medicine(med.raw_name, med.generic, maybe_more=may_have_more_ingredients(med.brand))


def _resolve(
    understood: Understood, confirmed: list[ConfirmedName], rejected: list[str]
) -> tuple[list[Medicine], list[dict]]:
    """The medicines in the question, and the guesses that the user has to confirm first."""
    agreed = {c.name: c.generic for c in confirmed}
    medicines, questions = [], []
    for name in understood.medicines:
        match = normalize_medicine_name(name)
        guess = plain_guess(name) if match.confidence == "unknown" else None
        if guess and name not in rejected:
            # The medicine list refuses "ibuprofin", because brands with similar names exist. Here we can ask.
            generic = known_names()[guess]
            if agreed.get(name) == generic:
                medicines.append(Medicine(name, generic))
            else:
                questions.append({"name": name, "suggestion": guess, "generic": generic})
            continue
        if name in rejected:
            reason = "You said our match was not the right one. Type the full name on the pack."
            medicines.append(Medicine(name, match.generic_name, False, reason))
        elif match.confidence == "unknown":
            medicines.append(Medicine(name, match.generic_name, False, match.reason or ""))
        elif (match.confidence == "fuzzy" or name in understood.doubtful) and agreed.get(name) != match.generic_name:
            questions.append({"name": name, "suggestion": match.suggestion or name, "generic": match.generic_name})
        else:
            more = may_have_more_ingredients(match.matched_brand)
            medicines.append(Medicine(name, match.generic_name, maybe_more=more))
    return medicines, questions


def _merge(asked: list[Medicine], listed: list[Medicine]) -> tuple[list[Medicine], list[Medicine], list[str]]:
    """Asked and listed medicines together, without counting one medicine twice.

    Returns (what the question is about, everything to check, notes).
    """
    about, extra, notes = [], [], []
    for a in asked:
        same = next((m for m in listed if name_key(m.name) == name_key(a.name) and m.generic == a.generic), None)
        if same is None and a.recognised and len(asked) > 1 and name_key(a.name) in ingredient_names() | {a.generic}:
            # "Is ibuprofen OK with warfarin?" from someone who takes Coumadin means their Coumadin.
            same = next((m for m in listed if m.recognised and m.generic == a.generic), None)
            if same is not None:
                notes.append(
                    f"I took “{a.name}” to mean {same.name}, which is on the list. If it is a separate product, "
                    "taking both can mean a double dose."
                )
        if same is None:
            extra.append(a)
        about.append(same or a)
    return about, [*extra, *listed], notes


def _focus(result: CheckResult, about: list[Medicine]) -> tuple[CheckResult, int]:
    """Only what involves the medicines asked about, and how many other warnings the list has."""
    mine = {i for m in about if m.recognised for i in m.ingredients}
    findings = [f for f in result.findings if {f.drug_a, f.drug_b} & mine]
    duplicates = [d for d in result.duplicates if d.ingredient in mine]
    focused = CheckResult(
        findings=findings,
        duplicates=duplicates,
        no_known_pairs=[p for p in result.no_known_pairs if set(p) & mine],
        not_assessed=result.not_assessed,  # all of them: each one is a pair we did not check
        overall=overall_risk(findings, duplicates),
    )
    others = len(result.findings) - len(findings) + len(result.duplicates) - len(duplicates)
    return focused, others


def _status(r: CheckResult) -> str:
    if r.findings:
        return "known"
    if r.duplicates:
        return "duplicate"
    if r.not_assessed:
        return "incomplete" if r.no_known_pairs else "not_assessed"
    return "none_found" if r.no_known_pairs else "nothing_to_compare"


def _summary(status: str, r: CheckResult) -> str:
    unchecked = len({n.name for n in r.not_assessed})
    if status == "known":
        # Never open with "Yes": after "Can I take ...?" it would read as permission.
        count = len(r.findings)
        text = (
            f"I found a known {r.findings[0].severity} interaction."
            if count == 1
            else f"I found {count} known interactions. The most serious is {r.findings[0].severity}."
        )
        if r.duplicates:
            text += " The same ingredient is also in more than one medicine, which can mean a double dose."
    elif status == "duplicate":
        text = "The same ingredient is in more than one medicine. Taking them together can mean a double dose."
    elif status == "incomplete":
        text = NO_KNOWN
    elif status == "not_assessed":
        return "I could not check this. That does not mean it is fine: ask your pharmacist."
    elif status == "none_found":
        return f"{NO_KNOWN} Ask your doctor or pharmacist before starting something new."
    else:
        return "There is only one medicine here, so there is no pair to compare. Name another one or add medicines to the list."
    if unchecked:
        text += f" {unchecked} medicine(s) could not be fully checked, so there may be more."
    return text


def answer(
    understood: Understood,
    confirmed: list[ConfirmedName],
    rejected: list[str],
    profile: Profile,
    current: list[Medication],
    rules: Rules,
    version: str,
) -> dict:
    # The word lists already caught clear emergencies (see chat.py). An alarm from the AI alone can be false,
    # so it goes above the answer instead of hiding it.
    alarm_only = "emergency" in understood.topics and "self_harm" not in understood.topics and understood.medicines
    urgent = None if alarm_only else urgent_reply(understood.topics)
    if urgent:
        return urgent
    notices = ([EMERGENCY] if alarm_only else []) + _notices(understood.topics)
    names = [m.raw_name for m in current]

    if understood.intent == "show_my_list":
        text = f"{profile.name}’s current list: {', '.join(names)}." if names else f"{profile.name}’s list is empty."
        return {"kind": "list", "text": text, "notices": notices}
    if understood.intent == "other" or (understood.intent == "check_medicines" and not understood.medicines):
        return {"kind": "help", "text": HELP, "notices": notices}

    listed = [_listed(m) for m in current]
    asked, questions = _resolve(understood, confirmed, rejected)
    if questions:
        text = "Before I check, is this what you meant?"
        return {"kind": "confirm", "text": text, "notices": notices, "confirm": questions}

    if asked:
        about, everything, notes = _merge(asked, listed)
        result, others = _focus(check(everything, rules), about)
    else:
        result, others, notes = check(listed, rules), 0, []
    if others:
        notes.append(f"The current list also has {others} other warning(s) that are not about this question.")
    if profile.allergies:
        notes.append(f"Allergies on this profile ({', '.join(profile.allergies)}) were not checked.")

    status = _status(result)
    return {
        "kind": "check",
        "text": _summary(status, result),
        "notices": notices,
        "check": {
            **result.model_dump(by_alias=True, mode="json"),
            "status": status,
            "title": TITLE[status],
            "asked": [{"name": m.name, "generic": m.generic, "recognised": m.recognised} for m in asked],
            "comparedWith": names,
            "notes": notes,
            "limits": LIMITS,
            "rulesetVersion": version,
        },
    }
