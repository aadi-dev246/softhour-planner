from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, Enum, ForeignKey, String, UniqueConstraint, text
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


GARDEN_SEASON_THEMES = ("meadow", "spring", "summer", "autumn", "winter")
GARDEN_ITEM_SEASONS = ("all", "spring", "summer", "autumn", "winter")


class GardenProfile(Base):
    __tablename__ = "garden_profiles"
    __table_args__ = (
        CheckConstraint(
            "season_theme IN ('meadow', 'spring', 'summer', 'autumn', 'winter')",
            name="ck_garden_profiles_season_theme",
        ),
        Base.__table_args__,
    )

    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    total_points: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )
    tree_stage: Mapped[int] = mapped_column(
        TINYINT(unsigned=True), nullable=False, server_default=text("1")
    )
    season_theme: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'meadow'"), default="meadow"
    )
    last_shaken_at: Mapped[Optional[datetime]] = mapped_column(DATETIME(fsp=6), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="garden_profile")


class GardenPointEvent(Base):
    __tablename__ = "garden_point_events"
    __table_args__ = (
        UniqueConstraint("user_id", "event_key", name="uq_garden_event_key"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    source_type: Mapped[str] = mapped_column(
        Enum(
            "task",
            "habit",
            "calendar",
            "wellness",
            "reading",
            "goal",
            "achievement",
            name="garden_source_type_enum",
        ),
        nullable=False,
    )
    source_id: Mapped[Optional[int]] = mapped_column(BIGINT(unsigned=True), nullable=True)
    event_key: Mapped[str] = mapped_column(String(100), nullable=False)
    points: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    description: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )


class GardenItemCatalog(Base):
    __tablename__ = "garden_items_catalog"
    __table_args__ = (
        CheckConstraint(
            "season IN ('all', 'spring', 'summer', 'autumn', 'winter')",
            name="ck_garden_items_season",
        ),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    category: Mapped[str] = mapped_column(
        Enum("seed", "flower", "decoration", name="garden_item_category_enum"),
        nullable=False,
    )
    season: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'all'"), default="all"
    )
    unlock_points: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    asset_key: Mapped[str] = mapped_column(String(80), nullable=False)

    user_items: Mapped[list["UserGardenItem"]] = relationship(
        back_populates="item", cascade="all, delete-orphan"
    )


class UserGardenItem(Base):
    __tablename__ = "user_garden_items"
    __table_args__ = (
        UniqueConstraint("user_id", "item_id", name="uq_user_garden_item"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    item_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("garden_items_catalog.id", ondelete="CASCADE"),
        nullable=False,
    )
    is_placed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("0")
    )
    slot_position: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    unlocked_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    item: Mapped["GardenItemCatalog"] = relationship(back_populates="user_items")


class AchievementCatalog(Base):
    __tablename__ = "achievements_catalog"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    badge_icon: Mapped[str] = mapped_column(String(50), nullable=False)
    criteria_type: Mapped[str] = mapped_column(String(50), nullable=False)
    criteria_target: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("1")
    )
    bonus_points: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )

    user_achievements: Mapped[list["UserAchievement"]] = relationship(
        back_populates="achievement", cascade="all, delete-orphan"
    )


class UserAchievement(Base):
    __tablename__ = "user_achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "achievement_id", name="uq_user_achievement"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    achievement_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("achievements_catalog.id", ondelete="CASCADE"),
        nullable=False,
    )
    unlocked_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    achievement: Mapped["AchievementCatalog"] = relationship(back_populates="user_achievements")
