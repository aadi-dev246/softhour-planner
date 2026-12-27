from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.garden import AchievementCatalog, GardenItemCatalog

GARDEN_ITEMS_SEED = [
    {
        "slug": "starter-acorn",
        "name": "Starter Acorn",
        "category": "seed",
        "unlock_points": 0,
        "description": "A humble oak acorn ready to take root in your quiet meadow.",
        "asset_key": "seed_acorn",
    },
    {
        "slug": "meadow-daisy",
        "name": "Meadow Daisy",
        "category": "flower",
        "unlock_points": 50,
        "description": "Soft white petals that brighten the base of your tree.",
        "asset_key": "flower_daisy",
    },
    {
        "slug": "mossy-stone",
        "name": "Mossy Stepping Stone",
        "category": "decoration",
        "unlock_points": 100,
        "description": "A smooth river stone covered in velvet green moss.",
        "asset_key": "deco_stone",
    },
    {
        "slug": "lavender-sprig",
        "name": "Lavender Sprig",
        "category": "flower",
        "unlock_points": 200,
        "description": "Calming purple blooms that sway in the evening breeze.",
        "asset_key": "flower_lavender",
    },
    {
        "slug": "warm-lantern",
        "name": "Warm Garden Lantern",
        "category": "decoration",
        "unlock_points": 350,
        "description": "A gentle amber lantern that glows softly at dusk.",
        "asset_key": "deco_lantern",
    },
    {
        "slug": "songbird-perch",
        "name": "Songbird Perch",
        "category": "decoration",
        "unlock_points": 550,
        "description": "A small wooden perch welcoming morning songbirds.",
        "asset_key": "deco_songbird",
    },
    {
        "slug": "moonlight-fern",
        "name": "Moonlight Fern",
        "category": "flower",
        "unlock_points": 800,
        "description": "Silver-tipped fern fronds that shimmer under Twilight Plum skies.",
        "asset_key": "flower_fern",
    },
    {
        "slug": "wooden-bench",
        "name": "Cedar Garden Bench",
        "category": "decoration",
        "season": "all",
        "unlock_points": 1200,
        "description": "A peaceful resting bench beneath the ancient canopy.",
        "asset_key": "deco_bench",
    },
    {
        "slug": "spring-cherry-blossom",
        "name": "Spring Cherry Blossom",
        "category": "flower",
        "season": "spring",
        "unlock_points": 225,
        "description": "Delicate pink blossoms that drift softly in the spring breeze.",
        "asset_key": "flower_cherry_blossom",
    },
    {
        "slug": "summer-firefly-jar",
        "name": "Summer Firefly Jar",
        "category": "decoration",
        "season": "summer",
        "unlock_points": 275,
        "description": "A warm glass jar aglow with gentle evening fireflies.",
        "asset_key": "deco_firefly_jar",
    },
    {
        "slug": "autumn-mushroom-cluster",
        "name": "Autumn Mushroom Cluster",
        "category": "decoration",
        "season": "autumn",
        "unlock_points": 450,
        "description": "A cozy cluster of woodland toadstools nestled by the roots.",
        "asset_key": "deco_mushrooms",
    },
    {
        "slug": "winter-snowdrop",
        "name": "Winter Snowdrop",
        "category": "flower",
        "season": "winter",
        "unlock_points": 650,
        "description": "Quiet white winter blooms that thrive in crisp morning air.",
        "asset_key": "flower_snowdrop",
    },
    {
        "slug": "winter-frost-crystal",
        "name": "Winter Frost Crystal",
        "category": "decoration",
        "season": "winter",
        "unlock_points": 950,
        "description": "A shimmering ice crystal catching twilight reflections.",
        "asset_key": "deco_frost_crystal",
    },
]

ACHIEVEMENTS_SEED = [
    {
        "slug": "first-seed-planted",
        "title": "First Seed Planted",
        "description": "Earn your first 10 Growth Points through mindful activity.",
        "badge_icon": "sprout",
        "criteria_type": "total_points",
        "criteria_target": 10,
        "bonus_points": 10,
    },
    {
        "slug": "steady-hands",
        "title": "Steady Hands",
        "description": "Complete 10 tasks in your Softhour workspace.",
        "badge_icon": "check-circle",
        "criteria_type": "tasks_completed",
        "criteria_target": 10,
        "bonus_points": 25,
    },
    {
        "slug": "gentle-rhythm-7",
        "title": "7-Day Gentle Rhythm",
        "description": "Tend habits on 7 separate days without losing your calm.",
        "badge_icon": "leaf",
        "criteria_type": "habit_days",
        "criteria_target": 7,
        "bonus_points": 30,
    },
    {
        "slug": "rising-sapling",
        "title": "Rising Sapling",
        "description": "Grow your tree to Stage 3 (Young Sapling).",
        "badge_icon": "tree-pine",
        "criteria_type": "tree_stage",
        "criteria_target": 3,
        "bonus_points": 40,
    },
    {
        "slug": "ancient-canopy",
        "title": "Ancient Canopy",
        "description": "Reach the highest tree stage (Stage 5) in your Growth Garden.",
        "badge_icon": "sparkles",
        "criteria_type": "tree_stage",
        "criteria_target": 5,
        "bonus_points": 100,
    },
    {
        "slug": "first-book-completed",
        "title": "First Chapter Closed",
        "description": "Complete your first book in your Reading Library.",
        "badge_icon": "book-open",
        "criteria_type": "books_completed",
        "criteria_target": 1,
        "bonus_points": 15,
    },
    {
        "slug": "avid-reader",
        "title": "Avid Reader",
        "description": "Complete 5 books in your Reading Library.",
        "badge_icon": "library",
        "criteria_type": "books_completed",
        "criteria_target": 5,
        "bonus_points": 50,
    },
    {
        "slug": "dream-builder",
        "title": "Dream Builder",
        "description": "Complete your first personal goal.",
        "badge_icon": "compass",
        "criteria_type": "goals_completed",
        "criteria_target": 1,
        "bonus_points": 20,
    },
    {
        "slug": "blooming-grove",
        "title": "Blooming Grove",
        "description": "Grow your tree to Stage 4 (Blooming Tree).",
        "badge_icon": "flower-2",
        "criteria_type": "tree_stage",
        "criteria_target": 4,
        "bonus_points": 60,
    },
    {
        "slug": "curated-meadow",
        "title": "Curated Meadow",
        "description": "Unlock 5 decorations or flowers in your Growth Garden.",
        "badge_icon": "sparkles",
        "criteria_type": "items_unlocked",
        "criteria_target": 5,
        "bonus_points": 25,
    },
    {
        "slug": "garden-decorator",
        "title": "Garden Decorator",
        "description": "Place 3 decorations in your Growth Garden scene.",
        "badge_icon": "map-pin",
        "criteria_type": "items_placed",
        "criteria_target": 3,
        "bonus_points": 20,
    },
    {
        "slug": "dedicated-planner",
        "title": "Dedicated Planner",
        "description": "Complete 25 tasks in your Softhour workspace.",
        "badge_icon": "check-square",
        "criteria_type": "tasks_completed",
        "criteria_target": 25,
        "bonus_points": 40,
    },
    {
        "slug": "habit-keeper-30",
        "title": "Monthly Habit Keeper",
        "description": "Tend habits on 30 separate days.",
        "badge_icon": "calendar",
        "criteria_type": "habit_days",
        "criteria_target": 30,
        "bonus_points": 60,
    },
    {
        "slug": "vision-architect",
        "title": "Vision Architect",
        "description": "Complete 3 personal goals.",
        "badge_icon": "target",
        "criteria_type": "goals_completed",
        "criteria_target": 3,
        "bonus_points": 45,
    },
]


def seed_catalogs(db: Session) -> dict[str, int]:
    """Idempotently seed garden_items_catalog and achievements_catalog by stable slug."""
    items_created = 0
    achievements_created = 0

    for item_data in GARDEN_ITEMS_SEED:
        existing = db.scalar(
            select(GardenItemCatalog).where(GardenItemCatalog.slug == item_data["slug"])
        )
        if existing is None:
            db.add(
                GardenItemCatalog(
                    **{**item_data, "season": item_data.get("season", "all")}
                )
            )
            items_created += 1
        else:
            existing.name = item_data["name"]
            existing.category = item_data["category"]
            existing.season = item_data.get("season", "all")
            existing.unlock_points = item_data["unlock_points"]
            existing.description = item_data["description"]
            existing.asset_key = item_data["asset_key"]

    for ach_data in ACHIEVEMENTS_SEED:
        existing = db.scalar(
            select(AchievementCatalog).where(AchievementCatalog.slug == ach_data["slug"])
        )
        if existing is None:
            db.add(AchievementCatalog(**ach_data))
            achievements_created += 1
        else:
            existing.title = ach_data["title"]
            existing.description = ach_data["description"]
            existing.badge_icon = ach_data["badge_icon"]
            existing.criteria_type = ach_data["criteria_type"]
            existing.criteria_target = ach_data["criteria_target"]
            existing.bonus_points = ach_data["bonus_points"]

    db.commit()
    return {
        "garden_items_total": len(GARDEN_ITEMS_SEED),
        "garden_items_created": items_created,
        "achievements_total": len(ACHIEVEMENTS_SEED),
        "achievements_created": achievements_created,
    }


def main() -> None:
    with SessionLocal() as db:
        result = seed_catalogs(db)
        print("Catalog seed complete:", result)


if __name__ == "__main__":
    main()
