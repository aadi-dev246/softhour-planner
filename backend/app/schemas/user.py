import re
from typing import Literal, Optional
from zoneinfo import available_timezones

from pydantic import BaseModel, ConfigDict, Field, field_validator

_AVATAR_KEY_RE = re.compile(r"^[a-z0-9_-]{2,50}$")
_VALID_TIMEZONES = available_timezones() | {"UTC"}


class UserProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    avatar_key: Optional[str] = Field(default=None, min_length=2, max_length=50)

    @field_validator("display_name")
    @classmethod
    def clean_display_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Display name must be at least 2 characters.")
        return cleaned

    @field_validator("avatar_key")
    @classmethod
    def validate_avatar_key(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not _AVATAR_KEY_RE.match(cleaned):
            raise ValueError(
                "Avatar key must be 2-50 lowercase alphanumeric, '_' or '-' characters."
            )
        return cleaned


class UserPreferencesUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    theme: Optional[Literal["light", "dark"]] = None
    week_start_day: Optional[Literal["monday", "sunday"]] = None
    time_format: Optional[Literal["12h", "24h"]] = None
    timezone: Optional[str] = Field(default=None, min_length=1, max_length=64)
    reduced_motion: Optional[bool] = None
    daily_water_goal_ml: Optional[int] = Field(default=None, ge=250, le=10000)
    preferred_currency: Optional[Literal["INR", "USD", "EUR", "GBP"]] = None
    show_budget_on_dashboard: Optional[bool] = None

    @field_validator("timezone")
    @classmethod
    def validate_iana_timezone(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if cleaned not in _VALID_TIMEZONES:
            raise ValueError("Invalid IANA timezone identifier.")
        return cleaned
