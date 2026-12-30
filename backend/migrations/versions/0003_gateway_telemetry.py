"""Add tenant-scoped gateway credentials and telemetry history.

Revision ID: 0003_gateway_telemetry
Revises: 0002_human_review
"""
from alembic import op

from app.database import Base
from app import models  # noqa: F401

revision = "0003_gateway_telemetry"
down_revision = "0002_human_review"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    bind = op.get_bind()
    # Drop only the tables introduced by this revision.
    op.drop_table("telemetry_records")
    op.drop_table("gateway_credentials")
