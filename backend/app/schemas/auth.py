from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.datetime_utils import ensure_utc_aware


def _validate_password_strength(value: str) -> str:
    has_letter = any(ch.isalpha() for ch in value)
    has_digit = any(ch.isdigit() for ch in value)
    if not (has_letter and has_digit):
        raise ValueError("Password must include at least one letter and one number.")
    return value


class UserPreferenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    theme: str
    week_start_day: str
    time_format: str
    timezone: str
    reduced_motion: bool
    daily_water_goal_ml: int
    preferred_currency: str = "INR"
    show_budget_on_dashboard: bool = False


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    display_name: str
    avatar_key: str
    is_active: bool
    created_at: datetime
    preferences: Optional[UserPreferenceOut] = None


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return _validate_password_strength(value)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    revoke_current_session: bool = False

    @field_validator("new_password")
    @classmethod
    def validate_new_password_strength(cls, value: str) -> str:
        return _validate_password_strength(value)


class ChangePasswordResponse(BaseModel):
    message: str
    revoked_sessions_count: int
    current_session_preserved: bool


class ActiveSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    expires_at: datetime
    last_used_at: Optional[datetime] = None
    is_current: bool

    @field_validator("created_at", "expires_at", "last_used_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc_aware(value)


class SessionListResponse(BaseModel):
    sessions: list[ActiveSessionOut]
