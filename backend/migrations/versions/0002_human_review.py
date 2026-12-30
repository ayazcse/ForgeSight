"""Add human review outcomes and operator attribution.

Revision ID: 0002_human_review
Revises: 0001_tenant_records
"""
import sqlalchemy as sa
from alembic import op

revision = "0002_human_review"
down_revision = "0001_tenant_records"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    existing = {column["name"] for column in inspector.get_columns("inspection_records")}
    if "human_decision" not in existing:
        op.add_column("inspection_records", sa.Column("human_decision", sa.String(length=12), nullable=True))
    if "reviewed_by" not in existing:
        op.add_column(
            "inspection_records",
            sa.Column("reviewed_by", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        )
    if "reviewed_at" not in existing:
        op.add_column("inspection_records", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True))
    if "review_notes" not in existing:
        op.add_column("inspection_records", sa.Column("review_notes", sa.String(length=1000), nullable=True))


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    existing = {column["name"] for column in inspector.get_columns("inspection_records")}
    for column_name in ("review_notes", "reviewed_at", "reviewed_by", "human_decision"):
        if column_name in existing:
            op.drop_column("inspection_records", column_name)
