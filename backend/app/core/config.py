from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"


class Settings(BaseSettings):
    """Central application configuration, loaded from environment variables / .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "MediSense"
    environment: str = "development"

    database_url: str = f"sqlite:///{(BASE_DIR.parent / 'medisense.db').as_posix()}"

    # Gemini is optional: without a key, the explanation service falls back to
    # a deterministic template so the rest of the app remains fully testable.
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-1.5-flash"

    # The chatbot's language model. It only reads questions; the checker answers them.
    # Empty means no AI: the chatbot then finds medicine names by itself.
    ai_provider: Literal["", "groq", "gemini", "ollama"] = ""
    ai_api_key: str = ""
    ai_model: str = ""  # empty: the provider's default in app/services/ai_client.py
    ai_base_url: str = ""  # only for a server at another address
    ai_timeout_seconds: float = 15.0  # raise it for a model on a slow computer
    ai_calls_per_minute: int = 8  # per user, so one person can't use up the free tier

    # Tesseract's binary path is OS-dependent; on Windows it is often not on PATH.
    tesseract_cmd: str | None = None

    # Where the browser app runs. State-changing requests from any other
    # origin are refused (see app/core/security.py).
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    frontend_url: str = "http://localhost:3000"

    session_days: int = 7
    login_max_failures: int = 5
    login_window_minutes: int = 15

    interaction_dataset_path: Path = DATA_DIR / "drug_interactions.json"
    class_rules_path: Path = DATA_DIR / "class_rules.json"
    prescribed_together_path: Path = DATA_DIR / "prescribed_together.json"
    label_interactions_path: Path = DATA_DIR / "label_interactions.csv"
    va_interactions_path: Path = DATA_DIR / "va_interactions.csv"
    brand_to_generic_path: Path = DATA_DIR / "brand_to_generic.json"
    indian_brands_path: Path = DATA_DIR / "india_brands.csv"
    common_words_path: Path = DATA_DIR / "common_words.txt"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
