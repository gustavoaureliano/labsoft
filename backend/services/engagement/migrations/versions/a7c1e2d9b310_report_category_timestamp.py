"""Report category and video timestamp for content reports."""
from alembic import op
import sqlalchemy as sa

revision = "a7c1e2d9b310"
down_revision = "f597a225d5ad"
branch_labels = None
depends_on = None


def upgrade():
    # Batch mode keeps the migration working on SQLite (tests) and PostgreSQL.
    with op.batch_alter_table("content_reports") as batch:
        batch.add_column(sa.Column("category", sa.String(30), server_default="other", nullable=False))
        batch.add_column(sa.Column("timestamp_seconds", sa.Integer(), nullable=True))
        batch.create_check_constraint(
            "ck_content_reports_category",
            "category IN ('incorrect', 'media', 'inappropriate', 'spam', 'copyright', 'other')",
        )
        batch.create_check_constraint(
            "ck_content_reports_timestamp", "timestamp_seconds IS NULL OR timestamp_seconds >= 0",
        )


def downgrade():
    with op.batch_alter_table("content_reports") as batch:
        batch.drop_constraint("ck_content_reports_timestamp", type_="check")
        batch.drop_constraint("ck_content_reports_category", type_="check")
        batch.drop_column("timestamp_seconds")
        batch.drop_column("category")
