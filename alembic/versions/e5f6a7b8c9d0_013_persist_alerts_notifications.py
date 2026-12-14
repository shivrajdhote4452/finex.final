"""013: Persist alert_rules, alert_events, and notifications.

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-12-14
"""

import sqlalchemy as sa

from alembic import context, op

revision = "e5f6a7b8c9d0"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    is_offline = context.is_offline_mode()
    inspector = None if is_offline else sa.inspect(op.get_bind())

    if is_offline or not inspector.has_table("alert_rules"):
        op.create_table(
            "alert_rules",
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("rule_type", sa.String(length=48), nullable=False),
            sa.Column("symbol", sa.String(length=32), nullable=True),
            sa.Column("comparison_operator", sa.String(length=8), nullable=False),
            sa.Column("threshold_value", sa.Numeric(precision=20, scale=6), nullable=False),
            sa.Column("threshold_unit", sa.String(length=24), nullable=False),
            sa.Column("cooldown_minutes", sa.Integer(), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("last_triggered_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_alert_rules_user_active", "alert_rules", ["user_id", "is_active"], unique=False)

    if is_offline or not inspector.has_table("alert_events"):
        op.create_table(
            "alert_events",
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("rule_id", sa.String(length=64), nullable=True),
            sa.Column("dedupe_key", sa.String(length=255), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("triggered_value", sa.Numeric(precision=20, scale=6), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["rule_id"], ["alert_rules.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id", "dedupe_key", name="uq_alert_events_user_dedupe"),
        )
        op.create_index("ix_alert_events_user_id", "alert_events", ["user_id"], unique=False)

    if is_offline or not inspector.has_table("notifications"):
        op.create_table(
            "notifications",
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("alert_event_id", sa.String(length=64), nullable=True),
            sa.Column("category", sa.String(length=48), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("dedupe_key", sa.String(length=255), nullable=True),
            sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_notifications_user_read", "notifications", ["user_id", "is_read"], unique=False)
        op.create_index(
            "uq_notifications_user_dedupe_not_null",
            "notifications",
            ["user_id", "dedupe_key"],
            unique=True,
            postgresql_where=sa.text("dedupe_key IS NOT NULL"),
            sqlite_where=sa.text("dedupe_key IS NOT NULL"),
        )
    else:
        existing_cols = {c["name"] for c in inspector.get_columns("notifications")}
        if "dedupe_key" not in existing_cols:
            op.add_column("notifications", sa.Column("dedupe_key", sa.String(length=255), nullable=True))
        existing_indexes = {idx["name"] for idx in inspector.get_indexes("notifications")}
        if "uq_notifications_user_dedupe_not_null" not in existing_indexes:
            op.create_index(
                "uq_notifications_user_dedupe_not_null",
                "notifications",
                ["user_id", "dedupe_key"],
                unique=True,
                postgresql_where=sa.text("dedupe_key IS NOT NULL"),
                sqlite_where=sa.text("dedupe_key IS NOT NULL"),
            )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS uq_notifications_user_dedupe_not_null")
    is_offline = context.is_offline_mode()
    if is_offline:
        op.execute("ALTER TABLE notifications DROP COLUMN IF EXISTS dedupe_key")
        return

    inspector = sa.inspect(op.get_bind())
    if inspector.has_table("notifications"):
        existing_cols = {c["name"] for c in inspector.get_columns("notifications")}
        if "dedupe_key" in existing_cols:
            op.drop_column("notifications", "dedupe_key")
