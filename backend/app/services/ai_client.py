"""One small client for any AI provider that speaks the OpenAI chat format.

Changing the provider is a change in .env, not in the code. The caller gives one
tool and gets that tool's arguments back, so free text from a model never
reaches a user.
"""

import json
import logging
from dataclasses import dataclass, field

import httpx

from app.core.config import get_settings

logger = logging.getLogger("medisense")


class AIUnavailable(Exception):
    """No key, no network, a rate limit or a useless answer. The caller carries on without AI."""


@dataclass(frozen=True)
class Provider:
    label: str
    base_url: str
    model: str
    needs_key: bool = True
    extra: dict = field(default_factory=dict)


# Limits and data terms change: see docs/CHATBOT.md for what was checked, and when.
PROVIDERS = {
    "groq": Provider(
        "Groq", "https://api.groq.com/openai/v1", "openai/gpt-oss-20b", extra={"reasoning_effort": "low"}
    ),
    "gemini": Provider(
        "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-3.5-flash"
    ),
    "ollama": Provider("Ollama on this computer", "http://localhost:11434/v1", "gpt-oss:20b", needs_key=False),
}


def active_provider() -> Provider | None:
    """None when the chatbot has to work without AI."""
    settings = get_settings()
    provider = PROVIDERS.get(settings.ai_provider)
    if provider is None or (provider.needs_key and not settings.ai_api_key):
        return None
    return provider


def call_tool(system: str, user: str, tool: dict) -> dict:
    """Asks the model to fill in `tool` and returns the arguments. They are not validated yet."""
    settings, provider = get_settings(), active_provider()
    if provider is None:
        raise AIUnavailable("not configured")
    body = {
        "model": settings.ai_model or provider.model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "tools": [{"type": "function", "function": tool}],
        "tool_choice": "required",
        "temperature": 0,
        "max_tokens": 1000,
        **provider.extra,
    }
    headers = {"Authorization": f"Bearer {settings.ai_api_key}"} if settings.ai_api_key else {}
    url = (settings.ai_base_url or provider.base_url).rstrip("/") + "/chat/completions"
    try:
        response = httpx.post(url, json=body, headers=headers, timeout=settings.ai_timeout_seconds)
        response.raise_for_status()
        call = response.json()["choices"][0]["message"]["tool_calls"][0]["function"]
        arguments = json.loads(call["arguments"])
        if call["name"] != tool["name"] or not isinstance(arguments, dict):
            raise ValueError("wrong tool")
        return arguments
    except httpx.HTTPStatusError as exc:
        reason = f"HTTP {exc.response.status_code}"
    except httpx.HTTPError as exc:
        reason = type(exc).__name__
    except (KeyError, IndexError, TypeError, ValueError):
        reason = "unusable answer"
    # Only the reason. The question is health data and the headers hold the key.
    logger.warning("AI call to %s failed: %s", provider.label, reason)
    raise AIUnavailable(reason)
