from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, field_validator

from app.core.datetime_utils import ensure_utc_aware


class SearchTaskItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    status: str
    due_date: Optional[date] = None


class SearchHabitItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    frequency_type: str


class SearchCalendarEventItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    start_at: datetime

    @field_validator("start_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class SearchBookItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    author: Optional[str] = None
    status: str


class SearchGoalItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    status: str


class SearchVisionBoardItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    theme_group: Optional[str] = None


class SearchGroupedResults(BaseModel):
    tasks: list[SearchTaskItem]
    habits: list[SearchHabitItem]
    calendar_events: list[SearchCalendarEventItem]
    reading_books: list[SearchBookItem]
    goals: list[SearchGoalItem]
    vision_board_items: list[SearchVisionBoardItem]


class UnifiedSearchResponse(BaseModel):
    query: str
    results: SearchGroupedResults
    total: int
