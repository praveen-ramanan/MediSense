from functools import lru_cache
from pathlib import Path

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

    # Tesseract's binary path is OS-dependent; on Windows it is often not on PATH.
    tesseract_cmd: str | None = None

    cors_origins: list[str] = ["http://localhost:3000"]

    interaction_dataset_path: Path = DATA_DIR / "drug_interactions.json"
    brand_to_generic_path: Path = DATA_DIR / "brand_to_generic.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()
