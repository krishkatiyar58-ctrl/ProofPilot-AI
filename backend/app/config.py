"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

ExtractionMode = Literal["gemini", "mock", "auto"]


class Settings(BaseSettings):
    """Runtime settings for ProofPilot AI.

    Values are read from environment variables and optionally `backend/.env`.
    API keys stay strictly on the backend and are never exposed to the frontend.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ProofPilot AI"
    app_version: str = "0.1.0"
    environment: str = "development"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    extraction_mode: ExtractionMode = "auto"

    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    request_timeout_seconds: int = 30

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated ALLOWED_ORIGINS into a clean list (no trailing slashes)."""
        origins = [origin.strip().rstrip("/") for origin in self.allowed_origins.split(",")]
        return [origin for origin in origins if origin]

    @property
    def active_extraction_mode(self) -> Literal["gemini", "mock"]:
        """Resolve 'auto' to the concrete extraction mode."""
        if self.extraction_mode == "gemini":
            return "gemini"
        if self.extraction_mode == "mock":
            return "mock"
        return "gemini" if self.gemini_api_key.strip() else "mock"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
