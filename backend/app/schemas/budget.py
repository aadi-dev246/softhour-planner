from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.exceptions import AppException

SUPPORTED_CURRENCIES = ("INR", "USD", "EUR", "GBP")
CURRENCY_DECIMALS: dict[str, int] = {
    "INR": 2,
    "USD": 2,
    "EUR": 2,
    "GBP": 2,
}

CategoryType = Literal["income", "expense"]
TransactionType = Literal["income", "expense", "refund"]
PaymentMethod = Literal["cash", "upi", "debit_card", "credit_card", "net_banking", "other"]
SavingsGoalStatus = Literal["active", "completed", "archived"]


def quantize_money(value: Decimal, currency: str = "INR") -> Decimal:
    places = CURRENCY_DECIMALS.get(currency, 2)
    quantum = Decimal(10) ** -places
    return value.quantize(quantum, rounding=ROUND_HALF_UP)


def format_money(value: Decimal, currency: str = "INR") -> str:
    return f"{quantize_money(value, currency):f}"


def format_percent(value: Optional[Decimal]) -> Optional[str]:
    if value is None:
        return None
    return f"{value.quantize(Decimal('0.1'), rounding=ROUND_HALF_UP):f}"


def _parse_decimal_input(value: object, *, allow_zero: bool = False) -> Decimal:
    if isinstance(value, bool) or isinstance(value, float):
        raise ValueError("Provide monetary amounts as a decimal string or integer, not float.")
    try:
        dec = Decimal(str(value).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Invalid monetary amount.") from exc
    if not dec.is_finite():
        raise ValueError("Monetary amount must be finite.")
    if allow_zero:
        if dec < Decimal("0"):
            raise ValueError("Amount cannot be negative.")
    else:
        if dec <= Decimal("0"):
            raise ValueError("Amount must be greater than zero.")
    if dec > Decimal("999999999999.9999"):
        raise ValueError("Amount exceeds maximum supported precision.")
    return dec


def validate_currency_scale(amount: Decimal, currency: str) -> Decimal:
    places = CURRENCY_DECIMALS.get(currency, 2)
    exponent = amount.normalize().as_tuple().exponent
    if isinstance(exponent, int) and exponent < -places:
        raise AppException(
            code="INVALID_DECIMAL_PRECISION",
            message=f"Currency {currency} supports at most {places} decimal places.",
            status_code=422,
        )
    return quantize_money(amount, currency)


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

class BudgetCategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=60)
    type: CategoryType
    icon: str = Field(default="tag", min_length=1, max_length=40)
    color: str = Field(default="#6D8B74", min_length=4, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Category name cannot be blank.")
        return cleaned


class BudgetCategoryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    type: Optional[CategoryType] = None
    icon: Optional[str] = Field(default=None, min_length=1, max_length=40)
    color: Optional[str] = Field(default=None, min_length=4, max_length=20)
    is_archived: Optional[bool] = None

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Category name cannot be blank.")
        return cleaned


class BudgetCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: str
    icon: str
    color: str
    is_default: bool
    is_archived: bool
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

class BudgetTransactionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: TransactionType
    category_id: int = Field(..., ge=1)
    related_transaction_id: Optional[int] = Field(default=None, ge=1)
    amount: Decimal
    currency: Optional[Literal["INR", "USD", "EUR", "GBP"]] = None
    transaction_date: date
    payment_method: PaymentMethod = "other"
    description: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = Field(default=None, max_length=2000)
    client_request_id: Optional[str] = Field(default=None, min_length=1, max_length=64)

    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, value: object) -> Decimal:
        return _parse_decimal_input(value, allow_zero=False)

    @field_validator("description", "notes", "client_request_id")
    @classmethod
    def clean_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_refund_link(self) -> "BudgetTransactionCreate":
        if self.type == "refund" and self.related_transaction_id is None:
            raise ValueError("Refund transactions must reference related_transaction_id.")
        if self.type != "refund" and self.related_transaction_id is not None:
            raise ValueError("Only refund transactions may specify related_transaction_id.")
        return self


class BudgetTransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Optional[TransactionType] = None
    category_id: Optional[int] = Field(default=None, ge=1)
    related_transaction_id: Optional[int] = Field(default=None, ge=1)
    amount: Optional[Decimal] = None
    transaction_date: Optional[date] = None
    payment_method: Optional[PaymentMethod] = None
    description: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, value: object) -> Optional[Decimal]:
        if value is None:
            return None
        return _parse_decimal_input(value, allow_zero=False)

    @field_validator("description", "notes")
    @classmethod
    def clean_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class BudgetTransactionOut(BaseModel):
    id: int
    type: str
    category_id: int
    category_name: str
    category_icon: str
    category_color: str
    related_transaction_id: Optional[int] = None
    amount: str
    currency: str
    transaction_date: date
    payment_method: str
    description: Optional[str] = None
    notes: Optional[str] = None
    client_request_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class BudgetTransactionListOut(BaseModel):
    items: list[BudgetTransactionOut]
    total_count: int
    limit: int
    offset: int


# ---------------------------------------------------------------------------
# Monthly & Category Budgets
# ---------------------------------------------------------------------------

class CategoryAllocationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: int = Field(..., ge=1)
    allocated_amount: Decimal

    @field_validator("allocated_amount", mode="before")
    @classmethod
    def parse_allocated(cls, value: object) -> Decimal:
        return _parse_decimal_input(value, allow_zero=True)


class MonthlyBudgetUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")

    overall_limit: Decimal
    currency: Optional[Literal["INR", "USD", "EUR", "GBP"]] = None
    category_allocations: list[CategoryAllocationIn] = Field(default_factory=list)

    @field_validator("overall_limit", mode="before")
    @classmethod
    def parse_limit(cls, value: object) -> Decimal:
        return _parse_decimal_input(value, allow_zero=True)


class CategoryBudgetOut(BaseModel):
    category_id: int
    category_name: str
    category_icon: str
    category_color: str
    is_archived: bool
    allocated_amount: Optional[str] = None
    spent_amount: str
    remaining_amount: Optional[str] = None
    utilization_percent: Optional[str] = None
    is_over_budget: bool


class MonthlyBudgetOut(BaseModel):
    year: int
    month: int
    currency: str
    is_configured: bool = False
    overall_limit: str
    total_allocated: str
    total_spent: str
    remaining_overall: Optional[str] = None
    utilization_percent: Optional[str] = None
    is_over_budget: bool
    category_budgets: list[CategoryBudgetOut]
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


# ---------------------------------------------------------------------------
# Savings Goals & Contributions
# ---------------------------------------------------------------------------

class SavingsGoalCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=100)
    target_amount: Decimal
    currency: Optional[Literal["INR", "USD", "EUR", "GBP"]] = None
    target_date: Optional[date] = None
    icon: str = Field(default="piggy-bank", min_length=1, max_length=40)
    color: str = Field(default="#6D8B74", min_length=4, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Goal name cannot be blank.")
        return cleaned

    @field_validator("target_amount", mode="before")
    @classmethod
    def parse_target(cls, value: object) -> Decimal:
        return _parse_decimal_input(value, allow_zero=False)


class SavingsGoalUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    target_amount: Optional[Decimal] = None
    target_date: Optional[date] = None
    icon: Optional[str] = Field(default=None, min_length=1, max_length=40)
    color: Optional[str] = Field(default=None, min_length=4, max_length=20)
    status: Optional[SavingsGoalStatus] = None

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Goal name cannot be blank.")
        return cleaned

    @field_validator("target_amount", mode="before")
    @classmethod
    def parse_target(cls, value: object) -> Optional[Decimal]:
        if value is None:
            return None
        return _parse_decimal_input(value, allow_zero=False)


class SavingsGoalOut(BaseModel):
    id: int
    name: str
    target_amount: str
    saved_amount: str
    remaining_amount: str
    progress_percent: str
    currency: str
    target_date: Optional[date] = None
    icon: str
    color: str
    status: str
    created_at: datetime
    updated_at: datetime


class SavingsContributionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Decimal
    currency: Optional[Literal["INR", "USD", "EUR", "GBP"]] = None
    contribution_date: date
    note: Optional[str] = Field(default=None, max_length=255)

    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, value: object) -> Decimal:
        return _parse_decimal_input(value, allow_zero=False)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SavingsContributionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Optional[Decimal] = None
    contribution_date: Optional[date] = None
    note: Optional[str] = Field(default=None, max_length=255)

    @field_validator("amount", mode="before")
    @classmethod
    def parse_amount(cls, value: object) -> Optional[Decimal]:
        if value is None:
            return None
        return _parse_decimal_input(value, allow_zero=False)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SavingsContributionOut(BaseModel):
    id: int
    goal_id: int
    amount: str
    currency: str
    contribution_date: date
    note: Optional[str] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Summary & Analytics
# ---------------------------------------------------------------------------

class CategorySpendingBreakdownItem(BaseModel):
    category_id: int
    category_name: str
    category_icon: str
    category_color: str
    net_spent: str
    allocated_amount: Optional[str] = None
    share_percent: Optional[str] = None


class BudgetSummaryOut(BaseModel):
    year: int
    month: int
    currency: str
    total_income: str
    gross_expenses: str
    total_refunds: str
    total_expenses: str
    net_cash_flow: str
    monthly_savings_contributed: str
    available_after_expenses_and_savings: str
    surplus_rate: Optional[str] = None
    goal_contribution_rate: Optional[str] = None
    overall_budget_limit: str
    budget_utilization_percent: Optional[str] = None
    remaining_budget: Optional[str] = None
    is_over_budget: bool
    recent_transactions: list[BudgetTransactionOut]
    category_breakdown: list[CategorySpendingBreakdownItem]
    category_budgets: list[CategoryBudgetOut]


class BudgetAnalyticsPoint(BaseModel):
    year: int
    month: int
    label: str
    income: str
    expenses: str
    refunds: str
    savings_contributed: str
    budget_limit: str
    net_cash_flow: str


class BudgetAnalyticsOut(BaseModel):
    currency: str
    months: int
    series: list[BudgetAnalyticsPoint]
    category_breakdown: list[CategorySpendingBreakdownItem]
