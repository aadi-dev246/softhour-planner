from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DECIMAL,
    Enum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, DATETIME, SMALLINT, TINYINT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base


class BudgetCategory(Base):
    __tablename__ = "budget_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "type", "name", name="uq_budget_cat_user_type_name"),
        UniqueConstraint("user_id", "id", name="uq_budget_cat_user_id"),
        Index("idx_budget_cat_user_type", "user_id", "type"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    type: Mapped[str] = mapped_column(
        Enum("income", "expense", name="budget_category_type_enum"),
        nullable=False,
    )
    icon: Mapped[str] = mapped_column(String(40), nullable=False, server_default=text("'tag'"))
    color: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'#6D8B74'")
    )
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("0"))
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="budget_categories")


class BudgetTransaction(Base):
    __tablename__ = "budget_transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_budget_tx_positive_amount"),
        UniqueConstraint("user_id", "id", name="uq_budget_tx_user_id"),
        UniqueConstraint("user_id", "client_request_id", name="uq_budget_tx_client_req"),
        ForeignKeyConstraint(
            ["user_id", "category_id"],
            ["budget_categories.user_id", "budget_categories.id"],
            name="fk_budget_tx_user_category",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["user_id", "related_transaction_id"],
            ["budget_transactions.user_id", "budget_transactions.id"],
            name="fk_budget_tx_user_related",
            ondelete="RESTRICT",
        ),
        Index("idx_budget_tx_user_date", "user_id", "transaction_date"),
        Index("idx_budget_tx_user_cat", "user_id", "category_id"),
        Index("idx_budget_tx_related", "related_transaction_id"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    category_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    related_transaction_id: Mapped[Optional[int]] = mapped_column(
        BIGINT(unsigned=True), nullable=True
    )
    type: Mapped[str] = mapped_column(
        Enum("income", "expense", "refund", name="budget_tx_type_enum"),
        nullable=False,
    )
    amount: Mapped[Decimal] = mapped_column(DECIMAL(19, 4), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, server_default=text("'INR'"))
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False)
    payment_method: Mapped[str] = mapped_column(
        Enum(
            "cash",
            "upi",
            "debit_card",
            "credit_card",
            "net_banking",
            "other",
            name="budget_payment_method_enum",
        ),
        nullable=False,
        server_default=text("'other'"),
    )
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    client_request_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    request_payload_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="budget_transactions")


class MonthlyBudget(Base):
    __tablename__ = "monthly_budgets"
    __table_args__ = (
        CheckConstraint("year >= 2000 AND year <= 2100", name="ck_monthly_budget_year"),
        CheckConstraint("month >= 1 AND month <= 12", name="ck_monthly_budget_month"),
        CheckConstraint("overall_limit >= 0", name="ck_monthly_budget_limit"),
        UniqueConstraint("user_id", "year", "month", name="uq_monthly_budget_user_ym"),
        UniqueConstraint("user_id", "id", name="uq_monthly_budget_user_id"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    year: Mapped[int] = mapped_column(SMALLINT(unsigned=True), nullable=False)
    month: Mapped[int] = mapped_column(TINYINT(unsigned=True), nullable=False)
    overall_limit: Mapped[Decimal] = mapped_column(
        DECIMAL(19, 4), nullable=False, server_default=text("0.0000")
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, server_default=text("'INR'"))
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="monthly_budgets")
    category_allocations: Mapped[list["CategoryBudget"]] = relationship(
        back_populates="monthly_budget",
        cascade="all, delete-orphan",
        overlaps="user",
    )


class CategoryBudget(Base):
    __tablename__ = "category_budgets"
    __table_args__ = (
        CheckConstraint("allocated_amount >= 0", name="ck_cat_budget_allocated"),
        UniqueConstraint("monthly_budget_id", "category_id", name="uq_cat_budget_month_cat"),
        ForeignKeyConstraint(
            ["user_id", "monthly_budget_id"],
            ["monthly_budgets.user_id", "monthly_budgets.id"],
            name="fk_cat_budget_user_monthly",
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["user_id", "category_id"],
            ["budget_categories.user_id", "budget_categories.id"],
            name="fk_cat_budget_user_category",
            ondelete="RESTRICT",
        ),
        Index("idx_cat_budget_user", "user_id"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    monthly_budget_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    category_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    allocated_amount: Mapped[Decimal] = mapped_column(DECIMAL(19, 4), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    monthly_budget: Mapped["MonthlyBudget"] = relationship(
        back_populates="category_allocations",
        overlaps="user",
    )


class SavingsGoal(Base):
    __tablename__ = "savings_goals"
    __table_args__ = (
        CheckConstraint("target_amount > 0", name="ck_savings_goal_positive_target"),
        UniqueConstraint("user_id", "id", name="uq_savings_goal_user_id"),
        Index("idx_savings_goals_user_status", "user_id", "status"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    target_amount: Mapped[Decimal] = mapped_column(DECIMAL(19, 4), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, server_default=text("'INR'"))
    target_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    icon: Mapped[str] = mapped_column(String(40), nullable=False, server_default=text("'piggy-bank'"))
    color: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'#6D8B74'")
    )
    status: Mapped[str] = mapped_column(
        Enum("active", "completed", "archived", name="savings_goal_status_enum"),
        nullable=False,
        server_default=text("'active'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"),
    )

    user: Mapped["User"] = relationship(back_populates="savings_goals")
    contributions: Mapped[list["SavingsContribution"]] = relationship(
        back_populates="goal",
        cascade="all, delete-orphan",
        overlaps="user",
    )


class SavingsContribution(Base):
    __tablename__ = "savings_contributions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_savings_contrib_positive_amount"),
        ForeignKeyConstraint(
            ["user_id", "goal_id"],
            ["savings_goals.user_id", "savings_goals.id"],
            name="fk_savings_contrib_user_goal",
            ondelete="CASCADE",
        ),
        Index("idx_savings_contrib_goal_date", "goal_id", "contribution_date"),
        Index("idx_savings_contrib_user_date", "user_id", "contribution_date"),
        Base.__table_args__,
    )

    id: Mapped[int] = mapped_column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    goal_id: Mapped[int] = mapped_column(BIGINT(unsigned=True), nullable=False)
    user_id: Mapped[int] = mapped_column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount: Mapped[Decimal] = mapped_column(DECIMAL(19, 4), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, server_default=text("'INR'"))
    contribution_date: Mapped[date] = mapped_column(Date, nullable=False)
    note: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DATETIME(fsp=6), nullable=False, server_default=text("CURRENT_TIMESTAMP(6)")
    )

    goal: Mapped["SavingsGoal"] = relationship(
        back_populates="contributions",
        overlaps="user",
    )
