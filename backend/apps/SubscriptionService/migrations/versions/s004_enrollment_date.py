"""Record the date of new individual enrollments."""

from alembic import op
import sqlalchemy as sa

revision = "s004"
down_revision = "s003"
branch_labels = None
depends_on = None


def upgrade():
    # Existing enrollments have no reliable date and must stay undated.
    op.add_column("subscription", sa.Column("enrolled_at", sa.DateTime(), nullable=True), schema="subscription")


def downgrade():
    op.drop_column("subscription", "enrolled_at", schema="subscription")
