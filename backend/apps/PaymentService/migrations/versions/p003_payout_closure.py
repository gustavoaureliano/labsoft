"""Record the revenue and teacher share used in each payout period."""

from alembic import op
import sqlalchemy as sa

revision = "p003"
down_revision = "p002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "payout_closure",
        sa.Column("period", sa.String(7), primary_key=True),
        sa.Column("teacher_share", sa.Numeric(7, 6), nullable=False),
        sa.Column("revenue", sa.BigInteger(), nullable=False),
        sa.Column("teacher_pool", sa.BigInteger(), nullable=False),
        sa.Column("closed_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("teacher_share BETWEEN 0 AND 1", name="ck_payout_closure_teacher_share"),
        schema="payment",
    )


def downgrade():
    op.drop_table("payout_closure", schema="payment")
