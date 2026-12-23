"""Turns a verified result into plain sentences.

The AI (if configured, and if the user consented) only rewords findings that the
interaction engine already returned. It never decides whether one exists.
"""

import logging
from functools import lru_cache

from app.core.config import get_settings
from app.services.interaction_engine import CheckResult, Duplicate, Finding

logger = logging.getLogger("medisense")

NO_KNOWN = "No interaction found in our dataset; this does not guarantee safety."


def _template_line(f: Finding) -> str:
    return f"{f.drug_a.capitalize()} and {f.drug_b} have a {f.severity} interaction. {f.mechanism}"


def _duplicate_line(d: Duplicate) -> str:
    return (
        f"{' and '.join(d.medicines)} both contain {d.ingredient}. Taking them together can mean a double dose."
        if len(d.medicines) == 2
        else f"{', '.join(d.medicines)} all contain {d.ingredient}. Taking them together can mean several doses at once."
    )


@lru_cache
def _get_gemini_client():
    settings = get_settings()
    if not settings.gemini_api_key:
        return None
    import google.generativeai as genai

    genai.configure(api_key=settings.gemini_api_key)
    return genai.GenerativeModel(settings.gemini_model)


def ai_configured() -> bool:
    return bool(get_settings().gemini_api_key)


def _ai_line(f: Finding) -> str | None:
    """None when there is no key or the call fails. A report must never break because of the AI."""
    try:
        client = _get_gemini_client()
        if client is None:
            return None
        prompt = (
            "You are explaining a verified drug-drug interaction to a patient in plain, "
            "reassuring, non-alarming language (2-3 sentences, no medical jargon). "
            "Do not add any new facts beyond what is given below.\n\n"
            f"Drug A: {f.drug_a}\nDrug B: {f.drug_b}\nSeverity: {f.severity}\n"
            f"Mechanism: {f.mechanism}\nRecommendation: {f.recommendation}\n"
        )
        response = client.generate_content(prompt, request_options={"timeout": 10})
        return (response.text or "").strip() or None
    except Exception:
        logger.warning("AI explanation failed, using the template", exc_info=True)
        return None


def explain(result: CheckResult, use_ai: bool) -> tuple[list[str], str]:
    """Returns the sentences and where they came from ("ai" or "template")."""
    lines: list[str] = []
    source = "template"
    ai_ok = use_ai
    for finding in result.findings:
        line = _ai_line(finding) if ai_ok else None
        if line is None:
            ai_ok = False  # one failure is enough; don't wait for a timeout per finding
            line = _template_line(finding)
        else:
            source = "ai"
        lines.append(line)
    lines.extend(_duplicate_line(d) for d in result.duplicates)
    if not result.findings and result.no_known_pairs:
        lines.append(NO_KNOWN)
    if result.not_assessed:
        lines.append(
            f"{len({n.name for n in result.not_assessed})} medicine(s) could not be fully assessed, so this report may be incomplete."
        )
    lines.append(
        "Discuss this report with your doctor or pharmacist. For severe symptoms, seek emergency care."
    )
    return lines, source
