"""014: Create allocation_snapshots table.

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-14
"""

import sqlalchemy as sa

from alembic import op

revision = "f6a7b8c9d0e1"
down_revision = "e5f6a7b8c9d0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "allocation_snapshots",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("cash_balance", sa.Numeric(precision=20, scale=4), nullable=False),
        sa.Column("equity_value", sa.Numeric(precision=20, scale=4), nullable=False),
        sa.Column("total_value", sa.Numeric(precision=20, scale=4), nullable=False),
        sa.Column("equity_weight_pct", sa.Float(), nullable=False),
        sa.Column("cash_weight_pct", sa.Float(), nullable=False),
        sa.Column("top_holding_pct", sa.Float(), nullable=True),
        sa.Column("holdings_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "snapshot_date", name="uq_allocation_snapshots_user_date"),
    )
    op.create_index("ix_allocation_snapshots_user_id", "allocation_snapshots", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_allocation_snapshots_user_id", table_name="allocation_snapshots")
    op.drop_table("allocation_snapshots")
