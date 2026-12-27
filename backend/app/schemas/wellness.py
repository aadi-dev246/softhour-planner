from datetime import date as dt_date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.datetime_utils import ensure_utc_aware

ALLOWED_MOOD_LEVELS = ("very_low", "low", "neutral", "good", "excellent")
MOOD_SCORE_MAP = {
    "very_low": 1,
    "low": 2,
    "neutral": 3,
    "good": 4,
    "excellent": 5,
}

ALLOWED_BREATHING_PATTERNS = (
    "box_breathing",
    "4_7_8",
    "calm_breath",
    "energizing_breath",
)


class WaterLogCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_ml: int = Field(..., ge=50, le=5000)
    date: Optional[dt_date] = None
    note: Optional[str] = Field(default=None, max_length=200)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class WaterLogUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_ml: Optional[int] = Field(default=None, ge=50, le=5000)
    note: Optional[str] = Field(default=None, max_length=200)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class WaterLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    log_date: dt_date
    amount_ml: int
    logged_at: datetime
    note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("logged_at", "created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class WaterDailyResponse(BaseModel):
    date: dt_date
    daily_goal_ml: int
    total_ml: int
    entries: list[WaterLogOut]


class WaterMigrationItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    date: dt_date
    amount_ml: int = Field(..., ge=50, le=10000)


class WaterMigrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[WaterMigrationItem] = Field(..., min_length=1, max_length=90)


class WaterMigrationResponse(BaseModel):
    migrated_dates: list[dt_date]
    already_migrated_dates: list[dt_date]
    entries_created: int


class MoodUpsertRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mood_level: Literal["very_low", "low", "neutral", "good", "excellent"]
    emotion_tags: Optional[list[str]] = Field(default=None, max_length=10)
    journal_note: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("emotion_tags")
    @classmethod
    def clean_tags(cls, value: Optional[list[str]]) -> Optional[list[str]]:
        if value is None:
            return None
        cleaned: list[str] = []
        seen: set[str] = set()
        for raw in value:
            tag = raw.strip().lower()
            if not tag:
                continue
            if len(tag) > 30:
                raise ValueError("Each emotion tag must be at most 30 characters.")
            if tag not in seen:
                seen.add(tag)
                cleaned.append(tag)
        return cleaned

    @field_validator("journal_note")
    @classmethod
    def clean_journal(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class MoodEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    log_date: dt_date
    mood_level: str
    emotion_tags: Optional[list[str]] = None
    journal_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class BreathingSessionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pattern: Literal["box_breathing", "4_7_8", "calm_breath", "energizing_breath"]
    duration_seconds: int = Field(..., ge=30, le=3600)


class BreathingSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pattern: str
    duration_seconds: int
    local_date: dt_date
    completed_at: datetime
    created_at: datetime

    @field_validator("completed_at", "created_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class BreathingHistoryResponse(BaseModel):
    total_minutes: int
    session_count: int
    sessions: list[BreathingSessionOut]


class WellnessWaterHistoryPoint(BaseModel):
    date: dt_date
    day: str
    total_ml: int


class WellnessMoodTrendPoint(BaseModel):
    date: dt_date
    day: str
    mood_level: Optional[str] = None
    mood_score: Optional[int] = None


class WellnessMindfulnessPoint(BaseModel):
    date: dt_date
    day: str
    minutes: int


class WellnessSummaryOut(BaseModel):
    date: dt_date
    timezone: str
    daily_water_goal_ml: int
    today_water_ml: int
    today_mood: Optional[MoodEntryOut] = None
    today_mindfulness_minutes: int
    water_history: list[WellnessWaterHistoryPoint]
    mood_trend: list[WellnessMoodTrendPoint]
    mindfulness_history: list[WellnessMindfulnessPoint]


class SleepLogCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bedtime_at: datetime
    wake_at: datetime
    sleep_date: Optional[dt_date] = None
    quality_rating: Optional[int] = Field(default=None, ge=1, le=5)


class SleepLogUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bedtime_at: Optional[datetime] = None
    wake_at: Optional[datetime] = None
    sleep_date: Optional[dt_date] = None
    quality_rating: Optional[int] = Field(default=None, ge=1, le=5)


class SleepLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sleep_date: dt_date
    bedtime_at: datetime
    wake_at: datetime
    duration_minutes: int
    quality_rating: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    @field_validator("bedtime_at", "wake_at", "created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class SleepTrendPoint(BaseModel):
    date: dt_date
    day: str
    duration_minutes: Optional[int] = None
    quality_rating: Optional[int] = None


class SleepHistoryResponse(BaseModel):
    start_date: dt_date
    end_date: dt_date
    logged_nights: int
    average_duration_minutes: Optional[int] = None
    average_quality_rating: Optional[float] = None
    logs: list[SleepLogOut]
    trend: list[SleepTrendPoint]


class SleepSummaryOut(BaseModel):
    date: dt_date
    days: int
    logged_nights: int
    average_duration_minutes: Optional[int] = None
    average_quality_rating: Optional[float] = None
    latest_log: Optional[SleepLogOut] = None
    trend: list[SleepTrendPoint]
