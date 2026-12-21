from functools import lru_cache

from app.core.config import get_settings
from app.schemas.schemas import InteractionResult

SEVERITY_LABEL = {
    "major": "high-risk",
    "moderate": "moderate-risk",
    "minor": "low-risk",
}


def _fallback_explanation(interaction: InteractionResult) -> str:
    """Deterministic, template-based explanation used when no Gemini API key is
    configured. Keeps the app fully functional and testable without external
    credentials.
    """
    label = SEVERITY_LABEL.get(interaction.severity, interaction.severity)
    return (
        f"{interaction.drug_a.title()} and {interaction.drug_b.title()} have a known "
        f"{label} interaction. {interaction.mechanism} {interaction.recommendation}"
    )


@lru_cache
def _get_gemini_client():
    settings = get_settings()
    if not settings.gemini_api_key:
        return None
    import google.generativeai as genai

    genai.configure(api_key=settings.gemini_api_key)
    return genai.GenerativeModel(settings.gemini_model)


def explain_interaction(interaction: InteractionResult) -> str:
    """Turn a verified, deterministic interaction record into a plain-language
    explanation. The LLM (if configured) is only ever given already-verified
    facts from the interaction engine — it explains, it does not decide
    whether an interaction exists.
    """
    client = _get_gemini_client()
    if client is None:
        return _fallback_explanation(interaction)

    prompt = (
        "You are explaining a verified drug-drug interaction to a patient in plain, "
        "reassuring, non-alarming language (2-3 sentences, no medical jargon). "
        "Do not add any new facts beyond what is given below.\n\n"
        f"Drug A: {interaction.drug_a}\n"
        f"Drug B: {interaction.drug_b}\n"
        f"Severity: {interaction.severity}\n"
        f"Mechanism: {interaction.mechanism}\n"
        f"Recommendation: {interaction.recommendation}\n"
    )
    try:
        response = client.generate_content(prompt)
        text = (response.text or "").strip()
        return text or _fallback_explanation(interaction)
    except Exception:
        # Network/API failures must never break the report — degrade to the
        # deterministic template instead of surfacing a 500 to the user.
        return _fallback_explanation(interaction)


def explain_interactions(interactions: list[InteractionResult]) -> list[InteractionResult]:
    for interaction in interactions:
        interaction.explanation = explain_interaction(interaction)
    return interactions
