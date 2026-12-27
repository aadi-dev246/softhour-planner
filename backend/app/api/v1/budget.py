from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.budget import (
    BudgetAnalyticsOut,
    BudgetCategoryCreate,
    BudgetCategoryOut,
    BudgetCategoryUpdate,
    BudgetSummaryOut,
    BudgetTransactionCreate,
    BudgetTransactionListOut,
    BudgetTransactionOut,
    BudgetTransactionUpdate,
    MonthlyBudgetOut,
    MonthlyBudgetUpsert,
    SavingsContributionCreate,
    SavingsContributionOut,
    SavingsContributionUpdate,
    SavingsGoalCreate,
    SavingsGoalOut,
    SavingsGoalUpdate,
)
from app.services import budget_service

router = APIRouter(prefix="/budget", tags=["budget"])


# ---------------------------------------------------------------------------
# Summary & Analytics
# ---------------------------------------------------------------------------

@router.get("/summary", response_model=BudgetSummaryOut)
def get_budget_summary(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetSummaryOut:
    return budget_service.get_budget_summary(db, user=current_user, year=year, month=month)


@router.get("/analytics", response_model=BudgetAnalyticsOut)
def get_budget_analytics(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    months: int = Query(default=6, ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetAnalyticsOut:
    return budget_service.get_budget_analytics(
        db, user=current_user, year=year, month=month, months=months
    )


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

@router.get("/categories", response_model=list[BudgetCategoryOut])
def list_categories(
    type: Optional[Literal["income", "expense"]] = Query(default=None),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[BudgetCategoryOut]:
    items = budget_service.list_categories(
        db,
        user=current_user,
        category_type=type,
        include_archived=include_archived,
    )
    return [BudgetCategoryOut.model_validate(c) for c in items]


@router.post(
    "/categories",
    response_model=BudgetCategoryOut,
    status_code=status.HTTP_201_CREATED,
)
def create_category(
    payload: BudgetCategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetCategoryOut:
    cat = budget_service.create_category(db, user=current_user, payload=payload)
    return BudgetCategoryOut.model_validate(cat)


@router.patch("/categories/{category_id}", response_model=BudgetCategoryOut)
def update_category(
    category_id: int,
    payload: BudgetCategoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetCategoryOut:
    cat = budget_service.update_category(
        db, user=current_user, category_id=category_id, payload=payload
    )
    return BudgetCategoryOut.model_validate(cat)


@router.delete(
    "/categories/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_category(
    category_id: int,
    reassign_to_category_id: Optional[int] = Query(default=None, ge=1),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    budget_service.delete_category(
        db,
        user=current_user,
        category_id=category_id,
        reassign_to_category_id=reassign_to_category_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

@router.get("/transactions", response_model=BudgetTransactionListOut)
def list_transactions(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    type: Optional[Literal["income", "expense", "refund"]] = Query(default=None),
    category_id: Optional[int] = Query(default=None, ge=1),
    payment_method: Optional[
        Literal["cash", "upi", "debit_card", "credit_card", "net_banking", "other"]
    ] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=100),
    sort: Literal["newest", "oldest", "highest_amount", "lowest_amount"] = Query(
        default="newest"
    ),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetTransactionListOut:
    return budget_service.list_transactions(
        db,
        user=current_user,
        year=year,
        month=month,
        start_date=start_date,
        end_date=end_date,
        tx_type=type,
        category_id=category_id,
        payment_method=payment_method,
        search=search,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/transactions",
    response_model=BudgetTransactionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_transaction(
    payload: BudgetTransactionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetTransactionOut:
    return budget_service.create_transaction(db, user=current_user, payload=payload)


@router.patch("/transactions/{transaction_id}", response_model=BudgetTransactionOut)
def update_transaction(
    transaction_id: int,
    payload: BudgetTransactionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetTransactionOut:
    return budget_service.update_transaction(
        db, user=current_user, transaction_id=transaction_id, payload=payload
    )


@router.delete(
    "/transactions/{transaction_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    budget_service.delete_transaction(db, user=current_user, transaction_id=transaction_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Monthly & Category Budgets
# ---------------------------------------------------------------------------

@router.get("/monthly", response_model=MonthlyBudgetOut)
def get_monthly_budget(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthlyBudgetOut:
    return budget_service.get_monthly_budget(db, user=current_user, year=year, month=month)


@router.put("/monthly/{year}/{month}", response_model=MonthlyBudgetOut)
def upsert_monthly_budget(
    year: int,
    month: int,
    payload: MonthlyBudgetUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MonthlyBudgetOut:
    if year < 2000 or year > 2100 or month < 1 or month > 12:
        from app.core.exceptions import AppException

        raise AppException(
            code="INVALID_YEAR_MONTH",
            message="Year must be 2000-2100 and month must be 1-12.",
            status_code=422,
        )
    return budget_service.upsert_monthly_budget(
        db, user=current_user, year=year, month=month, payload=payload
    )


# ---------------------------------------------------------------------------
# Savings Goals & Contributions
# ---------------------------------------------------------------------------

@router.get("/savings-goals", response_model=list[SavingsGoalOut])
def list_savings_goals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SavingsGoalOut]:
    return budget_service.list_savings_goals(db, user=current_user)


@router.post(
    "/savings-goals",
    response_model=SavingsGoalOut,
    status_code=status.HTTP_201_CREATED,
)
def create_savings_goal(
    payload: SavingsGoalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsGoalOut:
    return budget_service.create_savings_goal(db, user=current_user, payload=payload)


@router.patch("/savings-goals/{goal_id}", response_model=SavingsGoalOut)
def update_savings_goal(
    goal_id: int,
    payload: SavingsGoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsGoalOut:
    return budget_service.update_savings_goal(
        db, user=current_user, goal_id=goal_id, payload=payload
    )


@router.delete(
    "/savings-goals/{goal_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_savings_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    budget_service.delete_savings_goal(db, user=current_user, goal_id=goal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/savings-goals/{goal_id}/contributions",
    response_model=list[SavingsContributionOut],
)
def list_contributions(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SavingsContributionOut]:
    return budget_service.list_contributions(db, user=current_user, goal_id=goal_id)


@router.post(
    "/savings-goals/{goal_id}/contributions",
    response_model=SavingsContributionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_contribution(
    goal_id: int,
    payload: SavingsContributionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsContributionOut:
    return budget_service.create_contribution(
        db, user=current_user, goal_id=goal_id, payload=payload
    )


@router.patch(
    "/savings-goals/{goal_id}/contributions/{contribution_id}",
    response_model=SavingsContributionOut,
)
def update_contribution(
    goal_id: int,
    contribution_id: int,
    payload: SavingsContributionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SavingsContributionOut:
    return budget_service.update_contribution(
        db,
        user=current_user,
        goal_id=goal_id,
        contribution_id=contribution_id,
        payload=payload,
    )


@router.delete(
    "/savings-goals/{goal_id}/contributions/{contribution_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_contribution(
    goal_id: int,
    contribution_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    budget_service.delete_contribution(
        db, user=current_user, goal_id=goal_id, contribution_id=contribution_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
