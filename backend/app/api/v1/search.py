from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.exceptions import AppException
from app.models.user import User
from app.schemas.search import UnifiedSearchResponse
from app.services import search_service

router = APIRouter(prefix="/search", tags=["Search"])


@router.get(
    "",
    response_model=UnifiedSearchResponse,
    summary="Unified user-scoped search across non-sensitive planner modules",
)
def search(
    q: str = Query(..., description="Search query (2 to 100 characters after trimming)."),
    limit: int = Query(default=5, ge=1, le=10, description="Max results per category."),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UnifiedSearchResponse:
    cleaned = q.strip()
    if len(cleaned) < 2 or len(cleaned) > 100:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Search query must be between 2 and 100 non-whitespace characters.",
            status_code=422,
        )
    return search_service.unified_search(
        db,
        user=current_user,
        query=cleaned,
        limit=limit,
    )
