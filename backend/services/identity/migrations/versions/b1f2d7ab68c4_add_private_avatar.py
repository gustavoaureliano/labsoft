"""Store the private account avatar separately from the public teacher photo."""

from alembic import op
import sqlalchemy as sa

revision = "b1f2d7ab68c4"
down_revision = "8c21af47e620"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("aa_profiles", sa.Column("avatar_photo", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    op.execute("UPDATE aa_profiles SET avatar_url = NULL WHERE avatar_photo IS NOT NULL")
    op.drop_column("aa_profiles", "avatar_photo")
