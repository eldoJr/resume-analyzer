"""Application settings, loaded from environment variables or a .env file."""
from __future__ import annotations

from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    cors_origins: str = "http://localhost:5173"
    max_upload_mb: int = 5
    # NVIDIA NIM (OpenAI-compatible chat completions). Leave the key empty to turn AI features off.
    nvidia_api_key: str = ""
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_model: str = "nvidia/nemotron-3.5-lightning-30b-a3b"
    # Reasoning models spend the token budget on hidden thinking and can return an empty answer. Drafting does not need it.
    nvidia_disable_thinking: bool = True
    llm_timeout_seconds: float = 60.0
    llm_max_tokens: int = 900
    # Per client address, per 10 minutes, across all AI endpoints.
    ai_rate_limit: int = 20

    # Accounts. The database file is created on first start. Set COOKIE_SECURE=true behind HTTPS.
    database_path: str = "data/resumeiq.db"
    cookie_secure: bool = False
    session_days: int = 14
    # Failed or repeated sign-in attempts per client address and email, per 10 minutes.
    auth_rate_limit: int = 10
    max_reports_per_user: int = 200
    # Email. With no SMTP host, links are printed to the server log instead of sent (development only).
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    mail_from: str = "ResumeIQ <no-reply@localhost>"
    # Base URL of the website, used to build links in emails.
    public_url: str = "http://localhost:5173"
    verify_token_hours: int = 24
    reset_token_minutes: int = 60

    @property
    def mail_enabled(self) -> bool:
        return bool(self.smtp_host.strip())

    @property
    def db_file(self) -> Path:
        path = Path(self.database_path)
        return path if path.is_absolute() else Path(__file__).resolve().parent / path

    @property
    def ai_enabled(self) -> bool:
        return bool(self.nvidia_api_key.strip())

    @property
    def origins(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


settings = Settings()
