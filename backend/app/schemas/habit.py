from datetime import date as dt_date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.datetime_utils import ensure_utc_aware
from app.schemas.garden import GardenAwardSummary


class HabitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    frequency_type: Literal["daily", "weekdays", "weekends", "custom"] = "daily"
    custom_days: Optional[list[int]] = None
    target_per_day: int = Field(default=1, ge=1, le=20)
    icon: str = Field(default="leaf", min_length=1, max_length=40)
    color: str = Field(default="sage", min_length=1, max_length=20)
    goal_id: Optional[int] = Field(default=None, ge=1)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Habit title cannot be empty.")
        return cleaned

    @model_validator(mode="after")
    def validate_custom_schedule(self) -> "HabitCreate":
        if self.frequency_type == "custom":
            if not self.custom_days:
                raise ValueError("custom_days is required when frequency_type is 'custom'.")
            if any(d < 1 or d > 7 for d in self.custom_days):
                raise ValueError("custom_days values must be between 1 (Mon) and 7 (Sun).")
            self.custom_days = sorted(set(self.custom_days))
        else:
            self.custom_days = None
        return self


class HabitUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    frequency_type: Optional[Literal["daily", "weekdays", "weekends", "custom"]] = None
    custom_days: Optional[list[int]] = None
    target_per_day: Optional[int] = Field(default=None, ge=1, le=20)
    icon: Optional[str] = Field(default=None, min_length=1, max_length=40)
    color: Optional[str] = Field(default=None, min_length=1, max_length=20)
    goal_id: Optional[int] = Field(default=None, ge=1)
    is_archived: Optional[bool] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Habit title cannot be empty.")
        return cleaned

    @field_validator("custom_days")
    @classmethod
    def validate_custom_days(cls, value: Optional[list[int]]) -> Optional[list[int]]:
        if value is None:
            return None
        if any(d < 1 or d > 7 for d in value):
            raise ValueError("custom_days values must be between 1 (Mon) and 7 (Sun).")
        return sorted(set(value))


class HabitLogUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")

    date: Optional[dt_date] = None
    completed_count: Optional[int] = Field(default=None, ge=0, le=20)
    is_completed: Optional[bool] = None

    @model_validator(mode="after")
    def require_explicit_state(self) -> "HabitLogUpsert":
        if self.completed_count is None and self.is_completed is None:
            raise ValueError("Either completed_count or is_completed must be provided.")
        return self


class HabitLogResult(BaseModel):
    habit_id: int
    date: dt_date
    completed_count: int
    target_per_day: int
    is_completed: bool
    newly_completed: bool
    reward_event_key: Optional[str] = None
    garden_award: Optional[GardenAwardSummary] = None


class HabitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    goal_id: Optional[int] = None
    title: str
    description: Optional[str] = None
    frequency_type: str
    custom_days: Optional[list[int]] = None
    target_per_day: int
    icon: str
    color: str
    is_archived: bool
    created_at: datetime
    updated_at: datetime
    completed_on_date: bool = False
    completed_count_on_date: int = 0
    last_7_days: list[bool] = Field(default_factory=list)
    total_completions: int = 0

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)
