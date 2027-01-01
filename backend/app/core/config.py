"""Centralized typed application settings using Pydantic Settings."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = Field(default="BriefReady API", min_length=1, max_length=100)
    app_version: str = Field(default="0.1.0", min_length=1, max_length=32)
    environment: Literal["development", "test", "production"] = "development"

    api_host: str = "127.0.0.1"
    api_port: int = Field(default=8000, ge=1, le=65535)

    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    max_request_body_bytes: int = Field(default=65536, ge=1024, le=1_048_576)
    max_project_request_chars: int = Field(default=20000, ge=100, le=100_000)
    request_timeout_seconds: int = Field(default=60, ge=1, le=120)

    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    enable_docs: bool | None = None

    profiles_dir: str = "app/profiles/bundled"

    # Hosted LLM provider configuration (optional for startup/health/profiles)
    llm_provider: str | None = None
    llm_model: str | None = None
    llm_api_key: SecretStr | None = None
    llm_base_url: str | None = None
    llm_timeout_seconds: int = Field(default=25, ge=1, le=120)
    llm_max_retries: int = Field(default=1, ge=0, le=5)
    llm_max_output_tokens: int = Field(default=2048, ge=256, le=16384)
    llm_max_concurrent_requests: int = Field(default=5, ge=1, le=50)
    llm_max_rpm: int = Field(default=20, ge=1, le=1000)
    semantic_verification_enabled: bool = True

    # Analysis API protection
    analysis_rate_limit_per_minute: int = Field(default=20, ge=1, le=1000)
    trusted_proxy_headers: bool = False

    @field_validator("llm_provider", "llm_model", "llm_base_url", mode="before")
    @classmethod
    def _empty_str_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @model_validator(mode="after")
    def _validate_production_safety(self) -> "Settings":
        if self.environment == "production" and "*" in self.cors_origins:
            raise ValueError(
                "Wildcard '*' is not permitted in ALLOWED_ORIGINS when ENVIRONMENT=production."
            )
        return self

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def docs_enabled(self) -> bool:
        """Expose OpenAPI docs in development/test by default, disabled in production unless set."""
        if self.enable_docs is not None:
            return self.enable_docs
        return self.environment != "production"

    @property
    def resolved_profiles_dir(self) -> Path:
        """Resolve the bundled profiles directory relative to backend root if not absolute."""
        candidate = Path(self.profiles_dir)
        if candidate.is_absolute():
            return candidate
        backend_root = Path(__file__).resolve().parents[2]
        return (backend_root / candidate).resolve()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
