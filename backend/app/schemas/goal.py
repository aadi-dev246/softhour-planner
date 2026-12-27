from datetime import date, datetime
from typing import Literal, Optional
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.datetime_utils import ensure_utc_aware
from app.schemas.garden import GardenAwardSummary

GoalHorizon = Literal["short_term", "quarterly", "yearly", "life"]
GoalPriority = Literal["low", "medium", "high"]
GoalProgressMode = Literal["manual", "milestones"]
GoalStatus = Literal["active", "completed"]
GoalSort = Literal[
    "updated_desc",
    "created_desc",
    "target_date_asc",
    "priority_desc",
    "progress_desc",
    "title_asc",
]
VisionBoardSort = Literal["position_asc", "created_desc", "title_asc"]


def _validate_http_url(value: Optional[str], *, required: bool = False) -> Optional[str]:
    if value is None:
        if required:
            raise ValueError("Image URL is required.")
        return None
    trimmed = value.strip()
    if not trimmed:
        if required:
            raise ValueError("Image URL cannot be blank.")
        return None
    if len(trimmed) > 500:
        raise ValueError("URL cannot exceed 500 characters.")
    if any(ch.isspace() for ch in trimmed):
        raise ValueError("URL cannot contain whitespace.")
    parsed = urlsplit(trimmed)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("URL must be a valid http or https URL.")
    return trimmed


def _strip_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    trimmed = value.strip()
    return trimmed if trimmed else None


class GoalCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    category: Optional[str] = Field(default=None, max_length=60)
    horizon: GoalHorizon = "quarterly"
    priority: GoalPriority = "medium"
    progress_mode: GoalProgressMode = "milestones"
    manual_progress_pct: int = Field(default=0, ge=0, le=100)
    status: GoalStatus = "active"
    start_date: Optional[date] = None
    target_date: Optional[date] = None
    cover_image_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Goal title cannot be blank.")
        return trimmed

    @field_validator("description", "category")
    @classmethod
    def normalize_optional_text(cls, value: Optional[str]) -> Optional[str]:
        return _strip_optional_text(value)

    @field_validator("cover_image_url")
    @classmethod
    def validate_cover_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_http_url(value, required=False)

    @model_validator(mode="after")
    def validate_date_order(self):
        if self.start_date is not None and self.target_date is not None:
            if self.target_date < self.start_date:
                raise ValueError("target_date cannot be earlier than start_date.")
        return self


class GoalUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    category: Optional[str] = Field(default=None, max_length=60)
    horizon: Optional[GoalHorizon] = None
    priority: Optional[GoalPriority] = None
    progress_mode: Optional[GoalProgressMode] = None
    manual_progress_pct: Optional[int] = Field(default=None, ge=0, le=100)
    status: Optional[GoalStatus] = None
    start_date: Optional[date] = None
    target_date: Optional[date] = None
    cover_image_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Goal title cannot be blank.")
        return trimmed

    @field_validator("description", "category")
    @classmethod
    def normalize_optional_text(cls, value: Optional[str]) -> Optional[str]:
        return _strip_optional_text(value)

    @field_validator("cover_image_url")
    @classmethod
    def validate_cover_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_http_url(value, required=False)

    @model_validator(mode="after")
    def validate_date_order(self):
        if self.start_date is not None and self.target_date is not None:
            if self.target_date < self.start_date:
                raise ValueError("target_date cannot be earlier than start_date.")
        return self


class GoalMilestoneCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    due_date: Optional[date] = None
    sort_order: Optional[int] = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Milestone title cannot be blank.")
        return trimmed


class GoalMilestoneUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    due_date: Optional[date] = None
    is_completed: Optional[bool] = None
    sort_order: Optional[int] = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Milestone title cannot be blank.")
        return trimmed


class MilestoneReorderRequest(BaseModel):
    milestone_ids: list[int] = Field(..., min_length=1)

    @field_validator("milestone_ids")
    @classmethod
    def validate_unique_ids(cls, values: list[int]) -> list[int]:
        if any(item <= 0 for item in values):
            raise ValueError("Milestone IDs must be positive integers.")
        if len(set(values)) != len(values):
            raise ValueError("Milestone IDs must be unique.")
        return values


class GoalMilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    goal_id: int
    title: str
    due_date: Optional[date] = None
    is_completed: bool
    completed_at: Optional[datetime] = None
    sort_order: int
    created_at: datetime
    updated_at: datetime

    @field_validator("completed_at", "created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        if value is None:
            return None
        return ensure_utc_aware(value)


class LinkedTaskSummaryOut(BaseModel):
    id: int
    title: str
    status: str
    priority: str
    due_date: Optional[date] = None


class LinkedHabitSummaryOut(BaseModel):
    id: int
    title: str
    frequency_type: str
    color: str
    is_archived: bool


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    horizon: GoalHorizon
    priority: GoalPriority
    progress_mode: GoalProgressMode
    manual_progress_pct: int
    progress_pct: int
    status: GoalStatus
    start_date: Optional[date] = None
    target_date: Optional[date] = None
    cover_image_url: Optional[str] = None
    completed_at: Optional[date] = None
    archived_at: Optional[datetime] = None
    is_archived: bool = False
    milestones_total: int = 0
    milestones_completed: int = 0
    linked_tasks_count: int = 0
    linked_habits_count: int = 0
    created_at: datetime
    updated_at: datetime
    garden_award: Optional[GardenAwardSummary] = None

    @field_validator("archived_at", "created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        if value is None:
            return None
        return ensure_utc_aware(value)


class GoalDetailOut(GoalOut):
    milestones: list[GoalMilestoneOut] = Field(default_factory=list)
    linked_tasks: list[LinkedTaskSummaryOut] = Field(default_factory=list)
    linked_habits: list[LinkedHabitSummaryOut] = Field(default_factory=list)


class GoalListResponse(BaseModel):
    items: list[GoalOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class VisionBoardItemCreate(BaseModel):
    goal_id: Optional[int] = Field(default=None, ge=1)
    title: str = Field(..., min_length=1, max_length=160)
    affirmation: Optional[str] = Field(default=None, max_length=500)
    image_url: Optional[str] = Field(default=None, max_length=500)
    theme_group: Optional[str] = Field(default=None, max_length=60)
    position: Optional[int] = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Vision board item title cannot be blank.")
        return trimmed

    @field_validator("affirmation", "theme_group")
    @classmethod
    def normalize_optional_text(cls, value: Optional[str]) -> Optional[str]:
        return _strip_optional_text(value)

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_http_url(value, required=False)


class VisionBoardItemUpdate(BaseModel):
    goal_id: Optional[int] = Field(default=None, ge=1)
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    affirmation: Optional[str] = Field(default=None, max_length=500)
    image_url: Optional[str] = Field(default=None, max_length=500)
    theme_group: Optional[str] = Field(default=None, max_length=60)
    position: Optional[int] = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Vision board item title cannot be blank.")
        return trimmed

    @field_validator("affirmation", "theme_group")
    @classmethod
    def normalize_optional_text(cls, value: Optional[str]) -> Optional[str]:
        return _strip_optional_text(value)

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_http_url(value, required=False)


class VisionBoardReorderRequest(BaseModel):
    item_ids: list[int] = Field(..., min_length=1)

    @field_validator("item_ids")
    @classmethod
    def validate_unique_ids(cls, values: list[int]) -> list[int]:
        if any(item <= 0 for item in values):
            raise ValueError("Vision board item IDs must be positive integers.")
        if len(set(values)) != len(values):
            raise ValueError("Vision board item IDs must be unique.")
        return values


class VisionBoardItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    goal_id: Optional[int] = None
    goal_title: Optional[str] = None
    title: str
    affirmation: Optional[str] = None
    image_url: Optional[str] = None
    theme_group: Optional[str] = None
    position: int
    created_at: datetime
    updated_at: datetime

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        if value is None:
            return None
        return ensure_utc_aware(value)


class VisionBoardListResponse(BaseModel):
    items: list[VisionBoardItemOut]
    total: int


class GoalSummaryPreviewOut(BaseModel):
    id: int
    title: str
    progress_pct: int
    target_date: Optional[date] = None
    horizon: GoalHorizon


class GoalsSummaryOut(BaseModel):
    total_goals: int
    active_goals: int
    completed_goals: int
    archived_goals: int
    vision_board_items: int
    average_active_progress_pct: int
    next_target_goal: Optional[GoalSummaryPreviewOut] = None
