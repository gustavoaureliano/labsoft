"""Store the teacher's editable presentation in the existing profile."""

from alembic import op
import sqlalchemy as sa


revision = "8c21af47e620"
down_revision = "1d02b2b9f088"
branch_labels = None
depends_on = None

COLUMNS = (
    ("teacher_bio", sa.Text()),
    ("teacher_education", sa.Text()),
    ("teacher_experience", sa.Text()),
    ("teacher_expertise", sa.String(240)),
    ("teacher_photo", sa.LargeBinary()),
    ("teacher_photo_version", sa.String(36)),
)


def upgrade() -> None:
    for name, column_type in COLUMNS:
        op.add_column("aa_profiles", sa.Column(name, column_type, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(COLUMNS):
        op.drop_column("aa_profiles", name)
