from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.garden import (
    GardenItemOut,
    GardenItemPlacementUpdate,
    GardenOverviewOut,
    GardenPreferencesOut,
    GardenPreferencesUpdate,
    GardenShakeOut,
)
from app.services import garden_service

router = APIRouter(prefix="/garden", tags=["Growth Garden"])


@router.get(
    "",
    response_model=GardenOverviewOut,
    summary="Get Growth Garden state, catalog items, achievements, and GP ledger",
)
def get_garden(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GardenOverviewOut:
    return garden_service.get_garden_overview(db, user=current_user)


@router.post(
    "/shake",
    response_model=GardenShakeOut,
    summary="Trigger interactive tree shake with nature affirmation (0 GP, rate-limited)",
)
def shake_tree(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GardenShakeOut:
    return garden_service.shake_tree(db, user=current_user)


@router.patch(
    "/preferences",
    response_model=GardenPreferencesOut,
    summary="Update the authenticated user's Garden seasonal theme preference",
)
def update_garden_preferences(
    payload: GardenPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GardenPreferencesOut:
    return garden_service.update_garden_preferences(
        db, user=current_user, payload=payload
    )


@router.patch(
    "/items/{item_id}/placement",
    response_model=GardenItemOut,
    summary="Toggle placement of an unlocked garden item",
)
def update_item_placement(
    item_id: int,
    payload: GardenItemPlacementUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GardenItemOut:
    return garden_service.update_item_placement(
        db,
        user=current_user,
        item_id=item_id,
        payload=payload,
    )
