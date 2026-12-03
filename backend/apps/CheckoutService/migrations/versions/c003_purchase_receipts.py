"""Keep purchase pricing and the final payment status."""
from alembic import op
import sqlalchemy as sa

revision = "c003"
down_revision = "c002"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("checkout", sa.Column("pricing", sa.JSON(), nullable=True), schema="checkout")
    op.add_column("checkout", sa.Column("payment_status", sa.String(), nullable=True), schema="checkout")


def downgrade():
    op.drop_column("checkout", "payment_status", schema="checkout")
    op.drop_column("checkout", "pricing", schema="checkout")
