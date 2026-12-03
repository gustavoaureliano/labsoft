"""store teacher application review reason"""

import sqlalchemy as sa
from alembic import op


revision = "1d02b2b9f088"
down_revision = "708cef58be15"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("aa_teacher_applications", sa.Column("review_reason", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("aa_teacher_applications", "review_reason")
