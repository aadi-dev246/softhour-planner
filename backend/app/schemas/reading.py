from datetime import date, datetime
from typing import Literal, Optional
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.datetime_utils import ensure_utc_aware
from app.schemas.garden import GardenAwardSummary

BookStatus = Literal["want_to_read", "currently_reading", "completed", "paused"]
BookSort = Literal["updated_desc", "title_asc", "created_desc"]


def _validate_cover_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("cover_image_url must be a valid http:// or https:// URL.")
    return cleaned


def _clean_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class BookCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1, max_length=200)
    author: Optional[str] = Field(default=None, max_length=150)
    status: BookStatus = "want_to_read"
    total_pages: Optional[int] = Field(default=None, ge=1, le=50000)
    current_page: int = Field(default=0, ge=0, le=50000)
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    cover_image_url: Optional[str] = Field(default=None, max_length=500)
    personal_notes: Optional[str] = Field(default=None, max_length=10000)
    started_at: Optional[date] = None
    completed_at: Optional[date] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Book title cannot be empty.")
        return cleaned

    @field_validator("author", "personal_notes")
    @classmethod
    def clean_opt(cls, value: Optional[str]) -> Optional[str]:
        return _clean_optional_text(value)

    @field_validator("cover_image_url")
    @classmethod
    def validate_cover(cls, value: Optional[str]) -> Optional[str]:
        return _validate_cover_url(value)

    @model_validator(mode="after")
    def validate_pages(self) -> "BookCreate":
        if self.total_pages is not None and self.current_page > self.total_pages:
            raise ValueError("current_page cannot exceed total_pages.")
        return self


class BookUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    author: Optional[str] = Field(default=None, max_length=150)
    status: Optional[BookStatus] = None
    total_pages: Optional[int] = Field(default=None, ge=1, le=50000)
    current_page: Optional[int] = Field(default=None, ge=0, le=50000)
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    cover_image_url: Optional[str] = Field(default=None, max_length=500)
    personal_notes: Optional[str] = Field(default=None, max_length=10000)
    started_at: Optional[date] = None
    completed_at: Optional[date] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Book title cannot be empty.")
        return cleaned

    @field_validator("author", "personal_notes")
    @classmethod
    def clean_opt(cls, value: Optional[str]) -> Optional[str]:
        return _clean_optional_text(value)

    @field_validator("cover_image_url")
    @classmethod
    def validate_cover(cls, value: Optional[str]) -> Optional[str]:
        return _validate_cover_url(value)


class ReadingProgressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_page: int = Field(..., ge=0, le=50000)
    note: Optional[str] = Field(default=None, max_length=300)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        return _clean_optional_text(value)


class BookQuoteCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quote_text: str = Field(..., min_length=1, max_length=5000)
    page_number: Optional[int] = Field(default=None, ge=1, le=50000)
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("quote_text")
    @classmethod
    def clean_quote(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Quote text cannot be empty.")
        return cleaned

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        return _clean_optional_text(value)


class BookQuoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    quote_text: str
    page_number: Optional[int] = None
    note: Optional[str] = None
    created_at: datetime

    @field_validator("created_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class ReadingProgressLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    log_date: date
    previous_page: int
    new_page: int
    pages_read: int
    note: Optional[str] = None
    created_at: datetime

    @field_validator("created_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class BookOut(BaseModel):
    id: int
    title: str
    author: Optional[str] = None
    status: str
    total_pages: Optional[int] = None
    current_page: int
    progress_pct: Optional[float] = None
    rating: Optional[int] = None
    cover_image_url: Optional[str] = None
    personal_notes: Optional[str] = None
    started_at: Optional[date] = None
    completed_at: Optional[date] = None
    created_at: datetime
    updated_at: datetime
    garden_award: Optional[GardenAwardSummary] = None

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class BookDetailOut(BookOut):
    quotes: list[BookQuoteOut] = Field(default_factory=list)
    progress_logs: list[ReadingProgressLogOut] = Field(default_factory=list)


class ReadingCountsOut(BaseModel):
    want_to_read: int = 0
    currently_reading: int = 0
    completed: int = 0
    paused: int = 0


class BookListResponse(BaseModel):
    items: list[BookOut]
    total: int
    page: int
    page_size: int
    summary: ReadingCountsOut


class ReadingSummaryBookItem(BaseModel):
    id: int
    title: str
    author: Optional[str] = None
    current_page: int
    total_pages: Optional[int] = None
    progress_pct: Optional[float] = None
    started_at: Optional[date] = None


class ReadingSummaryOut(BaseModel):
    currently_reading_count: int = 0
    completed_count: int = 0
    want_to_read_count: int = 0
    paused_count: int = 0
    pages_read_this_month: int = 0
    currently_reading: list[ReadingSummaryBookItem] = Field(default_factory=list)
