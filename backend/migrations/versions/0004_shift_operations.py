"""Add shift, production and downtime tables."""
from alembic import op
from app.database import Base
from app import models  # noqa: F401
revision="0004_shift_operations"
down_revision="0003_gateway_telemetry"
branch_labels=None
depends_on=None
def upgrade():
 Base.metadata.create_all(bind=op.get_bind())
def downgrade():
 op.drop_index("ix_downtime_org_shift",table_name="downtime_events")
 op.drop_index("ix_downtime_org_started",table_name="downtime_events")
 op.drop_table("downtime_events")
 op.drop_index("ix_production_org_occurred",table_name="production_events")
 op.drop_index("ix_production_org_shift",table_name="production_events")
 op.drop_table("production_events")
 op.drop_index("ix_shift_org_started",table_name="shift_runs")
 op.drop_table("shift_runs")
