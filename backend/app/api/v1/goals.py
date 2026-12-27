from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.goal import (
    GoalCreate,
    GoalDetailOut,
    GoalHorizon,
    GoalListResponse,
    GoalMilestoneCreate,
    GoalMilestoneOut,
    GoalMilestoneUpdate,
    GoalOut,
    GoalSort,
    GoalsSummaryOut,
    GoalStatus,
    GoalUpdate,
    MilestoneReorderRequest,
    VisionBoardItemCreate,
    VisionBoardItemOut,
    VisionBoardItemUpdate,
    VisionBoardListResponse,
    VisionBoardReorderRequest,
    VisionBoardSort,
)
from app.services import goal_service, vision_board_service

goals_router = APIRouter(prefix="/goals", tags=["Goals"])
vision_board_router = APIRouter(prefix="/vision-board", tags=["Vision Board"])


@goals_router.get(
    "/summary",
    response_model=GoalsSummaryOut,
    summary="Get lightweight goals and vision board summary",
)
def get_goals_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalsSummaryOut:
    return goal_service.get_goals_summary(db, user=current_user)


@goals_router.get(
    "",
    response_model=GoalListResponse,
    summary="List goals for the authenticated user",
)
def list_goals(
    status_filter: Optional[GoalStatus] = Query(default=None, alias="status"),
    horizon: Optional[GoalHorizon] = Query(default=None),
    category: Optional[str] = Query(default=None, max_length=80),
    q: Optional[str] = Query(default=None, max_length=200),
    include_archived: bool = Query(default=False),
    archived_only: bool = Query(default=False),
    sort: GoalSort = Query(default="updated_desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalListResponse:
    return goal_service.list_goals(
        db,
        user=current_user,
        status=status_filter,
        horizon=horizon,
        category=category,
        q=q,
        include_archived=include_archived,
        archived_only=archived_only,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@goals_router.post(
    "",
    response_model=GoalOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new goal",
)
def create_goal(
    payload: GoalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.create_goal(db, user=current_user, payload=payload)


@goals_router.get(
    "/{goal_id}",
    response_model=GoalDetailOut,
    summary="Get goal detail with milestones and linked tasks/habits",
)
def get_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalDetailOut:
    return goal_service.get_goal_detail(db, user=current_user, goal_id=goal_id)


@goals_router.patch(
    "/{goal_id}",
    response_model=GoalOut,
    summary="Update a goal",
)
def update_goal(
    goal_id: int,
    payload: GoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.update_goal(
        db, user=current_user, goal_id=goal_id, payload=payload
    )


@goals_router.delete(
    "/{goal_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a goal",
)
def delete_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    goal_service.delete_goal(db, user=current_user, goal_id=goal_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@goals_router.post(
    "/{goal_id}/complete",
    response_model=GoalOut,
    summary="Explicitly mark a goal as completed",
)
def complete_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.complete_goal(db, user=current_user, goal_id=goal_id)


@goals_router.post(
    "/{goal_id}/reopen",
    response_model=GoalOut,
    summary="Reopen a completed goal back to active",
)
def reopen_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.reopen_goal(db, user=current_user, goal_id=goal_id)


@goals_router.post(
    "/{goal_id}/archive",
    response_model=GoalOut,
    summary="Archive a goal while preserving its active/completed status",
)
def archive_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.archive_goal(db, user=current_user, goal_id=goal_id)


@goals_router.post(
    "/{goal_id}/restore",
    response_model=GoalOut,
    summary="Restore an archived goal with its preserved status",
)
def restore_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    return goal_service.restore_goal(db, user=current_user, goal_id=goal_id)


@goals_router.post(
    "/{goal_id}/milestones",
    response_model=GoalMilestoneOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a milestone on a goal",
)
def create_milestone(
    goal_id: int,
    payload: GoalMilestoneCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalMilestoneOut:
    return goal_service.create_milestone(
        db, user=current_user, goal_id=goal_id, payload=payload
    )


@goals_router.patch(
    "/{goal_id}/milestones/reorder",
    response_model=list[GoalMilestoneOut],
    summary="Reorder milestones within a goal",
)
def reorder_milestones(
    goal_id: int,
    payload: MilestoneReorderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[GoalMilestoneOut]:
    return goal_service.reorder_milestones(
        db, user=current_user, goal_id=goal_id, payload=payload
    )


@goals_router.patch(
    "/{goal_id}/milestones/{milestone_id}",
    response_model=GoalMilestoneOut,
    summary="Update or toggle completion of a milestone",
)
def update_milestone(
    goal_id: int,
    milestone_id: int,
    payload: GoalMilestoneUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalMilestoneOut:
    return goal_service.update_milestone(
        db,
        user=current_user,
        goal_id=goal_id,
        milestone_id=milestone_id,
        payload=payload,
    )


@goals_router.delete(
    "/{goal_id}/milestones/{milestone_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a milestone from a goal",
)
def delete_milestone(
    goal_id: int,
    milestone_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    goal_service.delete_milestone(
        db, user=current_user, goal_id=goal_id, milestone_id=milestone_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@vision_board_router.get(
    "",
    response_model=VisionBoardListResponse,
    summary="List vision board items for the authenticated user",
)
def list_vision_board_items(
    goal_id: Optional[int] = Query(default=None, ge=1),
    theme_group: Optional[str] = Query(default=None, max_length=60),
    sort: VisionBoardSort = Query(default="position_asc"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VisionBoardListResponse:
    return vision_board_service.list_items(
        db, user=current_user, goal_id=goal_id, theme_group=theme_group, sort=sort
    )


@vision_board_router.post(
    "",
    response_model=VisionBoardItemOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a vision board item",
)
def create_vision_board_item(
    payload: VisionBoardItemCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VisionBoardItemOut:
    return vision_board_service.create_item(db, user=current_user, payload=payload)


@vision_board_router.patch(
    "/reorder",
    response_model=list[VisionBoardItemOut],
    summary="Reorder vision board items",
)
def reorder_vision_board_items(
    payload: VisionBoardReorderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[VisionBoardItemOut]:
    return vision_board_service.reorder_items(db, user=current_user, payload=payload)


@vision_board_router.patch(
    "/{item_id}",
    response_model=VisionBoardItemOut,
    summary="Update a vision board item",
)
def update_vision_board_item(
    item_id: int,
    payload: VisionBoardItemUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VisionBoardItemOut:
    return vision_board_service.update_item(
        db, user=current_user, item_id=item_id, payload=payload
    )


@vision_board_router.delete(
    "/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a vision board item",
)
def delete_vision_board_item(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    vision_board_service.delete_item(db, user=current_user, item_id=item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
