"""user monitoring site access

Revision ID: f4c9e2b1a001
Revises: e9a1f4d82c30
Create Date: 2026-07-15
"""

from alembic import op
import sqlalchemy as sa


revision = "f4c9e2b1a001"
down_revision = "e9a1f4d82c30"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_monitoring_site_access",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("monitoring_site_id", sa.Integer(), nullable=False),
        sa.Column("site_name", sa.String(length=255), nullable=False),
        sa.Column(
            "access_level",
            sa.String(length=20),
            nullable=False,
            server_default=sa.text("'viewer'"),
        ),
        sa.Column(
            "is_default",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("granted_by_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["granted_by_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("user_id", "monitoring_site_id"),
        sa.UniqueConstraint(
            "user_id", "monitoring_site_id", name="uq_user_monitoring_site"
        ),
    )


def downgrade() -> None:
    op.drop_table("user_monitoring_site_access")
