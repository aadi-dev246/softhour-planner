"""add_garden_seasonal_theme_and_catalog_season

Revision ID: a710a47e1d52
Revises: 8c3cabfabe86
Create Date: 2026-12-25 23:10:37.080165

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a710a47e1d52'
down_revision: Union[str, None] = '8c3cabfabe86'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('garden_items_catalog', sa.Column('season', sa.String(length=20), server_default=sa.text("'all'"), nullable=False))
    op.create_check_constraint(
        'ck_garden_items_season',
        'garden_items_catalog',
        "season IN ('all', 'spring', 'summer', 'autumn', 'winter')",
    )
    op.add_column('garden_profiles', sa.Column('season_theme', sa.String(length=20), server_default=sa.text("'meadow'"), nullable=False))
    op.create_check_constraint(
        'ck_garden_profiles_season_theme',
        'garden_profiles',
        "season_theme IN ('meadow', 'spring', 'summer', 'autumn', 'winter')",
    )


def downgrade() -> None:
    op.drop_constraint('ck_garden_profiles_season_theme', 'garden_profiles', type_='check')
    op.drop_column('garden_profiles', 'season_theme')
    op.drop_constraint('ck_garden_items_season', 'garden_items_catalog', type_='check')
    op.drop_column('garden_items_catalog', 'season')
