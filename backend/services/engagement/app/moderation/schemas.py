"""Request and response schemas for ReportController and ContentModerationController."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


ReportCategory = Literal["incorrect", "media", "inappropriate", "spam", "copyright", "other"]
ItemType = Literal["lesson", "course", "comment"]


class ReportCreateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    item_id: str = Field(min_length=1, max_length=255)
    item_type: ItemType
    reason: str = Field(min_length=1, max_length=500)
    category: ReportCategory = "other"
    timestamp_seconds: int | None = Field(default=None, ge=0, le=86_400)


class ReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    reporter_id: str
    item_type: ItemType
    item_id: str
    reason: str
    category: ReportCategory
    timestamp_seconds: int | None
    status: Literal["pending", "resolved"]
    created_at: datetime


class ModerationQueueItemResponse(BaseModel):
    queue_id: str
    item_type: ItemType
    item_id: str
    title_or_excerpt: str
    author_or_owner: str
    reasons: list[str]
    reports_count: int
    status: Literal["pending", "kept", "hidden", "deleted"]
    created_at: datetime
    course_id: str | None = None
    course_title: str | None = None
    main_category: ReportCategory | None = None
    last_reported_at: datetime | None = None
    decision: Literal["keep", "hide", "delete"] | None = None
    justification: str | None = None
    decided_at: datetime | None = None


class CaseReportResponse(BaseModel):
    """One report of a case. The reporter stays anonymous to the moderator."""
    id: str
    category: ReportCategory
    reason: str
    timestamp_seconds: int | None
    status: Literal["pending", "resolved"]
    created_at: datetime


class ModerationCaseResponse(ModerationQueueItemResponse):
    """Case detail: queue item plus every report and the context to review it."""
    lesson_id: str | None = None
    lesson_position: int | None = None
    comment_text: str | None = None
    reports: list[CaseReportResponse] = []


class ModerationStatsResponse(BaseModel):
    pending: int
    pending_by_type: dict[str, int]
    resolved_last_7_days: int
    average_resolution_hours: float | None


class ModerationDecisionRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    item_type: ItemType
    decision: Literal["keep", "hide", "delete"]
    justification: str = Field(min_length=1, max_length=1000)


class ModerationDecisionResponse(BaseModel):
    queue_id: str
    item_type: Literal["lesson", "course", "comment"]
    item_id: str
    status: Literal["kept", "hidden", "deleted"]
    decision: Literal["keep", "hide", "delete"]
    admin_id: str
    justification: str
    decided_at: datetime
    audit_recorded: bool


class MyReportStatusResponse(BaseModel):
    reported: bool
    reason: str | None = None
    status: Literal["pending", "resolved"] | None = None
    decision: Literal["mantido", "ocultado", "excluído"] | None = None

