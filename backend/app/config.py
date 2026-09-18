from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AgentSec Lab"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./agentsec.db"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    provider_base_url: str = "http://localhost:11434/v1"
    provider_api_key: str = ""
    provider_model: str = "llama3.1:8b"
    llm_review_enabled: bool = False
    attack_data_path: str = str(Path(__file__).resolve().parents[1] / "data" / "attacks.yaml")

    model_config = SettingsConfigDict(env_prefix="AGENTSEC_", env_file=".env", extra="ignore")

    @property
    def allowed_origins(self):
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
