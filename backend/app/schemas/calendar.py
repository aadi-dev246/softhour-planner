from datetime import date, datetime, time
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.datetime_utils import ensure_utc_aware

RecurrenceFrequency = Literal["none", "daily", "weekly", "monthly", "yearly"]
RecurrenceScope = Literal["this_occurrence", "all_events"]


def _validate_days_of_week(days: Optional[list[int]]) -> Optional[list[int]]:
    if days is None:
        return None
    cleaned: list[int] = []
    seen: set[int] = set()
    for d in days:
        if d < 0 or d > 6:
            raise ValueError("Weekday values must be integers between 0 (Monday) and 6 (Sunday).")
        if d in seen:
            raise ValueError("Weekday values must be unique.")
        seen.add(d)
        cleaned.append(d)
    return sorted(cleaned)


class CalendarEventCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    start_at: datetime
    end_at: datetime
    all_day: bool = False
    color_tag: str = Field(default="sage", min_length=1, max_length=20)
    category: Optional[str] = Field(default=None, max_length=50)
    recurrence_frequency: RecurrenceFrequency = "none"
    recurrence_interval: int = Field(default=1, ge=1, le=365)
    recurrence_days_of_week: Optional[list[int]] = None
    recurrence_end_date: Optional[date] = None
    recurrence_count: Optional[int] = Field(default=None, ge=1, le=1000)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Event title cannot be empty.")
        return cleaned

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("recurrence_days_of_week")
    @classmethod
    def validate_days(cls, value: Optional[list[int]]) -> Optional[list[int]]:
        return _validate_days_of_week(value)

    @model_validator(mode="after")
    def validate_recurrence_combination(self) -> "CalendarEventCreate":
        if self.recurrence_frequency == "none":
            if (
                self.recurrence_interval != 1
                or self.recurrence_days_of_week
                or self.recurrence_end_date is not None
                or self.recurrence_count is not None
            ):
                raise ValueError(
                    "Non-recurring events cannot specify recurrence interval, weekdays, end date, or count."
                )
        elif self.recurrence_frequency != "weekly" and self.recurrence_days_of_week:
            raise ValueError("recurrence_days_of_week is only valid for weekly recurrence.")
        return self


class CalendarEventUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    all_day: Optional[bool] = None
    color_tag: Optional[str] = Field(default=None, min_length=1, max_length=20)
    category: Optional[str] = Field(default=None, max_length=50)
    recurrence_frequency: Optional[RecurrenceFrequency] = None
    recurrence_interval: Optional[int] = Field(default=None, ge=1, le=365)
    recurrence_days_of_week: Optional[list[int]] = None
    recurrence_end_date: Optional[date] = None
    recurrence_count: Optional[int] = Field(default=None, ge=1, le=1000)
    scope: Optional[RecurrenceScope] = None
    occurrence_date: Optional[date] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Event title cannot be empty.")
        return cleaned

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("recurrence_days_of_week")
    @classmethod
    def validate_days(cls, value: Optional[list[int]]) -> Optional[list[int]]:
        return _validate_days_of_week(value)


class CalendarEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    start_at: datetime
    end_at: datetime
    all_day: bool
    color_tag: str
    category: Optional[str] = None
    recurrence_frequency: str = "none"
    recurrence_interval: int = 1
    recurrence_days_of_week: Optional[list[int]] = None
    recurrence_end_date: Optional[date] = None
    recurrence_count: Optional[int] = None
    is_recurring: bool = False
    occurrence_date: Optional[date] = None
    is_exception: bool = False
    created_at: datetime
    updated_at: datetime

    @field_validator("start_at", "end_at", "created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class DueTaskSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    status: str
    priority: str
    due_date: date
    due_time: Optional[time] = None
    category: Optional[str] = None


class CalendarRangeResponse(BaseModel):
    events: list[CalendarEventOut]
    due_tasks: list[DueTaskSummary] = []
