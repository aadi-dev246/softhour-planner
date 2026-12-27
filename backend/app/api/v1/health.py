from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.db.session import check_db_connection
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health check",
    description="Verify API availability and MySQL database connectivity.",
)
def health_check() -> HealthResponse | JSONResponse:
    is_connected, _ = check_db_connection()
    if not is_connected:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "database": "disconnected",
                "environment": settings.ENVIRONMENT,
            },
        )
    return HealthResponse(
        status="ok",
        database="connected",
        environment=settings.ENVIRONMENT,
    )
