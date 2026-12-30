"""Create the tenant, identity, inspection and audit schema.

Revision ID: 0001_tenant_records
Revises:
"""
from alembic import op

from app.database import Base
from app import models  # noqa: F401

revision = "0001_tenant_records"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
