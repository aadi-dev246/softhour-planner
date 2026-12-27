import calendar
import hashlib
import json
from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy import and_, delete, exists, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today
from app.core.exceptions import AppException, ConflictError, ResourceNotFoundError
from app.models.budget import (
    BudgetCategory,
    BudgetTransaction,
    CategoryBudget,
    MonthlyBudget,
    SavingsContribution,
    SavingsGoal,
)
from app.models.user import User, UserPreference
from app.schemas.budget import (
    BudgetAnalyticsOut,
    BudgetAnalyticsPoint,
    BudgetCategoryCreate,
    BudgetCategoryUpdate,
    BudgetSummaryOut,
    BudgetTransactionCreate,
    BudgetTransactionListOut,
    BudgetTransactionOut,
    BudgetTransactionUpdate,
    CategoryBudgetOut,
    CategorySpendingBreakdownItem,
    MonthlyBudgetOut,
    MonthlyBudgetUpsert,
    SavingsContributionCreate,
    SavingsContributionOut,
    SavingsContributionUpdate,
    SavingsGoalCreate,
    SavingsGoalOut,
    SavingsGoalUpdate,
    format_money,
    format_percent,
    quantize_money,
    validate_currency_scale,
)

DEFAULT_BUDGET_CATEGORIES: list[tuple[str, str, str, str]] = [
    # Expense categories
    ("Food & Dining", "expense", "utensils", "#C97A63"),
    ("Groceries", "expense", "shopping-basket", "#6D8B74"),
    ("Transportation", "expense", "car", "#7A9BB8"),
    ("Shopping", "expense", "shopping-bag", "#B08BBB"),
    ("Education", "expense", "book-open", "#5C8374"),
    ("Health", "expense", "heart-pulse", "#D16D6A"),
    ("Bills & Utilities", "expense", "receipt", "#D4A373"),
    ("Entertainment", "expense", "film", "#8E7AB5"),
    ("Travel", "expense", "plane", "#689F99"),
    ("Personal Care", "expense", "sparkles", "#C89B9B"),
    ("Other", "expense", "tag", "#8B958D"),
    # Income categories
    ("Salary", "income", "briefcase", "#5E8C61"),
    ("Freelance", "income", "laptop", "#7A9BB8"),
    ("Business", "income", "store", "#D4A373"),
    ("Gifts", "income", "gift", "#B08BBB"),
    ("Other Income", "income", "wallet", "#6D8B74"),
]

_ZERO = Decimal("0.0000")


def get_user_currency(user: User) -> str:
    if user.preferences and user.preferences.preferred_currency:
        return user.preferences.preferred_currency
    return "INR"


def _lock_and_get_user_currency(db: Session, user: User) -> str:
    """Lock the user's preference row to serialize currency checks with preference updates."""
    currency = db.scalar(
        select(UserPreference.preferred_currency)
        .where(UserPreference.user_id == user.id)
        .with_for_update()
    )
    return currency or get_user_currency(user)


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def _resolve_year_month(user: User, year: Optional[int], month: Optional[int]) -> tuple[int, int]:
    today = get_user_today(user)
    return year or today.year, month or today.month


def _assert_currency_matches(requested_currency: Optional[str], user_currency: str) -> str:
    if requested_currency is not None and requested_currency != user_currency:
        raise AppException(
            code="CURRENCY_MISMATCH",
            message=f"Currency must match your preferred currency ({user_currency}).",
            status_code=422,
        )
    return user_currency


def ensure_default_categories(db: Session, user_id: int) -> None:
    has_any = db.scalar(select(exists().where(BudgetCategory.user_id == user_id)))
    if has_any:
        return
    for name, cat_type, icon, color in DEFAULT_BUDGET_CATEGORIES:
        db.add(
            BudgetCategory(
                user_id=user_id,
                name=name,
                type=cat_type,
                icon=icon,
                color=color,
                is_default=True,
                is_archived=False,
            )
        )
    db.flush()


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

def list_categories(
    db: Session,
    *,
    user: User,
    category_type: Optional[str] = None,
    include_archived: bool = False,
) -> list[BudgetCategory]:
    ensure_default_categories(db, user.id)
    db.commit()

    stmt = select(BudgetCategory).where(BudgetCategory.user_id == user.id)
    if category_type is not None:
        stmt = stmt.where(BudgetCategory.type == category_type)
    if not include_archived:
        stmt = stmt.where(BudgetCategory.is_archived.is_(False))
    stmt = stmt.order_by(
        BudgetCategory.type.asc(),
        BudgetCategory.is_default.desc(),
        BudgetCategory.name.asc(),
    )
    return list(db.scalars(stmt).all())


def _get_user_category(db: Session, user_id: int, category_id: int) -> BudgetCategory:
    category = db.scalar(
        select(BudgetCategory).where(
            BudgetCategory.id == category_id,
            BudgetCategory.user_id == user_id,
        )
    )
    if category is None:
        raise ResourceNotFoundError(message="Category not found.")
    return category


def _category_has_references(db: Session, user_id: int, category_id: int) -> bool:
    has_tx = bool(
        db.scalar(
            select(
                exists().where(
                    BudgetTransaction.user_id == user_id,
                    BudgetTransaction.category_id == category_id,
                )
            )
        )
    )
    if has_tx:
        return True
    return bool(
        db.scalar(
            select(
                exists().where(
                    CategoryBudget.user_id == user_id,
                    CategoryBudget.category_id == category_id,
                )
            )
        )
    )


def create_category(
    db: Session,
    *,
    user: User,
    payload: BudgetCategoryCreate,
) -> BudgetCategory:
    ensure_default_categories(db, user.id)
    existing = db.scalar(
        select(BudgetCategory).where(
            BudgetCategory.user_id == user.id,
            BudgetCategory.type == payload.type,
            func.lower(BudgetCategory.name) == payload.name.lower(),
        )
    )
    if existing is not None:
        raise ConflictError(message="A category with this name and type already exists.")

    category = BudgetCategory(
        user_id=user.id,
        name=payload.name,
        type=payload.type,
        icon=payload.icon,
        color=payload.color,
        is_default=False,
        is_archived=False,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


def update_category(
    db: Session,
    *,
    user: User,
    category_id: int,
    payload: BudgetCategoryUpdate,
) -> BudgetCategory:
    category = _get_user_category(db, user.id, category_id)
    updates = payload.model_dump(exclude_unset=True)

    if "type" in updates and updates["type"] is not None and updates["type"] != category.type:
        if _category_has_references(db, user.id, category.id):
            raise ConflictError(
                message="Category type cannot be changed while transactions or budgets reference it."
            )

    target_type = updates.get("type") or category.type
    target_name = updates.get("name") or category.name
    if (target_type != category.type) or (target_name.lower() != category.name.lower()):
        duplicate = db.scalar(
            select(BudgetCategory).where(
                BudgetCategory.user_id == user.id,
                BudgetCategory.type == target_type,
                func.lower(BudgetCategory.name) == target_name.lower(),
                BudgetCategory.id != category.id,
            )
        )
        if duplicate is not None:
            raise ConflictError(message="Another category with this name and type already exists.")

    for field, value in updates.items():
        if value is not None:
            setattr(category, field, value)

    db.commit()
    db.refresh(category)
    return category


def delete_category(
    db: Session,
    *,
    user: User,
    category_id: int,
    reassign_to_category_id: Optional[int] = None,
) -> None:
    category = _get_user_category(db, user.id, category_id)
    referenced = _category_has_references(db, user.id, category.id)

    if referenced and reassign_to_category_id is None:
        raise ConflictError(
            message=(
                "Category is referenced by existing transactions or budgets. "
                "Provide reassign_to_category_id or archive the category instead."
            ),
            details={"code": "CATEGORY_IN_USE"},
        )

    if reassign_to_category_id is not None:
        if reassign_to_category_id == category.id:
            raise AppException(
                code="INVALID_REASSIGNMENT",
                message="Cannot reassign a category to itself.",
                status_code=422,
            )
        target = _get_user_category(db, user.id, reassign_to_category_id)
        if target.type != category.type:
            raise AppException(
                code="CATEGORY_TYPE_MISMATCH",
                message="Reassignment target category must have the same type.",
                status_code=422,
            )
        if target.is_archived:
            raise AppException(
                code="ARCHIVED_CATEGORY",
                message="Cannot reassign records to an archived category.",
                status_code=422,
            )

        db.execute(
            update(BudgetTransaction)
            .where(
                BudgetTransaction.user_id == user.id,
                BudgetTransaction.category_id == category.id,
            )
            .values(category_id=target.id)
        )

        # Merge CategoryBudget rows atomically so uq_cat_budget_month_cat is never violated
        source_allocs = list(
            db.scalars(
                select(CategoryBudget).where(
                    CategoryBudget.user_id == user.id,
                    CategoryBudget.category_id == category.id,
                )
            ).all()
        )
        for src in source_allocs:
            existing_target_alloc = db.scalar(
                select(CategoryBudget).where(
                    CategoryBudget.monthly_budget_id == src.monthly_budget_id,
                    CategoryBudget.category_id == target.id,
                )
            )
            if existing_target_alloc is not None:
                existing_target_alloc.allocated_amount = (
                    Decimal(existing_target_alloc.allocated_amount) + Decimal(src.allocated_amount)
                )
                db.delete(src)
            else:
                src.category_id = target.id
        db.flush()

    db.delete(category)
    db.commit()


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

def _tx_payload_hash(
    *,
    tx_type: str,
    category_id: int,
    related_transaction_id: Optional[int],
    amount: Decimal,
    currency: str,
    transaction_date: date,
    payment_method: str,
    description: Optional[str],
    notes: Optional[str],
) -> str:
    canonical = json.dumps(
        {
            "type": tx_type,
            "category_id": category_id,
            "related_transaction_id": related_transaction_id,
            "amount": format_money(amount, currency),
            "currency": currency,
            "transaction_date": transaction_date.isoformat(),
            "payment_method": payment_method,
            "description": description,
            "notes": notes,
        },
        sort_keys=True,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _serialize_transaction(tx: BudgetTransaction, cat: BudgetCategory) -> BudgetTransactionOut:
    return BudgetTransactionOut(
        id=tx.id,
        type=tx.type,
        category_id=tx.category_id,
        category_name=cat.name,
        category_icon=cat.icon,
        category_color=cat.color,
        related_transaction_id=tx.related_transaction_id,
        amount=format_money(Decimal(tx.amount), tx.currency),
        currency=tx.currency,
        transaction_date=tx.transaction_date,
        payment_method=tx.payment_method,
        description=tx.description,
        notes=tx.notes,
        client_request_id=tx.client_request_id,
        created_at=tx.created_at,
        updated_at=tx.updated_at,
    )


def _validate_refund_constraints(
    db: Session,
    *,
    user_id: int,
    parent_id: int,
    refund_amount: Decimal,
    refund_category_id: int,
    exclude_tx_id: Optional[int] = None,
) -> None:
    parent = db.scalar(
        select(BudgetTransaction)
        .where(
            BudgetTransaction.id == parent_id,
            BudgetTransaction.user_id == user_id,
        )
        .with_for_update()
    )
    if parent is None:
        raise ResourceNotFoundError(message="Related expense transaction not found.")
    if parent.type != "expense":
        raise AppException(
            code="INVALID_REFUND_TARGET",
            message="Refunds can only reference an expense transaction.",
            status_code=422,
        )
    if refund_category_id != parent.category_id:
        raise AppException(
            code="REFUND_CATEGORY_MISMATCH",
            message="Refund category must match the original expense category.",
            status_code=422,
        )

    refund_rows = db.scalars(
        select(BudgetTransaction.amount)
        .where(
            BudgetTransaction.user_id == user_id,
            BudgetTransaction.type == "refund",
            BudgetTransaction.related_transaction_id == parent.id,
            *(
                [BudgetTransaction.id != exclude_tx_id]
                if exclude_tx_id is not None
                else []
            ),
        )
        .with_for_update()
    ).all()
    already_refunded = sum((Decimal(r) for r in refund_rows), _ZERO)
    if already_refunded + refund_amount > Decimal(parent.amount):
        raise AppException(
            code="REFUND_EXCEEDS_EXPENSE",
            message="Cumulative refunds cannot exceed the original expense amount.",
            status_code=422,
        )


def list_transactions(
    db: Session,
    *,
    user: User,
    year: Optional[int] = None,
    month: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    tx_type: Optional[str] = None,
    category_id: Optional[int] = None,
    payment_method: Optional[str] = None,
    search: Optional[str] = None,
    sort: str = "newest",
    limit: int = 20,
    offset: int = 0,
) -> BudgetTransactionListOut:
    filters = [BudgetTransaction.user_id == user.id]
    if start_date is not None and end_date is not None:
        filters.append(BudgetTransaction.transaction_date >= start_date)
        filters.append(BudgetTransaction.transaction_date <= end_date)
    elif start_date is not None:
        filters.append(BudgetTransaction.transaction_date >= start_date)
    elif end_date is not None:
        filters.append(BudgetTransaction.transaction_date <= end_date)
    elif year is not None and month is not None:
        m_start, m_end = _month_bounds(year, month)
        filters.append(BudgetTransaction.transaction_date >= m_start)
        filters.append(BudgetTransaction.transaction_date <= m_end)

    if tx_type is not None:
        filters.append(BudgetTransaction.type == tx_type)
    if category_id is not None:
        filters.append(BudgetTransaction.category_id == category_id)
    if payment_method is not None:
        filters.append(BudgetTransaction.payment_method == payment_method)
    if search and search.strip():
        like_term = f"%{search.strip()}%"
        filters.append(
            or_(
                BudgetTransaction.description.ilike(like_term),
                BudgetTransaction.notes.ilike(like_term),
                BudgetCategory.name.ilike(like_term),
            )
        )

    count_stmt = (
        select(func.count(BudgetTransaction.id))
        .join(BudgetCategory, BudgetCategory.id == BudgetTransaction.category_id)
        .where(*filters)
    )
    total_count = int(db.scalar(count_stmt) or 0)

    order_clauses = {
        "newest": (BudgetTransaction.transaction_date.desc(), BudgetTransaction.id.desc()),
        "oldest": (BudgetTransaction.transaction_date.asc(), BudgetTransaction.id.asc()),
        "highest_amount": (BudgetTransaction.amount.desc(), BudgetTransaction.id.desc()),
        "lowest_amount": (BudgetTransaction.amount.asc(), BudgetTransaction.id.asc()),
    }.get(sort, (BudgetTransaction.transaction_date.desc(), BudgetTransaction.id.desc()))

    rows = db.execute(
        select(BudgetTransaction, BudgetCategory)
        .join(BudgetCategory, BudgetCategory.id == BudgetTransaction.category_id)
        .where(*filters)
        .order_by(*order_clauses)
        .limit(limit)
        .offset(offset)
    ).all()

    return BudgetTransactionListOut(
        items=[_serialize_transaction(tx, cat) for tx, cat in rows],
        total_count=total_count,
        limit=limit,
        offset=offset,
    )


def create_transaction(
    db: Session,
    *,
    user: User,
    payload: BudgetTransactionCreate,
) -> BudgetTransactionOut:
    user_currency = _lock_and_get_user_currency(db, user)
    currency = _assert_currency_matches(payload.currency, user_currency)
    amount = validate_currency_scale(payload.amount, currency)

    payload_hash = _tx_payload_hash(
        tx_type=payload.type,
        category_id=payload.category_id,
        related_transaction_id=payload.related_transaction_id,
        amount=amount,
        currency=currency,
        transaction_date=payload.transaction_date,
        payment_method=payload.payment_method,
        description=payload.description,
        notes=payload.notes,
    )

    if payload.client_request_id is not None:
        existing = db.scalar(
            select(BudgetTransaction).where(
                BudgetTransaction.user_id == user.id,
                BudgetTransaction.client_request_id == payload.client_request_id,
            )
        )
        if existing is not None:
            if existing.request_payload_hash == payload_hash:
                cat = _get_user_category(db, user.id, existing.category_id)
                return _serialize_transaction(existing, cat)
            raise ConflictError(
                message="Idempotency conflict: client_request_id was already used with a different payload.",
                details={"code": "IDEMPOTENCY_CONFLICT"},
            )

    category = _get_user_category(db, user.id, payload.category_id)
    if category.is_archived:
        raise AppException(
            code="ARCHIVED_CATEGORY",
            message="Archived categories cannot be used for new transactions.",
            status_code=422,
        )

    expected_cat_type = "income" if payload.type == "income" else "expense"
    if category.type != expected_cat_type:
        raise AppException(
            code="CATEGORY_TYPE_MISMATCH",
            message=f"Transaction type '{payload.type}' requires a '{expected_cat_type}' category.",
            status_code=422,
        )

    if payload.type == "refund":
        assert payload.related_transaction_id is not None
        _validate_refund_constraints(
            db,
            user_id=user.id,
            parent_id=payload.related_transaction_id,
            refund_amount=amount,
            refund_category_id=category.id,
        )

    tx = BudgetTransaction(
        user_id=user.id,
        category_id=category.id,
        related_transaction_id=payload.related_transaction_id,
        type=payload.type,
        amount=amount,
        currency=currency,
        transaction_date=payload.transaction_date,
        payment_method=payload.payment_method,
        description=payload.description,
        notes=payload.notes,
        client_request_id=payload.client_request_id,
        request_payload_hash=payload_hash if payload.client_request_id else None,
    )
    db.add(tx)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if payload.client_request_id is not None:
            existing = db.scalar(
                select(BudgetTransaction).where(
                    BudgetTransaction.user_id == user.id,
                    BudgetTransaction.client_request_id == payload.client_request_id,
                )
            )
            if existing is not None:
                if existing.request_payload_hash == payload_hash:
                    cat = _get_user_category(db, user.id, existing.category_id)
                    return _serialize_transaction(existing, cat)
                raise ConflictError(
                    message="Idempotency conflict: client_request_id was already used with a different payload.",
                    details={"code": "IDEMPOTENCY_CONFLICT"},
                )
        raise

    db.refresh(tx)
    return _serialize_transaction(tx, category)


def update_transaction(
    db: Session,
    *,
    user: User,
    transaction_id: int,
    payload: BudgetTransactionUpdate,
) -> BudgetTransactionOut:
    tx = db.scalar(
        select(BudgetTransaction)
        .where(
            BudgetTransaction.id == transaction_id,
            BudgetTransaction.user_id == user.id,
        )
        .with_for_update()
    )
    if tx is None:
        raise ResourceNotFoundError(message="Transaction not found.")

    updates = payload.model_dump(exclude_unset=True)
    new_type = updates.get("type", tx.type)
    new_category_id = updates.get("category_id", tx.category_id)
    new_related_id = updates.get("related_transaction_id", tx.related_transaction_id)
    new_amount = (
        validate_currency_scale(updates["amount"], tx.currency)
        if updates.get("amount") is not None
        else Decimal(tx.amount)
    )

    if new_type != "refund":
        new_related_id = None
    elif new_related_id is None:
        raise AppException(
            code="MISSING_REFUND_TARGET",
            message="Refund transactions must reference related_transaction_id.",
            status_code=422,
        )

    category = _get_user_category(db, user.id, new_category_id)
    if new_category_id != tx.category_id and category.is_archived:
        raise AppException(
            code="ARCHIVED_CATEGORY",
            message="Archived categories cannot be assigned to transactions.",
            status_code=422,
        )

    expected_cat_type = "income" if new_type == "income" else "expense"
    if category.type != expected_cat_type:
        raise AppException(
            code="CATEGORY_TYPE_MISMATCH",
            message=f"Transaction type '{new_type}' requires a '{expected_cat_type}' category.",
            status_code=422,
        )

    # Check if existing refunds reference this expense (locking current read)
    refund_rows = db.scalars(
        select(BudgetTransaction.amount)
        .where(
            BudgetTransaction.user_id == user.id,
            BudgetTransaction.type == "refund",
            BudgetTransaction.related_transaction_id == tx.id,
        )
        .with_for_update()
    ).all()
    refund_sum = sum((Decimal(r) for r in refund_rows), _ZERO)
    if refund_sum > _ZERO:
        if new_type != "expense":
            raise ConflictError(
                message="Cannot change type of an expense that has linked refunds."
            )
        if new_amount < refund_sum:
            raise AppException(
                code="AMOUNT_BELOW_REFUNDS",
                message="Expense amount cannot be less than its cumulative linked refunds.",
                status_code=422,
            )
        if new_category_id != tx.category_id:
            raise ConflictError(
                message="Cannot change category of an expense that has linked refunds."
            )

    if new_type == "refund":
        assert new_related_id is not None
        if new_related_id == tx.id:
            raise AppException(
                code="INVALID_REFUND_TARGET",
                message="A transaction cannot refund itself.",
                status_code=422,
            )
        _validate_refund_constraints(
            db,
            user_id=user.id,
            parent_id=new_related_id,
            refund_amount=new_amount,
            refund_category_id=category.id,
            exclude_tx_id=tx.id,
        )

    tx.type = new_type
    tx.category_id = new_category_id
    tx.related_transaction_id = new_related_id
    tx.amount = new_amount
    if "transaction_date" in updates and updates["transaction_date"] is not None:
        tx.transaction_date = updates["transaction_date"]
    if "payment_method" in updates and updates["payment_method"] is not None:
        tx.payment_method = updates["payment_method"]
    if "description" in updates:
        tx.description = updates["description"]
    if "notes" in updates:
        tx.notes = updates["notes"]

    db.commit()
    db.refresh(tx)
    return _serialize_transaction(tx, category)


def delete_transaction(db: Session, *, user: User, transaction_id: int) -> None:
    tx = db.scalar(
        select(BudgetTransaction)
        .where(
            BudgetTransaction.id == transaction_id,
            BudgetTransaction.user_id == user.id,
        )
        .with_for_update()
    )
    if tx is None:
        raise ResourceNotFoundError(message="Transaction not found.")

    has_refunds = bool(
        db.scalar(
            select(
                exists().where(
                    BudgetTransaction.user_id == user.id,
                    BudgetTransaction.related_transaction_id == tx.id,
                )
            )
        )
    )
    if has_refunds:
        raise ConflictError(
            message="Delete linked refund transactions before deleting this expense."
        )

    db.delete(tx)
    db.commit()


# ---------------------------------------------------------------------------
# Monthly & Category Budgets
# ---------------------------------------------------------------------------

def _net_expense_by_category_for_month(
    db: Session, user_id: int, year: int, month: int
) -> dict[int, Decimal]:
    m_start, m_end = _month_bounds(year, month)
    rows = db.execute(
        select(
            BudgetTransaction.category_id,
            BudgetTransaction.type,
            func.coalesce(func.sum(BudgetTransaction.amount), 0),
        )
        .where(
            BudgetTransaction.user_id == user_id,
            BudgetTransaction.transaction_date >= m_start,
            BudgetTransaction.transaction_date <= m_end,
            BudgetTransaction.type.in_(("expense", "refund")),
        )
        .group_by(BudgetTransaction.category_id, BudgetTransaction.type)
    ).all()

    spent: dict[int, Decimal] = {}
    for cat_id, tx_type, raw_sum in rows:
        amt = Decimal(raw_sum or 0)
        if tx_type == "expense":
            spent[cat_id] = spent.get(cat_id, _ZERO) + amt
        else:
            spent[cat_id] = spent.get(cat_id, _ZERO) - amt
    return spent


def _build_monthly_budget_out(
    db: Session, user: User, year: int, month: int
) -> MonthlyBudgetOut:
    user_currency = get_user_currency(user)
    monthly = db.scalar(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == user.id,
            MonthlyBudget.year == year,
            MonthlyBudget.month == month,
        )
    )
    overall_limit = Decimal(monthly.overall_limit) if monthly is not None else _ZERO
    currency = monthly.currency if monthly is not None else user_currency

    alloc_map: dict[int, Decimal] = {}
    if monthly is not None:
        alloc_rows = db.scalars(
            select(CategoryBudget).where(CategoryBudget.monthly_budget_id == monthly.id)
        ).all()
        for row in alloc_rows:
            alloc_map[row.category_id] = Decimal(row.allocated_amount)

    spent_map = _net_expense_by_category_for_month(db, user.id, year, month)
    relevant_cat_ids = set(alloc_map.keys()) | set(spent_map.keys())

    cat_map: dict[int, BudgetCategory] = {}
    if relevant_cat_ids:
        cats = db.scalars(
            select(BudgetCategory).where(
                BudgetCategory.user_id == user.id,
                BudgetCategory.id.in_(relevant_cat_ids),
            )
        ).all()
        cat_map = {c.id: c for c in cats}

    category_items: list[CategoryBudgetOut] = []
    for cat_id in sorted(
        relevant_cat_ids,
        key=lambda cid: (
            0 if cid in alloc_map else 1,
            cat_map[cid].name.lower() if cid in cat_map else "",
        ),
    ):
        cat = cat_map.get(cat_id)
        if cat is None:
            continue
        allocated = alloc_map.get(cat_id)
        spent = spent_map.get(cat_id, _ZERO)
        remaining = (allocated - spent) if allocated is not None else None
        util_pct: Optional[Decimal] = None
        if allocated is not None and allocated > _ZERO:
            util_pct = max(_ZERO, (spent / allocated) * Decimal("100"))
        is_over = bool(allocated is not None and allocated > _ZERO and spent > allocated)

        category_items.append(
            CategoryBudgetOut(
                category_id=cat.id,
                category_name=cat.name,
                category_icon=cat.icon,
                category_color=cat.color,
                is_archived=cat.is_archived,
                allocated_amount=format_money(allocated, currency) if allocated is not None else None,
                spent_amount=format_money(spent, currency),
                remaining_amount=format_money(remaining, currency) if remaining is not None else None,
                utilization_percent=format_percent(util_pct),
                is_over_budget=is_over,
            )
        )

    total_allocated = sum(alloc_map.values(), _ZERO)
    total_spent = sum(spent_map.values(), _ZERO)
    remaining_overall = (overall_limit - total_spent) if overall_limit > _ZERO else None
    overall_util = (
        max(_ZERO, (total_spent / overall_limit) * Decimal("100"))
        if overall_limit > _ZERO
        else None
    )

    return MonthlyBudgetOut(
        year=year,
        month=month,
        currency=currency,
        is_configured=monthly is not None,
        overall_limit=format_money(overall_limit, currency),
        total_allocated=format_money(total_allocated, currency),
        total_spent=format_money(total_spent, currency),
        remaining_overall=(
            format_money(remaining_overall, currency) if remaining_overall is not None else None
        ),
        utilization_percent=format_percent(overall_util),
        is_over_budget=bool(overall_limit > _ZERO and total_spent > overall_limit),
        category_budgets=category_items,
        created_at=monthly.created_at if monthly is not None else None,
        updated_at=monthly.updated_at if monthly is not None else None,
    )


def get_monthly_budget(
    db: Session, *, user: User, year: int, month: int
) -> MonthlyBudgetOut:
    return _build_monthly_budget_out(db, user, year, month)


def upsert_monthly_budget(
    db: Session,
    *,
    user: User,
    year: int,
    month: int,
    payload: MonthlyBudgetUpsert,
) -> MonthlyBudgetOut:
    user_currency = _lock_and_get_user_currency(db, user)
    currency = _assert_currency_matches(payload.currency, user_currency)
    overall_limit = validate_currency_scale(payload.overall_limit, currency)

    monthly = db.scalar(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == user.id,
            MonthlyBudget.year == year,
            MonthlyBudget.month == month,
        )
    )
    existing_alloc_cat_ids: set[int] = set()
    if monthly is not None:
        existing_alloc_cat_ids = set(
            db.scalars(
                select(CategoryBudget.category_id).where(
                    CategoryBudget.monthly_budget_id == monthly.id
                )
            ).all()
        )

    seen_cats: set[int] = set()
    validated_allocs: list[tuple[int, Decimal]] = []
    for item in payload.category_allocations:
        if item.category_id in seen_cats:
            raise AppException(
                code="DUPLICATE_CATEGORY_ALLOCATION",
                message="Duplicate category_id in category_allocations.",
                status_code=422,
            )
        seen_cats.add(item.category_id)
        cat = _get_user_category(db, user.id, item.category_id)
        if cat.type != "expense":
            raise AppException(
                code="INVALID_BUDGET_CATEGORY",
                message="Only expense categories can have budget allocations.",
                status_code=422,
            )
        if cat.is_archived and cat.id not in existing_alloc_cat_ids:
            raise AppException(
                code="ARCHIVED_CATEGORY",
                message="Archived categories cannot be added to new budget allocations.",
                status_code=422,
            )
        alloc_amt = validate_currency_scale(item.allocated_amount, currency)
        validated_allocs.append((cat.id, alloc_amt))

    if monthly is None:
        monthly = MonthlyBudget(
            user_id=user.id,
            year=year,
            month=month,
            overall_limit=overall_limit,
            currency=currency,
        )
        db.add(monthly)
        db.flush()
    else:
        monthly.overall_limit = overall_limit
        monthly.currency = currency

    db.execute(
        delete(CategoryBudget).where(CategoryBudget.monthly_budget_id == monthly.id)
    )
    for cat_id, alloc_amt in validated_allocs:
        db.add(
            CategoryBudget(
                monthly_budget_id=monthly.id,
                user_id=user.id,
                category_id=cat_id,
                allocated_amount=alloc_amt,
            )
        )

    db.commit()
    return _build_monthly_budget_out(db, user, year, month)


# ---------------------------------------------------------------------------
# Savings Goals & Contributions
# ---------------------------------------------------------------------------

def _serialize_goal(db: Session, goal: SavingsGoal) -> SavingsGoalOut:
    saved = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(SavingsContribution.amount), 0)).where(
                SavingsContribution.goal_id == goal.id
            )
        )
        or 0
    )
    target = Decimal(goal.target_amount)
    remaining = max(_ZERO, target - saved)
    pct = min(Decimal("100.0"), (saved / target) * Decimal("100")) if target > _ZERO else _ZERO
    return SavingsGoalOut(
        id=goal.id,
        name=goal.name,
        target_amount=format_money(target, goal.currency),
        saved_amount=format_money(saved, goal.currency),
        remaining_amount=format_money(remaining, goal.currency),
        progress_percent=format_percent(pct) or "0.0",
        currency=goal.currency,
        target_date=goal.target_date,
        icon=goal.icon,
        color=goal.color,
        status=goal.status,
        created_at=goal.created_at,
        updated_at=goal.updated_at,
    )


def _sync_goal_completion_status(db: Session, goal: SavingsGoal) -> None:
    if goal.status == "archived":
        return
    saved = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(SavingsContribution.amount), 0)).where(
                SavingsContribution.goal_id == goal.id
            )
        )
        or 0
    )
    if saved >= Decimal(goal.target_amount):
        goal.status = "completed"
    elif goal.status == "completed":
        goal.status = "active"


def _get_user_goal(db: Session, user_id: int, goal_id: int) -> SavingsGoal:
    goal = db.scalar(
        select(SavingsGoal).where(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == user_id,
        )
    )
    if goal is None:
        raise ResourceNotFoundError(message="Savings goal not found.")
    return goal


def list_savings_goals(db: Session, *, user: User) -> list[SavingsGoalOut]:
    goals = list(
        db.scalars(
            select(SavingsGoal)
            .where(SavingsGoal.user_id == user.id)
            .order_by(SavingsGoal.status.asc(), SavingsGoal.created_at.desc())
        ).all()
    )
    return [_serialize_goal(db, g) for g in goals]


def create_savings_goal(
    db: Session, *, user: User, payload: SavingsGoalCreate
) -> SavingsGoalOut:
    user_currency = _lock_and_get_user_currency(db, user)
    currency = _assert_currency_matches(payload.currency, user_currency)
    target = validate_currency_scale(payload.target_amount, currency)

    goal = SavingsGoal(
        user_id=user.id,
        name=payload.name,
        target_amount=target,
        currency=currency,
        target_date=payload.target_date,
        icon=payload.icon,
        color=payload.color,
        status="active",
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _serialize_goal(db, goal)


def update_savings_goal(
    db: Session, *, user: User, goal_id: int, payload: SavingsGoalUpdate
) -> SavingsGoalOut:
    goal = _get_user_goal(db, user.id, goal_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        goal.name = updates["name"]
    if "target_amount" in updates and updates["target_amount"] is not None:
        goal.target_amount = validate_currency_scale(updates["target_amount"], goal.currency)
    if "target_date" in updates:
        goal.target_date = updates["target_date"]
    if "icon" in updates and updates["icon"] is not None:
        goal.icon = updates["icon"]
    if "color" in updates and updates["color"] is not None:
        goal.color = updates["color"]
    if "status" in updates and updates["status"] is not None:
        goal.status = updates["status"]

    _sync_goal_completion_status(db, goal)
    db.commit()
    db.refresh(goal)
    return _serialize_goal(db, goal)


def delete_savings_goal(db: Session, *, user: User, goal_id: int) -> None:
    goal = _get_user_goal(db, user.id, goal_id)
    db.delete(goal)
    db.commit()


def list_contributions(
    db: Session, *, user: User, goal_id: int
) -> list[SavingsContributionOut]:
    goal = _get_user_goal(db, user.id, goal_id)
    rows = list(
        db.scalars(
            select(SavingsContribution)
            .where(
                SavingsContribution.goal_id == goal.id,
                SavingsContribution.user_id == user.id,
            )
            .order_by(
                SavingsContribution.contribution_date.desc(),
                SavingsContribution.id.desc(),
            )
        ).all()
    )
    return [
        SavingsContributionOut(
            id=r.id,
            goal_id=r.goal_id,
            amount=format_money(Decimal(r.amount), r.currency),
            currency=r.currency,
            contribution_date=r.contribution_date,
            note=r.note,
            created_at=r.created_at,
        )
        for r in rows
    ]


def create_contribution(
    db: Session, *, user: User, goal_id: int, payload: SavingsContributionCreate
) -> SavingsContributionOut:
    goal = _get_user_goal(db, user.id, goal_id)
    if goal.status != "active":
        raise ConflictError(
            message="Contributions can only be added to active savings goals."
        )
    currency = _assert_currency_matches(payload.currency, goal.currency)
    amount = validate_currency_scale(payload.amount, currency)

    contrib = SavingsContribution(
        goal_id=goal.id,
        user_id=user.id,
        amount=amount,
        currency=currency,
        contribution_date=payload.contribution_date,
        note=payload.note,
    )
    db.add(contrib)
    db.flush()
    _sync_goal_completion_status(db, goal)
    db.commit()
    db.refresh(contrib)
    return SavingsContributionOut(
        id=contrib.id,
        goal_id=contrib.goal_id,
        amount=format_money(Decimal(contrib.amount), contrib.currency),
        currency=contrib.currency,
        contribution_date=contrib.contribution_date,
        note=contrib.note,
        created_at=contrib.created_at,
    )


def update_contribution(
    db: Session,
    *,
    user: User,
    goal_id: int,
    contribution_id: int,
    payload: SavingsContributionUpdate,
) -> SavingsContributionOut:
    goal = _get_user_goal(db, user.id, goal_id)
    if goal.status == "archived":
        raise ConflictError(message="Cannot modify contributions on an archived goal.")

    contrib = db.scalar(
        select(SavingsContribution).where(
            SavingsContribution.id == contribution_id,
            SavingsContribution.goal_id == goal.id,
            SavingsContribution.user_id == user.id,
        )
    )
    if contrib is None:
        raise ResourceNotFoundError(message="Savings contribution not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "amount" in updates and updates["amount"] is not None:
        contrib.amount = validate_currency_scale(updates["amount"], contrib.currency)
    if "contribution_date" in updates and updates["contribution_date"] is not None:
        contrib.contribution_date = updates["contribution_date"]
    if "note" in updates:
        contrib.note = updates["note"]

    db.flush()
    _sync_goal_completion_status(db, goal)
    db.commit()
    db.refresh(contrib)
    return SavingsContributionOut(
        id=contrib.id,
        goal_id=contrib.goal_id,
        amount=format_money(Decimal(contrib.amount), contrib.currency),
        currency=contrib.currency,
        contribution_date=contrib.contribution_date,
        note=contrib.note,
        created_at=contrib.created_at,
    )


def delete_contribution(
    db: Session, *, user: User, goal_id: int, contribution_id: int
) -> None:
    goal = _get_user_goal(db, user.id, goal_id)
    if goal.status == "archived":
        raise ConflictError(message="Cannot delete contributions on an archived goal.")

    contrib = db.scalar(
        select(SavingsContribution).where(
            SavingsContribution.id == contribution_id,
            SavingsContribution.goal_id == goal.id,
            SavingsContribution.user_id == user.id,
        )
    )
    if contrib is None:
        raise ResourceNotFoundError(message="Savings contribution not found.")

    db.delete(contrib)
    db.flush()
    _sync_goal_completion_status(db, goal)
    db.commit()


# ---------------------------------------------------------------------------
# Summary & Analytics
# ---------------------------------------------------------------------------

def _monthly_totals(db: Session, user_id: int, year: int, month: int) -> tuple[Decimal, Decimal, Decimal, Decimal]:
    m_start, m_end = _month_bounds(year, month)
    tx_rows = db.execute(
        select(
            BudgetTransaction.type,
            func.coalesce(func.sum(BudgetTransaction.amount), 0),
        )
        .where(
            BudgetTransaction.user_id == user_id,
            BudgetTransaction.transaction_date >= m_start,
            BudgetTransaction.transaction_date <= m_end,
        )
        .group_by(BudgetTransaction.type)
    ).all()

    totals = {"income": _ZERO, "expense": _ZERO, "refund": _ZERO}
    for tx_type, raw_sum in tx_rows:
        totals[tx_type] = Decimal(raw_sum or 0)

    savings_total = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(SavingsContribution.amount), 0)).where(
                SavingsContribution.user_id == user_id,
                SavingsContribution.contribution_date >= m_start,
                SavingsContribution.contribution_date <= m_end,
            )
        )
        or 0
    )
    return totals["income"], totals["expense"], totals["refund"], savings_total


def get_budget_summary(
    db: Session,
    *,
    user: User,
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> BudgetSummaryOut:
    ensure_default_categories(db, user.id)
    db.commit()

    y, m = _resolve_year_month(user, year, month)
    currency = get_user_currency(user)

    income, gross_expenses, refunds, savings_contributed = _monthly_totals(db, user.id, y, m)
    net_expenses = gross_expenses - refunds
    net_cash_flow = income - net_expenses
    available_after = net_cash_flow - savings_contributed

    surplus_rate = (
        (net_cash_flow / income) * Decimal("100") if income > _ZERO else None
    )
    goal_contrib_rate = (
        (savings_contributed / income) * Decimal("100") if income > _ZERO else None
    )

    monthly_budget = _build_monthly_budget_out(db, user, y, m)
    recent = list_transactions(db, user=user, year=y, month=m, limit=5, offset=0).items

    breakdown: list[CategorySpendingBreakdownItem] = []
    for cb in monthly_budget.category_budgets:
        spent_dec = Decimal(cb.spent_amount)
        if spent_dec <= _ZERO:
            continue
        share = (spent_dec / net_expenses) * Decimal("100") if net_expenses > _ZERO else None
        breakdown.append(
            CategorySpendingBreakdownItem(
                category_id=cb.category_id,
                category_name=cb.category_name,
                category_icon=cb.category_icon,
                category_color=cb.category_color,
                net_spent=cb.spent_amount,
                allocated_amount=cb.allocated_amount,
                share_percent=format_percent(share),
            )
        )

    return BudgetSummaryOut(
        year=y,
        month=m,
        currency=currency,
        total_income=format_money(income, currency),
        gross_expenses=format_money(gross_expenses, currency),
        total_refunds=format_money(refunds, currency),
        total_expenses=format_money(net_expenses, currency),
        net_cash_flow=format_money(net_cash_flow, currency),
        monthly_savings_contributed=format_money(savings_contributed, currency),
        available_after_expenses_and_savings=format_money(available_after, currency),
        surplus_rate=format_percent(surplus_rate),
        goal_contribution_rate=format_percent(goal_contrib_rate),
        overall_budget_limit=monthly_budget.overall_limit,
        budget_utilization_percent=monthly_budget.utilization_percent,
        remaining_budget=monthly_budget.remaining_overall,
        is_over_budget=monthly_budget.is_over_budget,
        recent_transactions=recent,
        category_breakdown=breakdown,
        category_budgets=monthly_budget.category_budgets,
    )


def get_budget_analytics(
    db: Session,
    *,
    user: User,
    year: Optional[int] = None,
    month: Optional[int] = None,
    months: int = 6,
) -> BudgetAnalyticsOut:
    y, m = _resolve_year_month(user, year, month)
    currency = get_user_currency(user)

    ym_pairs: list[tuple[int, int]] = []
    cur_y, cur_m = y, m
    for _ in range(months):
        ym_pairs.append((cur_y, cur_m))
        cur_m -= 1
        if cur_m == 0:
            cur_m = 12
            cur_y -= 1
    ym_pairs.reverse()

    series: list[BudgetAnalyticsPoint] = []
    for pt_y, pt_m in ym_pairs:
        income, gross_exp, refunds, savings = _monthly_totals(db, user.id, pt_y, pt_m)
        net_exp = gross_exp - refunds
        monthly = db.scalar(
            select(MonthlyBudget).where(
                MonthlyBudget.user_id == user.id,
                MonthlyBudget.year == pt_y,
                MonthlyBudget.month == pt_m,
            )
        )
        limit_val = Decimal(monthly.overall_limit) if monthly is not None else _ZERO
        label = f"{calendar.month_abbr[pt_m]} {pt_y}"
        series.append(
            BudgetAnalyticsPoint(
                year=pt_y,
                month=pt_m,
                label=label,
                income=format_money(income, currency),
                expenses=format_money(net_exp, currency),
                refunds=format_money(refunds, currency),
                savings_contributed=format_money(savings, currency),
                budget_limit=format_money(limit_val, currency),
                net_cash_flow=format_money(income - net_exp, currency),
            )
        )

    summary = get_budget_summary(db, user=user, year=y, month=m)
    return BudgetAnalyticsOut(
        currency=currency,
        months=months,
        series=series,
        category_breakdown=summary.category_breakdown,
    )
