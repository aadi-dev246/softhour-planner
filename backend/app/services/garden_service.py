from datetime import timedelta
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.datetime_utils import utc_now_naive
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.garden import (
    AchievementCatalog,
    GardenItemCatalog,
    GardenPointEvent,
    GardenProfile,
    UserAchievement,
    UserGardenItem,
)
from app.models.habit import HabitLog
from app.models.task import Task
from app.models.user import User
from app.schemas.garden import (
    GardenAchievementOut,
    GardenAwardSummary,
    GardenItemOut,
    GardenItemPlacementUpdate,
    GardenOverviewOut,
    GardenPointEventOut,
    GardenPreferencesOut,
    GardenPreferencesUpdate,
    GardenShakeOut,
)

# Central reward amounts (server-side only)
REWARD_POINTS = {
    "task_complete": 10,
    "habit_log": 15,
    "book_complete": 25,
    "goal_complete": 30,
}

# (stage, min_points, name)
TREE_STAGES = [
    (1, 0, "Seedling"),
    (2, 100, "Sprout"),
    (3, 300, "Young Sapling"),
    (4, 700, "Blooming Tree"),
    (5, 1500, "Ancient Canopy"),
]

SHAKE_COOLDOWN_SECONDS = 5

NATURE_AFFIRMATIONS = [
    "Small daily steps grow sturdy roots.",
    "Consistency is gentle, never rushed.",
    "Your garden thrives at its own peaceful pace.",
    "Even quiet days nourish the soil.",
]


def get_stage_info(total_points: int) -> tuple[int, str, Optional[int]]:
    """Return (tree_stage, stage_name, next_stage_points) for cumulative points."""
    current_stage = 1
    current_name = "Seedling"
    next_points: Optional[int] = 100

    for idx, (stage, min_pts, name) in enumerate(TREE_STAGES):
        if total_points >= min_pts:
            current_stage = stage
            current_name = name
            next_points = TREE_STAGES[idx + 1][1] if idx + 1 < len(TREE_STAGES) else None

    return current_stage, current_name, next_points


def _get_or_create_locked_profile(db: Session, user_id: int) -> GardenProfile:
    """Lock the user's GardenProfile row FOR UPDATE, creating it safely if missing."""
    profile = db.scalar(
        select(GardenProfile)
        .where(GardenProfile.user_id == user_id)
        .with_for_update()
    )
    if profile is not None:
        return profile

    try:
        with db.begin_nested():
            db.add(GardenProfile(user_id=user_id, total_points=0, tree_stage=1))
            db.flush()
    except IntegrityError:
        pass

    profile = db.scalar(
        select(GardenProfile)
        .where(GardenProfile.user_id == user_id)
        .with_for_update()
    )
    assert profile is not None
    return profile


def _unlock_eligible_items(db: Session, user_id: int, total_points: int) -> list[str]:
    """Unlock any catalog items whose unlock_points <= total_points."""
    eligible = db.scalars(
        select(GardenItemCatalog).where(GardenItemCatalog.unlock_points <= total_points)
    ).all()
    if not eligible:
        return []

    existing_ids = set(
        db.scalars(
            select(UserGardenItem.item_id).where(UserGardenItem.user_id == user_id)
        ).all()
    )

    newly_unlocked: list[str] = []
    for item in eligible:
        if item.id in existing_ids:
            continue
        try:
            with db.begin_nested():
                db.add(UserGardenItem(user_id=user_id, item_id=item.id, is_placed=False))
                db.flush()
            newly_unlocked.append(item.slug)
        except IntegrityError:
            pass
    return newly_unlocked


def _compute_achievement_progress(
    db: Session,
    user_id: int,
    profile: GardenProfile,
) -> dict[str, int]:
    tasks_completed = int(
        db.scalar(
            select(func.count(Task.id)).where(
                Task.user_id == user_id,
                Task.status == "done",
            )
        )
        or 0
    )
    habit_days = int(
        db.scalar(
            select(func.count(func.distinct(HabitLog.log_date))).where(
                HabitLog.user_id == user_id,
                HabitLog.is_completed.is_(True),
            )
        )
        or 0
    )
    books_completed = int(
        db.scalar(
            select(func.count(GardenPointEvent.id)).where(
                GardenPointEvent.user_id == user_id,
                GardenPointEvent.source_type == "reading",
                GardenPointEvent.event_key.like("reading_complete:%"),
            )
        )
        or 0
    )
    goals_completed = int(
        db.scalar(
            select(func.count(GardenPointEvent.id)).where(
                GardenPointEvent.user_id == user_id,
                GardenPointEvent.source_type == "goal",
                GardenPointEvent.event_key.like("goal_complete:%"),
            )
        )
        or 0
    )
    items_unlocked = int(
        db.scalar(
            select(func.count(UserGardenItem.id)).where(
                UserGardenItem.user_id == user_id,
            )
        )
        or 0
    )
    items_placed = int(
        db.scalar(
            select(func.count(UserGardenItem.id))
            .join(GardenItemCatalog, GardenItemCatalog.id == UserGardenItem.item_id)
            .where(
                UserGardenItem.user_id == user_id,
                UserGardenItem.is_placed.is_(True),
                GardenItemCatalog.category == "decoration",
            )
        )
        or 0
    )
    return {
        "total_points": int(profile.total_points),
        "tree_stage": int(profile.tree_stage),
        "tasks_completed": tasks_completed,
        "habit_days": habit_days,
        "books_completed": books_completed,
        "goals_completed": goals_completed,
        "items_unlocked": items_unlocked,
        "items_placed": items_placed,
    }


def _evaluate_achievements_once(
    db: Session,
    user_id: int,
    profile: GardenProfile,
) -> tuple[list[str], int]:
    """Non-recursively evaluate and unlock achievements + deterministic bonus points."""
    catalog = db.scalars(select(AchievementCatalog)).all()
    if not catalog:
        return [], 0

    existing_ids = set(
        db.scalars(
            select(UserAchievement.achievement_id).where(
                UserAchievement.user_id == user_id
            )
        ).all()
    )
    progress = _compute_achievement_progress(db, user_id, profile)

    newly_unlocked: list[str] = []
    bonus_total = 0

    for ach in catalog:
        if ach.id in existing_ids:
            continue
        current_val = progress.get(ach.criteria_type, 0)
        if current_val < ach.criteria_target:
            continue

        try:
            with db.begin_nested():
                db.add(UserAchievement(user_id=user_id, achievement_id=ach.id))
                db.flush()
        except IntegrityError:
            continue

        newly_unlocked.append(ach.slug)

        if ach.bonus_points > 0:
            bonus_event = GardenPointEvent(
                user_id=user_id,
                source_type="achievement",
                source_id=ach.id,
                event_key=f"achievement:{ach.slug}",
                points=ach.bonus_points,
                description=f"Achievement unlocked: {ach.title}",
            )
            try:
                with db.begin_nested():
                    db.add(bonus_event)
                    db.flush()
                profile.total_points += ach.bonus_points
                stage, _, _ = get_stage_info(profile.total_points)
                profile.tree_stage = stage
                bonus_total += ach.bonus_points
            except IntegrityError:
                pass

    return newly_unlocked, bonus_total


def award_points(
    db: Session,
    *,
    user_id: int,
    source_type: str,
    source_id: Optional[int],
    event_key: str,
    points: int,
    description: str,
) -> GardenAwardSummary:
    """Award GP inside the caller's active DB transaction (never commits independently)."""
    profile = _get_or_create_locked_profile(db, user_id)

    if points <= 0:
        stage, stage_name, _ = get_stage_info(profile.total_points)
        return GardenAwardSummary(
            points_awarded=0,
            total_points=profile.total_points,
            tree_stage=stage,
            stage_name=stage_name,
        )

    event = GardenPointEvent(
        user_id=user_id,
        source_type=source_type,
        source_id=source_id,
        event_key=event_key,
        points=points,
        description=description[:200],
    )
    try:
        with db.begin_nested():
            db.add(event)
            db.flush()
    except IntegrityError:
        stage, stage_name, _ = get_stage_info(profile.total_points)
        return GardenAwardSummary(
            points_awarded=0,
            total_points=profile.total_points,
            tree_stage=stage,
            stage_name=stage_name,
        )

    profile.total_points += points
    stage, stage_name, _ = get_stage_info(profile.total_points)
    profile.tree_stage = stage

    unlocked_items = _unlock_eligible_items(db, user_id, profile.total_points)
    unlocked_achievements, bonus_pts = _evaluate_achievements_once(db, user_id, profile)
    if bonus_pts > 0:
        more_items = _unlock_eligible_items(db, user_id, profile.total_points)
        unlocked_items.extend(more_items)
        if more_items:
            more_achs, extra_bonus = _evaluate_achievements_once(db, user_id, profile)
            unlocked_achievements.extend(more_achs)
            bonus_pts += extra_bonus

    stage, stage_name, _ = get_stage_info(profile.total_points)
    return GardenAwardSummary(
        points_awarded=points + bonus_pts,
        total_points=profile.total_points,
        tree_stage=stage,
        stage_name=stage_name,
        newly_unlocked_items=unlocked_items,
        newly_unlocked_achievements=unlocked_achievements,
    )


def get_garden_overview(db: Session, *, user: User) -> GardenOverviewOut:
    profile = _get_or_create_locked_profile(db, user.id)
    _unlock_eligible_items(db, user.id, profile.total_points)
    db.commit()

    stage, stage_name, next_stage_points = get_stage_info(profile.total_points)

    catalog_items = db.scalars(
        select(GardenItemCatalog).order_by(
            GardenItemCatalog.unlock_points.asc(), GardenItemCatalog.id.asc()
        )
    ).all()
    user_items = db.scalars(
        select(UserGardenItem).where(UserGardenItem.user_id == user.id)
    ).all()
    user_item_map = {ui.item_id: ui for ui in user_items}

    items_out: list[GardenItemOut] = []
    unlocked_out: list[GardenItemOut] = []
    for item in catalog_items:
        ui = user_item_map.get(item.id)
        out = GardenItemOut(
            id=item.id,
            slug=item.slug,
            name=item.name,
            category=item.category,
            season=item.season,
            unlock_points=item.unlock_points,
            description=item.description,
            asset_key=item.asset_key,
            is_unlocked=ui is not None,
            is_placed=bool(ui and ui.is_placed),
            slot_position=ui.slot_position if ui else None,
            unlocked_at=ui.unlocked_at if ui else None,
        )
        items_out.append(out)
        if ui is not None:
            unlocked_out.append(out)

    ach_catalog = db.scalars(
        select(AchievementCatalog).order_by(AchievementCatalog.id.asc())
    ).all()
    user_achs = db.scalars(
        select(UserAchievement).where(UserAchievement.user_id == user.id)
    ).all()
    user_ach_map = {ua.achievement_id: ua for ua in user_achs}
    progress_map = _compute_achievement_progress(db, user.id, profile)

    ach_out = [
        GardenAchievementOut(
            id=ach.id,
            slug=ach.slug,
            title=ach.title,
            description=ach.description,
            badge_icon=ach.badge_icon,
            criteria_type=ach.criteria_type,
            criteria_target=ach.criteria_target,
            bonus_points=ach.bonus_points,
            is_unlocked=ach.id in user_ach_map,
            current_progress=progress_map.get(ach.criteria_type, 0),
            unlocked_at=user_ach_map[ach.id].unlocked_at if ach.id in user_ach_map else None,
        )
        for ach in ach_catalog
    ]

    recent_events = db.scalars(
        select(GardenPointEvent)
        .where(GardenPointEvent.user_id == user.id)
        .order_by(GardenPointEvent.created_at.desc(), GardenPointEvent.id.desc())
        .limit(20)
    ).all()

    return GardenOverviewOut(
        total_points=profile.total_points,
        tree_stage=stage,
        stage_name=stage_name,
        season_theme=profile.season_theme,
        next_stage_points=next_stage_points,
        last_shaken_at=profile.last_shaken_at,
        catalog_items=items_out,
        unlocked_items=unlocked_out,
        achievements=ach_out,
        recent_events=[GardenPointEventOut.model_validate(e) for e in recent_events],
    )


def shake_tree(db: Session, *, user: User) -> GardenShakeOut:
    profile = _get_or_create_locked_profile(db, user.id)
    now = utc_now_naive()

    if (
        profile.last_shaken_at is not None
        and (now - profile.last_shaken_at) < timedelta(seconds=SHAKE_COOLDOWN_SECONDS)
    ):
        db.rollback()
        raise AppException(
            code="RATE_LIMITED",
            message="Please wait a moment before shaking your tree again.",
            status_code=429,
        )

    profile.last_shaken_at = now
    db.commit()

    idx = profile.total_points % len(NATURE_AFFIRMATIONS)
    stage, _, _ = get_stage_info(profile.total_points)
    return GardenShakeOut(
        message=NATURE_AFFIRMATIONS[idx],
        shaken_at=now,
        tree_stage=stage,
        total_points=profile.total_points,
    )


def update_garden_preferences(
    db: Session,
    *,
    user: User,
    payload: GardenPreferencesUpdate,
) -> GardenPreferencesOut:
    profile = _get_or_create_locked_profile(db, user.id)
    profile.season_theme = payload.season_theme
    db.commit()
    db.refresh(profile)
    return GardenPreferencesOut(season_theme=profile.season_theme)


def update_item_placement(
    db: Session,
    *,
    user: User,
    item_id: int,
    payload: GardenItemPlacementUpdate,
) -> GardenItemOut:
    profile = _get_or_create_locked_profile(db, user.id)
    user_items = db.scalars(
        select(UserGardenItem)
        .where(UserGardenItem.user_id == user.id)
        .with_for_update()
    ).all()
    user_item = next((ui for ui in user_items if ui.item_id == item_id), None)
    if user_item is None:
        db.rollback()
        raise ResourceNotFoundError(message="Unlocked garden item not found.")

    catalog_item = db.scalar(
        select(GardenItemCatalog).where(GardenItemCatalog.id == item_id)
    )
    assert catalog_item is not None

    if not payload.is_placed:
        user_item.is_placed = False
        user_item.slot_position = None
    else:
        target_slot = payload.slot_position
        assert target_slot is not None
        occupant = next(
            (
                ui
                for ui in user_items
                if ui.id != user_item.id
                and ui.is_placed
                and ui.slot_position == target_slot
            ),
            None,
        )
        if occupant is not None:
            if user_item.is_placed and user_item.slot_position:
                occupant.slot_position = user_item.slot_position
                occupant.is_placed = True
            else:
                occupant.is_placed = False
                occupant.slot_position = None
        user_item.is_placed = True
        user_item.slot_position = target_slot

    garden_award = None
    try:
        db.flush()
        unlocked_achs, bonus_pts = _evaluate_achievements_once(db, user.id, profile)
        unlocked_items: list[str] = []
        if bonus_pts > 0:
            unlocked_items = _unlock_eligible_items(db, user.id, profile.total_points)
            if unlocked_items:
                more_achs, extra_bonus = _evaluate_achievements_once(db, user.id, profile)
                unlocked_achs.extend(more_achs)
                bonus_pts += extra_bonus
        if bonus_pts > 0 or unlocked_achs or unlocked_items:
            stage, stage_name, _ = get_stage_info(profile.total_points)
            garden_award = GardenAwardSummary(
                points_awarded=bonus_pts,
                total_points=profile.total_points,
                tree_stage=stage,
                stage_name=stage_name,
                newly_unlocked_items=unlocked_items,
                newly_unlocked_achievements=unlocked_achs,
            )
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(user_item)

    return GardenItemOut(
        id=catalog_item.id,
        slug=catalog_item.slug,
        name=catalog_item.name,
        category=catalog_item.category,
        season=catalog_item.season,
        unlock_points=catalog_item.unlock_points,
        description=catalog_item.description,
        asset_key=catalog_item.asset_key,
        is_unlocked=True,
        is_placed=user_item.is_placed,
        slot_position=user_item.slot_position,
        unlocked_at=user_item.unlocked_at,
        garden_award=garden_award,
    )
