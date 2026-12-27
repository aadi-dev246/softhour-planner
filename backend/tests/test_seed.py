import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError

from app.db.seed import ACHIEVEMENTS_SEED, GARDEN_ITEMS_SEED, seed_catalogs
from app.models.garden import (
    AchievementCatalog,
    GardenItemCatalog,
    GardenProfile,
    UserAchievement,
    UserGardenItem,
)
from app.models.user import User


def test_catalog_seed_is_idempotent_and_preserves_user_data(db_session):
    first = seed_catalogs(db_session)
    assert first["garden_items_total"] == len(GARDEN_ITEMS_SEED)
    assert first["garden_items_created"] == len(GARDEN_ITEMS_SEED)
    assert first["achievements_total"] == len(ACHIEVEMENTS_SEED)
    assert first["achievements_created"] == len(ACHIEVEMENTS_SEED)

    # Create a user-owned unlocked item to verify re-seeding never overwrites user data
    user = User(email="seeduser@example.com", password_hash="hash", display_name="Seed User")
    db_session.add(user)
    db_session.flush()
    acorn = db_session.scalar(
        select(GardenItemCatalog).where(GardenItemCatalog.slug == "starter-acorn")
    )
    assert acorn is not None
    db_session.add(
        UserGardenItem(user_id=user.id, item_id=acorn.id, is_placed=True, slot_position="left-1")
    )
    first_seed = db_session.scalar(
        select(AchievementCatalog).where(AchievementCatalog.slug == "first-seed-planted")
    )
    assert first_seed is not None
    db_session.add(UserAchievement(user_id=user.id, achievement_id=first_seed.id))
    db_session.commit()

    second = seed_catalogs(db_session)
    assert second["garden_items_created"] == 0
    assert second["achievements_created"] == 0

    item_count = db_session.scalar(select(func.count()).select_from(GardenItemCatalog))
    ach_count = db_session.scalar(select(func.count()).select_from(AchievementCatalog))
    assert item_count == len(GARDEN_ITEMS_SEED)
    assert ach_count == len(ACHIEVEMENTS_SEED)

    user_item = db_session.scalar(
        select(UserGardenItem).where(UserGardenItem.user_id == user.id)
    )
    assert user_item is not None
    assert user_item.is_placed is True
    assert user_item.slot_position == "left-1"

    user_ach = db_session.scalar(
        select(UserAchievement).where(
            UserAchievement.user_id == user.id,
            UserAchievement.achievement_id == first_seed.id,
        )
    )
    assert user_ach is not None


def test_seasonal_catalog_items_profile_defaults_and_constraints(db_session):
    seed_catalogs(db_session)

    # Starter items retain season='all' and new seasonal items carry expected seasons
    starter = db_session.scalar(
        select(GardenItemCatalog).where(GardenItemCatalog.slug == "starter-acorn")
    )
    assert starter is not None and starter.season == "all"

    expected_seasons = {
        "spring-cherry-blossom": "spring",
        "summer-firefly-jar": "summer",
        "autumn-mushroom-cluster": "autumn",
        "winter-snowdrop": "winter",
        "winter-frost-crystal": "winter",
    }
    for slug, season in expected_seasons.items():
        item = db_session.scalar(
            select(GardenItemCatalog).where(GardenItemCatalog.slug == slug)
        )
        assert item is not None
        assert item.season == season

    # Default GardenProfile.season_theme is 'meadow'
    user = User(email="seasoncheck@example.com", password_hash="hash", display_name="Season User")
    db_session.add(user)
    db_session.flush()
    profile = GardenProfile(user_id=user.id)
    db_session.add(profile)
    db_session.commit()
    db_session.refresh(profile)
    assert profile.season_theme == "meadow"

    # Invalid profile season_theme rejected by DB CheckConstraint
    profile.season_theme = "monsoon"
    with pytest.raises(OperationalError, match="ck_garden_profiles_season_theme"):
        db_session.commit()
    db_session.rollback()

    # Invalid catalog season rejected by DB CheckConstraint
    with pytest.raises(OperationalError, match="ck_garden_items_season"):
        db_session.add(
            GardenItemCatalog(
                slug="bad-season-item",
                name="Bad Season",
                category="decoration",
                season="invalid",
                unlock_points=10,
                asset_key="bad_season",
            )
        )
        db_session.commit()
    db_session.rollback()
