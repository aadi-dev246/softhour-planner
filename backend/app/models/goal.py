from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, INTEGER, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class Goal(Base):
    __tablename__ = "goals"
    __table_args__ = (
        UniqueConstraint("user_id", "id", name="uq_goals_user_id"),
        CheckConstraint(
            "manual_progress_pct <= 100",
            name="ck_goals_manual_progress_pct",
        ),
        CheckConstraint(
            "target_date IS NULL OR start_date IS NULL OR target_date >= start_date",
            name="ck_goals_date_order",
        ),
        Index("idx_goals_user_status_archived", "user_id", "status", "archived_at"),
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
    horizon: Mapped[str] = mapped_column(
        Enum("short_term", "quarterly", "yearly", "life", name="goal_horizon_enum"),
        nullable=False,
        server_default=text("'quarterly'"),
    )
    category: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    priority: Mapped[str] = mapped_column(
        Enum("low", "medium", "high", name="goal_priority_enum"),
        nullable=False,
        server_default=text("'medium'"),
    )
    status: Mapped[str] = mapped_column(
        Enum("active", "completed", name="goal_status_enum"),
        nullable=False,
        server_default=text("'active'"),
    )
    progress_mode: Mapped[str] = mapped_column(
        Enum("manual", "milestones", name="goal_progress_mode_enum"),
        nullable=False,
        server_default=text("'milestones'"),
    )
    manual_progress_pct: Mapped[int] = mapped_column(
        TINYINT(unsigned=True), nullable=False, server_default=text("0")
    )
    cover_image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    target_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    completed_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    archived_at: Mapped[Optional[datetime]] = mapped_column(DATETIME(fsp=6), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="goals")
    milestones: Mapped[list["GoalMilestone"]] = relationship(
        back_populates="goal",
        cascade="all, delete-orphan",
        overlaps="user",
    )
    vision_items: Mapped[list["VisionBoardItem"]] = relationship(
        back_populates="goal",
        passive_deletes=True,
    )
    tasks: Mapped[list["Task"]] = relationship(
        back_populates="goal",
        passive_deletes=True,
    )
    habits: Mapped[list["Habit"]] = relationship(
        back_populates="goal",
        passive_deletes=True,
    )


class GoalMilestone(Base):
    __tablename__ = "goal_milestones"
    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "goal_id"],
            ["goals.user_id", "goals.id"],
            name="fk_milestone_user_goal",
            ondelete="CASCADE",
        ),
        Index("idx_milestones_user_goal", "user_id", "goal_id", "sort_order"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    goal_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    is_completed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("0")
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DATETIME(fsp=6), nullable=True)
    sort_order: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    goal: Mapped["Goal"] = relationship(
        back_populates="milestones",
        overlaps="user",
    )


class VisionBoardItem(Base):
    __tablename__ = "vision_board_items"
    __table_args__ = (
        Index("idx_vision_user_pos", "user_id", "position"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    goal_id: Mapped[Optional[int]] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("goals.id", name="fk_vision_goal_id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    affirmation: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    theme_group: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    position: Mapped[int] = mapped_column(
        INTEGER(unsigned=True), nullable=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="vision_board_items")
    goal: Mapped[Optional["Goal"]] = relationship(back_populates="vision_items")
