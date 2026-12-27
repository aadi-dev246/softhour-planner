from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.budget import router as budget_router
from app.api.v1.calendar import router as calendar_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.export import router as export_router
from app.api.v1.garden import router as garden_router
from app.api.v1.goals import goals_router, vision_board_router
from app.api.v1.habits import router as habits_router
from app.api.v1.health import router as health_router
from app.api.v1.reading import router as reading_router
from app.api.v1.search import router as search_router
from app.api.v1.tasks import router as tasks_router
from app.api.v1.users import router as users_router
from app.api.v1.wellness import router as wellness_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(habits_router)
api_router.include_router(tasks_router)
api_router.include_router(calendar_router)
api_router.include_router(dashboard_router)
api_router.include_router(garden_router)
api_router.include_router(wellness_router)
api_router.include_router(budget_router)
api_router.include_router(reading_router)
api_router.include_router(goals_router)
api_router.include_router(vision_board_router)
api_router.include_router(export_router)
api_router.include_router(search_router)
