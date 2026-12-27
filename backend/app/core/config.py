import secrets
from functools import lru_cache
from typing import List, Optional

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_PLACEHOLDER_SECRET = "replace-with-a-strong-32-plus-character-random-secret"
_DEV_PLACEHOLDER_DB_MARKERS = ("your_password", "root:password@")


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    APP_NAME: str = "Softhour Planner API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = Field(
        default="mysql+pymysql://root:password@127.0.0.1:3306/softhour_planner?charset=utf8mb4",
        description="SQLAlchemy database connection URL.",
    )

    JWT_SECRET_KEY: str = Field(
        default="",
        description="Cryptographic secret key used to sign JWTs.",
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    COOKIE_DOMAIN: Optional[str] = None

    CORS_ORIGINS: List[str] = Field(
        default=["http://localhost:5173", "http://127.0.0.1:5173"],
        description="Explicitly allowed CORS origins for credentialed requests.",
    )
    TRUSTED_PROXY_IPS: str = Field(
        default="127.0.0.1",
        description="Comma-separated trusted reverse-proxy IPs/CIDRs for forwarded headers.",
    )
    RATE_LIMIT_ENABLED: bool = True
    LOGIN_RATE_LIMIT_MAX_REQUESTS: int = 10
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 60
    REGISTER_RATE_LIMIT_MAX_REQUESTS: int = 5
    REGISTER_RATE_LIMIT_WINDOW_SECONDS: int = 60

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if value.startswith("["):
                import json

                return json.loads(value)
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("CORS_ORIGINS")
    @classmethod
    def reject_wildcard_origin(cls, value: List[str]) -> List[str]:
        if "*" in value:
            raise ValueError("Wildcard '*' CORS origin is not allowed with credentials.")
        return value

    @field_validator("COOKIE_SAMESITE")
    @classmethod
    def validate_samesite(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE must be 'lax', 'strict', or 'none'.")
        return normalized

    @field_validator("COOKIE_DOMAIN", mode="before")
    @classmethod
    def empty_domain_to_none(cls, value):
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        is_prod = self.ENVIRONMENT.strip().lower() == "production"
        key = (self.JWT_SECRET_KEY or "").strip()

        if is_prod:
            if self.DEBUG:
                raise ValueError("DEBUG must be false in production.")
            if not self.COOKIE_SECURE:
                raise ValueError("COOKIE_SECURE must be true in production.")
            if not key or key == _DEV_PLACEHOLDER_SECRET or len(key) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be set to a strong secret (>= 32 chars) in production."
                )
            if not self.CORS_ORIGINS:
                raise ValueError("CORS_ORIGINS must include at least one explicit HTTPS origin in production.")
            for origin in self.CORS_ORIGINS:
                if not origin.startswith("https://"):
                    raise ValueError("Production CORS_ORIGINS entries must use https://.")
            db_url = (self.DATABASE_URL or "").strip()
            if not db_url or any(marker in db_url for marker in _DEV_PLACEHOLDER_DB_MARKERS):
                raise ValueError("DATABASE_URL must use non-placeholder production credentials.")
        else:
            if not key or key == _DEV_PLACEHOLDER_SECRET:
                self.JWT_SECRET_KEY = secrets.token_urlsafe(48)
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()


settings = get_settings()
