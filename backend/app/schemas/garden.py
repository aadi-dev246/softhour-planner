from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.datetime_utils import ensure_utc_aware

GardenSeasonTheme = Literal["meadow", "spring", "summer", "autumn", "winter"]
GardenSlotPosition = Literal[
    "left-1",
    "left-2",
    "center",
    "right-1",
    "right-2",
    "canopy-1",
    "canopy-2",
    "sky-1",
    "sky-2",
    "foreground-1",
    "foreground-2",
]

PERMITTED_SLOT_POSITIONS = {
    "left-1",
    "left-2",
    "center",
    "right-1",
    "right-2",
    "canopy-1",
    "canopy-2",
    "sky-1",
    "sky-2",
    "foreground-1",
    "foreground-2",
}


class GardenAwardSummary(BaseModel):
    points_awarded: int = 0
    total_points: int
    tree_stage: int
    stage_name: str
    newly_unlocked_items: list[str] = Field(default_factory=list)
    newly_unlocked_achievements: list[str] = Field(default_factory=list)


class GardenItemOut(BaseModel):
    id: int
    slug: str
    name: str
    category: str
    season: str = "all"
    unlock_points: int
    description: Optional[str] = None
    asset_key: str
    is_unlocked: bool = False
    is_placed: bool = False
    slot_position: Optional[str] = None
    unlocked_at: Optional[datetime] = None
    garden_award: Optional[GardenAwardSummary] = None

    @field_validator("unlocked_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc_aware(value)


class GardenAchievementOut(BaseModel):
    id: int
    slug: str
    title: str
    description: str
    badge_icon: str
    criteria_type: str
    criteria_target: int
    bonus_points: int
    is_unlocked: bool = False
    current_progress: int = 0
    unlocked_at: Optional[datetime] = None

    @field_validator("unlocked_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc_aware(value)


class GardenPointEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source_type: str
    source_id: Optional[int] = None
    event_key: str
    points: int
    description: str
    created_at: datetime

    @field_validator("created_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class GardenOverviewOut(BaseModel):
    total_points: int
    tree_stage: int
    stage_name: str
    season_theme: GardenSeasonTheme = "meadow"
    next_stage_points: Optional[int] = None
    last_shaken_at: Optional[datetime] = None
    catalog_items: list[GardenItemOut]
    unlocked_items: list[GardenItemOut]
    achievements: list[GardenAchievementOut]
    recent_events: list[GardenPointEventOut]

    @field_validator("last_shaken_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc_aware(value)


class GardenShakeOut(BaseModel):
    message: str
    shaken_at: datetime
    tree_stage: int
    total_points: int

    @field_validator("shaken_at", mode="before")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        return ensure_utc_aware(value)


class GardenPreferencesUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    season_theme: GardenSeasonTheme


class GardenPreferencesOut(BaseModel):
    season_theme: GardenSeasonTheme


class GardenItemPlacementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_placed: bool
    slot_position: Optional[GardenSlotPosition] = None

    @model_validator(mode="after")
    def validate_slot_for_placement(self):
        if self.is_placed and self.slot_position is None:
            raise ValueError("slot_position is required when placing an item.")
        return self
