"""011: Create trade_journal_entries table.

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-13
"""

import sqlalchemy as sa

from alembic import op

revision = "c3d4e5f6a7b8"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "trade_journal_entries",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("order_id", sa.String(length=64), nullable=False),
        sa.Column("thesis", sa.Text(), nullable=True),
        sa.Column("strategy_type", sa.String(length=32), nullable=True),
        sa.Column("confidence_level", sa.Integer(), nullable=True),
        sa.Column("pre_trade_notes", sa.Text(), nullable=True),
        sa.Column("reflection", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["order_id"], ["paper_orders.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "order_id", name="uq_trade_journal_user_order"),
    )
    op.create_index("ix_trade_journal_entries_user_id", "trade_journal_entries", ["user_id"], unique=False)
    op.create_index("ix_trade_journal_entries_order_id", "trade_journal_entries", ["order_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_trade_journal_entries_order_id", table_name="trade_journal_entries")
    op.drop_index("ix_trade_journal_entries_user_id", table_name="trade_journal_entries")
    op.drop_table("trade_journal_entries")
