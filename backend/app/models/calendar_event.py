from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    JSON,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER, SMALLINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class CalendarEvent(Base):
    __tablename__ = "calendar_events"
    __table_args__ = (
        CheckConstraint(
            "recurrence_interval >= 1 AND recurrence_interval <= 365",
            name="ck_cal_event_rec_interval",
        ),
        CheckConstraint(
            "recurrence_count IS NULL OR recurrence_count >= 1",
            name="ck_cal_event_rec_count",
        ),
        UniqueConstraint("user_id", "id", name="uq_cal_event_user_id"),
        Index("idx_events_user_range", "user_id", "start_at", "end_at"),
        Index("idx_events_user_freq", "user_id", "recurrence_frequency"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    start_at: Mapped[datetime] = mapped_column(DATETIME(fsp=6), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DATETIME(fsp=6), nullable=False)
    all_day: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("0"))
    color_tag: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'sage'")
    )
    category: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    recurrence_frequency: Mapped[str] = mapped_column(
        Enum("none", "daily", "weekly", "monthly", "yearly", name="recurrence_frequency_enum"),
        nullable=False,
        server_default=text("'none'"),
    )
    recurrence_interval: Mapped[int] = mapped_column(
        SMALLINT(unsigned=True), nullable=False, server_default=text("1")
    )
    recurrence_days_of_week: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    recurrence_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    recurrence_count: Mapped[Optional[int]] = mapped_column(
        INTEGER(unsigned=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="calendar_events")
    exceptions: Mapped[list["CalendarEventException"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
        overlaps="user",
    )


class CalendarEventException(Base):
    __tablename__ = "calendar_event_exceptions"
    __table_args__ = (
        UniqueConstraint("event_id", "occurrence_date", name="uq_cal_exc_event_occ_date"),
        ForeignKeyConstraint(
            ["user_id", "event_id"],
            ["calendar_events.user_id", "calendar_events.id"],
            name="fk_cal_exc_user_event",
            ondelete="CASCADE",
        ),
        Index(
            "idx_cal_exc_user_override_range",
            "user_id",
            "override_start_at",
            "override_end_at",
        ),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    event_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    occurrence_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_cancelled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("0"))
    override_title: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    override_description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    override_start_at: Mapped[Optional[datetime]] = mapped_column(DATETIME(fsp=6), nullable=True)
    override_end_at: Mapped[Optional[datetime]] = mapped_column(DATETIME(fsp=6), nullable=True)
    override_all_day: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    override_color_tag: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    override_category: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    event: Mapped["CalendarEvent"] = relationship(
        back_populates="exceptions",
        overlaps="user",
    )
