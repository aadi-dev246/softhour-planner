from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.task import TaskCreate, TaskOut, TaskUpdate
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get(
    "",
    response_model=list[TaskOut],
    summary="List tasks with status, priority, category, and search filters",
)
def list_tasks(
    filter_type: Literal["today", "upcoming", "all", "completed"] = Query(
        default="all", alias="filter"
    ),
    priority: Optional[Literal["low", "medium", "high"]] = Query(default=None),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TaskOut]:
    return task_service.list_tasks(
        db,
        user=current_user,
        filter_type=filter_type,
        priority=priority,
        category=category,
        search=search,
    )


@router.post(
    "",
    response_model=TaskOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new task",
)
def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskOut:
    return task_service.create_task(db, user=current_user, payload=payload)


@router.patch(
    "/{task_id}",
    response_model=TaskOut,
    summary="Update task fields or completion status",
)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskOut:
    return task_service.update_task(
        db,
        user=current_user,
        task_id=task_id,
        payload=payload,
    )


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a task",
)
def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    task_service.delete_task(db, user=current_user, task_id=task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
