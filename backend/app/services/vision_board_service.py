from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.goal import Goal, VisionBoardItem
from app.models.user import User
from app.schemas.goal import (
    VisionBoardItemCreate,
    VisionBoardItemOut,
    VisionBoardItemUpdate,
    VisionBoardListResponse,
    VisionBoardReorderRequest,
    VisionBoardSort,
)


def _validate_goal_association(
    db: Session, user_id: int, goal_id: Optional[int]
) -> Optional[Goal]:
    if goal_id is None:
        return None
    goal = db.scalar(select(Goal).where(Goal.id == goal_id, Goal.user_id == user_id))
    if goal is None:
        raise AppException(
            code="INVALID_GOAL_ASSOCIATION",
            message="Linked goal was not found.",
            status_code=422,
        )
    return goal


def _get_user_item(
    db: Session, user_id: int, item_id: int, *, lock: bool = False
) -> VisionBoardItem:
    stmt = select(VisionBoardItem).where(
        VisionBoardItem.id == item_id, VisionBoardItem.user_id == user_id
    )
    if lock:
        stmt = stmt.with_for_update()
    item = db.scalar(stmt)
    if item is None:
        raise ResourceNotFoundError(message="Vision board item not found.")
    return item


def _to_item_out(
    item: VisionBoardItem, *, goal_title: Optional[str] = None
) -> VisionBoardItemOut:
    return VisionBoardItemOut(
        id=item.id,
        goal_id=item.goal_id,
        goal_title=goal_title,
        title=item.title,
        affirmation=item.affirmation,
        image_url=item.image_url,
        theme_group=item.theme_group,
        position=int(item.position),
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def list_items(
    db: Session,
    *,
    user: User,
    goal_id: Optional[int] = None,
    theme_group: Optional[str] = None,
    sort: VisionBoardSort = "position_asc",
) -> VisionBoardListResponse:
    where_clauses = [VisionBoardItem.user_id == user.id]
    if goal_id is not None:
        where_clauses.append(VisionBoardItem.goal_id == goal_id)
    if theme_group is not None and theme_group.strip():
        where_clauses.append(VisionBoardItem.theme_group == theme_group.strip())

    if sort == "created_desc":
        order_clauses = (VisionBoardItem.created_at.desc(), VisionBoardItem.id.desc())
    elif sort == "title_asc":
        order_clauses = (VisionBoardItem.title.asc(), VisionBoardItem.id.asc())
    else:
        order_clauses = (VisionBoardItem.position.asc(), VisionBoardItem.id.asc())

    rows = db.scalars(
        select(VisionBoardItem).where(*where_clauses).order_by(*order_clauses)
    ).all()

    goal_ids = list({item.goal_id for item in rows if item.goal_id is not None})
    goal_titles: dict[int, str] = {}
    if goal_ids:
        goal_rows = db.execute(
            select(Goal.id, Goal.title).where(
                Goal.user_id == user.id, Goal.id.in_(goal_ids)
            )
        ).all()
        goal_titles = {int(gid): title for gid, title in goal_rows}

    items = [
        _to_item_out(
            item,
            goal_title=goal_titles.get(item.goal_id) if item.goal_id else None,
        )
        for item in rows
    ]
    return VisionBoardListResponse(items=items, total=len(items))


def create_item(
    db: Session, *, user: User, payload: VisionBoardItemCreate
) -> VisionBoardItemOut:
    linked_goal = _validate_goal_association(db, user.id, payload.goal_id)
    if payload.position is None:
        max_pos = db.scalar(
            select(func.max(VisionBoardItem.position)).where(
                VisionBoardItem.user_id == user.id
            )
        )
        next_position = 0 if max_pos is None else int(max_pos) + 1
    else:
        next_position = payload.position

    item = VisionBoardItem(
        user_id=user.id,
        goal_id=payload.goal_id,
        title=payload.title,
        affirmation=payload.affirmation,
        image_url=payload.image_url,
        theme_group=payload.theme_group,
        position=next_position,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_item_out(
        item, goal_title=linked_goal.title if linked_goal is not None else None
    )


def update_item(
    db: Session, *, user: User, item_id: int, payload: VisionBoardItemUpdate
) -> VisionBoardItemOut:
    item = _get_user_item(db, user.id, item_id, lock=True)
    updates = payload.model_dump(exclude_unset=True)

    linked_goal = None
    if "goal_id" in updates:
        linked_goal = _validate_goal_association(db, user.id, updates["goal_id"])
    elif item.goal_id is not None:
        linked_goal = _validate_goal_association(db, user.id, item.goal_id)

    for field, value in updates.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)
    return _to_item_out(
        item, goal_title=linked_goal.title if linked_goal is not None else None
    )


def delete_item(db: Session, *, user: User, item_id: int) -> None:
    item = _get_user_item(db, user.id, item_id, lock=True)
    db.delete(item)
    db.commit()


def reorder_items(
    db: Session, *, user: User, payload: VisionBoardReorderRequest
) -> list[VisionBoardItemOut]:
    rows = db.scalars(
        select(VisionBoardItem)
        .where(VisionBoardItem.user_id == user.id)
        .order_by(VisionBoardItem.position.asc(), VisionBoardItem.id.asc())
    ).all()
    by_id = {item.id: item for item in rows}

    if set(payload.item_ids) != set(by_id.keys()) or len(payload.item_ids) != len(by_id):
        raise AppException(
            code="INVALID_VISION_BOARD_ORDER",
            message="item_ids must match the user's existing vision board items.",
            status_code=422,
        )

    for idx, iid in enumerate(payload.item_ids):
        by_id[iid].position = idx

    db.commit()

    goal_ids = list({item.goal_id for item in rows if item.goal_id is not None})
    goal_titles: dict[int, str] = {}
    if goal_ids:
        goal_rows = db.execute(
            select(Goal.id, Goal.title).where(
                Goal.user_id == user.id, Goal.id.in_(goal_ids)
            )
        ).all()
        goal_titles = {int(gid): title for gid, title in goal_rows}

    ordered = [by_id[iid] for iid in payload.item_ids]
    for item in ordered:
        db.refresh(item)
    return [
        _to_item_out(
            item,
            goal_title=goal_titles.get(item.goal_id) if item.goal_id else None,
        )
        for item in ordered
    ]
