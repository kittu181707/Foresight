"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for Market Mirror backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Market Mirror API"
    primary_provider: str = "gemini"
    fallback_provider: str = "groq"

    aws_bearer_token_bedrock: str = ""
    aws_region: str = "us-east-1"
    bedrock_primary_model: str = "us.anthropic.claude-sonnet-4-20250514-v1:0"
    bedrock_fast_model: str = "us.anthropic.claude-haiku-4-5-20251001-v1:0"

    gemini_api_key: str = ""
    groq_api_key: str = ""

    gemini_primary_model: str = "gemini-3.5-flash-lite"
    gemini_fast_model: str = "gemini-3.5-flash-lite"
    gemini_embed_model: str = "gemini-embedding-001"

    groq_primary_model: str = "openai/gpt-oss-120b"
    groq_fast_model: str = "qwen/qwen3.8-27b"

    openai_compat_base_url: str = ""
    openai_compat_api_key: str = ""
    openai_compat_primary_model: str = "gpt-4o-mini"
    openai_compat_fast_model: str = "gpt-4o-mini"

    bedrock_rpm_limit: int = 60
    gemini_rpm_limit: int = 12
    groq_rpm_limit: int = 25
    openai_compat_rpm_limit: int = 20

    database_path: str = str(Path(__file__).resolve().parent.parent / "data" / "market_mirror.db")
    cache_ttl_seconds: int = 86400

    otel_service_name: str = "market-mirror-api"
    otel_export_console: bool = False

    trust_proxy_headers: bool = False
    trusted_proxy_hops: int = 1
    min_effect_points: float = 3.0
    skeptic_llm_polarization_threshold: float = 0.65

    cors_origins: str = "https://market-mirror-ai.vercel.app,http://localhost:5173,http://127.0.0.1:5173"


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
