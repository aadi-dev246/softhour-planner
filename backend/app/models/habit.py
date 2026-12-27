from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy import Boolean, Date, Enum, ForeignKey, Index, JSON, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class Habit(Base):
    __tablename__ = "habits"
    __table_args__ = (
        Index("idx_habits_user_goal", "user_id", "goal_id"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    goal_id: Mapped[Optional[int]] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("goals.id", name="fk_habits_goal_id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    frequency_type: Mapped[str] = mapped_column(
        Enum("daily", "weekdays", "weekends", "custom", name="habit_frequency_enum"),
        nullable=False,
        server_default=text("'daily'"),
    )
    custom_days: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    target_per_day: Mapped[int] = mapped_column(
        TINYINT(unsigned=True), nullable=False, server_default=text("1")
    )
    icon: Mapped[str] = mapped_column(
        String(40), nullable=False, server_default=text("'leaf'")
    )
    color: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'sage'")
    )
    is_archived: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="habits")
    goal: Mapped[Optional["Goal"]] = relationship(back_populates="habits")
    logs: Mapped[list["HabitLog"]] = relationship(
        back_populates="habit", cascade="all, delete-orphan"
    )


class HabitLog(Base):
    __tablename__ = "habit_logs"
    __table_args__ = (
        UniqueConstraint("habit_id", "log_date", name="uq_habit_log_date"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    habit_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("habits.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    completed_count: Mapped[int] = mapped_column(
        TINYINT(unsigned=True), nullable=False, server_default=text("1")
    )
    is_completed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("1")
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    habit: Mapped["Habit"] = relationship(back_populates="logs")
