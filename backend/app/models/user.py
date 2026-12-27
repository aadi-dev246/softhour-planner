from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, Enum, ForeignKey, String, text
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    avatar_key: Mapped[str] = mapped_column(
        String(50), nullable=False, server_default=text("'sprout'")
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("1"))
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    preferences: Mapped[Optional["UserPreference"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    garden_profile: Mapped[Optional["GardenProfile"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    habits: Mapped[list["Habit"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    tasks: Mapped[list["Task"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    calendar_events: Mapped[list["CalendarEvent"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    refresh_sessions: Mapped[list["RefreshSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    water_logs: Mapped[list["WaterLog"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    mood_entries: Mapped[list["MoodEntry"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    breathing_sessions: Mapped[list["BreathingSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    sleep_logs: Mapped[list["SleepLog"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    budget_categories: Mapped[list["BudgetCategory"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    budget_transactions: Mapped[list["BudgetTransaction"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    monthly_budgets: Mapped[list["MonthlyBudget"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    savings_goals: Mapped[list["SavingsGoal"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    books: Mapped[list["Book"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    goals: Mapped[list["Goal"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    vision_board_items: Mapped[list["VisionBoardItem"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserPreference(Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    theme: Mapped[str] = mapped_column(
        Enum("light", "dark", name="theme_enum"),
        nullable=False,
        server_default=text("'light'"),
    )
    week_start_day: Mapped[str] = mapped_column(
        Enum("monday", "sunday", name="week_start_day_enum"),
        nullable=False,
        server_default=text("'monday'"),
    )
    time_format: Mapped[str] = mapped_column(
        Enum("12h", "24h", name="time_format_enum"),
        nullable=False,
        server_default=text("'12h'"),
    )
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, server_default=text("'UTC'")
    )
    reduced_motion: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("0")
    )
    daily_water_goal_ml: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("2000")
    )
    preferred_currency: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    show_budget_on_dashboard: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("0")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="preferences")
