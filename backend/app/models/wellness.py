from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy import CheckConstraint, Date, Enum, ForeignKey, Index, JSON, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class WaterLog(Base):
    __tablename__ = "water_logs"
    __table_args__ = (
        Index("idx_water_logs_user_date", "user_id", "log_date"),
        UniqueConstraint("user_id", "migration_key", name="uq_water_migration_key"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount_ml: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    logged_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    note: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    migration_key: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="water_logs")


class MoodEntry(Base):
    __tablename__ = "mood_entries"
    __table_args__ = (
        UniqueConstraint("user_id", "log_date", name="uq_mood_entry_user_date"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    mood_level: Mapped[str] = mapped_column(
        Enum(
            "very_low",
            "low",
            "neutral",
            "good",
            "excellent",
            name="mood_level_enum",
        ),
        nullable=False,
    )
    emotion_tags: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    journal_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="mood_entries")


class BreathingSession(Base):
    __tablename__ = "breathing_sessions"
    __table_args__ = (
        Index("idx_breathing_user_date", "user_id", "local_date"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    pattern: Mapped[str] = mapped_column(String(40), nullable=False)
    duration_seconds: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    user: Mapped["User"] = relationship(back_populates="breathing_sessions")


class SleepLog(Base):
    __tablename__ = "sleep_logs"
    __table_args__ = (
        UniqueConstraint("user_id", "sleep_date", name="uq_sleep_logs_user_date"),
        Index("ix_sleep_logs_user_date", "user_id", "sleep_date"),
        CheckConstraint(
            "duration_minutes >= 1 AND duration_minutes <= 1440",
            name="ck_sleep_logs_duration_minutes",
        ),
        CheckConstraint(
            "quality_rating IS NULL OR (quality_rating >= 1 AND quality_rating <= 5)",
            name="ck_sleep_logs_quality_rating",
        ),
        CheckConstraint(
            "wake_at > bedtime_at",
            name="ck_sleep_logs_wake_after_bedtime",
        ),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    sleep_date: Mapped[date] = mapped_column(Date, nullable=False)
    bedtime_at: Mapped[datetime] = mapped_column(DATETIME(fsp=6), nullable=False)
    wake_at: Mapped[datetime] = mapped_column(DATETIME(fsp=6), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(INTEGER(unsigned=True), nullable=False)
    quality_rating: Mapped[Optional[int]] = mapped_column(TINYINT(unsigned=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="sleep_logs")
