"""ReportService implementation (F28, F45)."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import commit_with_retry
from app.integrations import Integrations, User
from app.library_interaction.models import LessonComment
from app.moderation import content_moderation as moderation_service
from app.moderation.models import ContentReport, ModerationQueueItem
from app.moderation.schemas import (
    CaseReportResponse,
    ModerationCaseResponse,
    ModerationQueueItemResponse,
    ModerationStatsResponse,
    MyReportStatusResponse,
    ReportResponse,
)
from app.permissions import canonical_id, require_lesson_access


class DuplicateReportError(Exception):
    pass


class ReportedTargetNotFound(Exception):
    pass


def _reportable_item_id(
    session: Session,
    integrations: Integrations,
    user: User,
    item_type: Literal["lesson", "course", "comment"],
    item_id: str,
) -> str:
    """Return the canonical id of an item the user may report, or raise not found."""
    if item_type == "lesson":
        lesson = integrations.lesson(item_id)
        if lesson is None:
            raise ReportedTargetNotFound("Aula denunciada não encontrada")
        return lesson.id
    if item_type == "course":
        course = integrations.course(item_id)
        if course is None:
            raise ReportedTargetNotFound("Curso denunciado não encontrado")
        return course.id
    comment = session.get(LessonComment, canonical_id(item_id))
    # Only publicly visible comments can be reported: hidden/deleted ones were
    # already moderated and held ones are already waiting in the queue.
    if comment is None or comment.moderation_status != "approved":
        raise ReportedTargetNotFound("Comentário denunciado não encontrado")
    require_lesson_access(user, integrations, comment.lesson_id)
    return comment.id


def registrar_denuncia(
    session: Session,
    integrations: Integrations,
    user: User,
    item_id: str,
    item_type: Literal["lesson", "course", "comment"],
    reason: str,
    category: str = "other",
    timestamp_seconds: int | None = None,
) -> ReportResponse:
    """F28 — Verificar duplicidade, salvar denúncia (categoria e minuto do vídeo) e enfileirar item."""
    item_id = _reportable_item_id(session, integrations, user, item_type, item_id)
    if item_type != "lesson":
        timestamp_seconds = None  # only a lesson has a video to point to

    def stage() -> ContentReport:
        existing = session.scalar(
            select(ContentReport).where(
                ContentReport.reporter_id == user.id,
                ContentReport.item_type == item_type,
                ContentReport.item_id == item_id,
            )
        )
        if existing is not None:
            raise DuplicateReportError("Você já enviou uma denúncia para este item")

        report = ContentReport(
            reporter_id=user.id,
            item_type=item_type,
            item_id=item_id,
            reason=reason,
            category=category,
            timestamp_seconds=timestamp_seconds,
            status="pending",
        )
        session.add(report)
        session.flush()
        moderation_service.enfileirar_item_para_moderacao(session, item_id, item_type)
        return report

    report = commit_with_retry(session, stage)
    session.refresh(report)
    return ReportResponse.model_validate(report)


def consultar_status_denuncia_usuario(
    session: Session,
    user: User,
    item_type: Literal["lesson", "course", "comment"],
    item_id: str,
) -> MyReportStatusResponse:
    """Consulta no banco se o usuário já denunciou o item e qual foi a decisão da moderação."""
    item_id = canonical_id(item_id)
    report = session.scalar(
        select(ContentReport).where(
            ContentReport.reporter_id == user.id,
            ContentReport.item_type == item_type,
            ContentReport.item_id == item_id,
        )
    )
    if report is None:
        return MyReportStatusResponse(reported=False)

    queue_item = session.scalar(
        select(ModerationQueueItem).where(
            ModerationQueueItem.item_type == item_type,
            ModerationQueueItem.item_id == item_id,
        )
    )
    decision_label: Literal["mantido", "ocultado", "excluído"] | None = None
    if queue_item is not None and queue_item.status != "pending":
        label_map: dict[str, Literal["mantido", "ocultado", "excluído"]] = {
            "kept": "mantido",
            "hidden": "ocultado",
            "deleted": "excluído",
        }
        decision_label = label_map.get(queue_item.status)

    return MyReportStatusResponse(
        reported=True,
        reason=report.reason,
        status=report.status,  # type: ignore[arg-type]
        decision=decision_label,
    )


CATEGORY_ORDER = ("inappropriate", "copyright", "incorrect", "media", "spam", "other")


def _target_context(
    session: Session,
    integrations: Integrations,
    item_type: Literal["lesson", "course", "comment"],
    item_id: str,
) -> dict:
    """Title/excerpt, owner and course/lesson context a moderator needs to review the item."""
    context: dict = {"title_or_excerpt": item_id, "author_or_owner": "Desconhecido"}
    try:
        if item_type == "comment":
            comment = session.get(LessonComment, item_id)
            if comment is None:
                return context
            context.update(title_or_excerpt=comment.content, author_or_owner=comment.author_name,
                           comment_text=comment.content, lesson_id=comment.lesson_id)
            lesson = integrations.lesson(comment.lesson_id)
        elif item_type == "lesson":
            lesson = integrations.lesson(item_id)
            if lesson is None:
                return context
            context.update(title_or_excerpt=lesson.title, lesson_id=lesson.id)
        else:
            lesson = None
            course = integrations.course(item_id)
            if course is not None:
                context.update(title_or_excerpt=course.title, author_or_owner=course.teacher,
                               course_id=course.id, course_title=course.title)
            return context
        if lesson is not None:
            context.update(lesson_position=lesson.position, course_id=lesson.course_id)
            course = integrations.course(lesson.course_id)
            if course is not None:
                context["course_title"] = course.title
                if item_type == "lesson":
                    context["author_or_owner"] = course.teacher
    except HTTPException as exc:
        if exc.status_code in {401, 403}:
            raise
        # A remote owner that is down must not hide the case from the queue.
    return context


def _main_category(reports: list[ContentReport]) -> str | None:
    if not reports:
        return None
    counts = Counter(report.category for report in reports)
    return max(counts, key=lambda category: (counts[category], -CATEGORY_ORDER.index(category)))


def _queue_response(
    session: Session, integrations: Integrations, queue_item: ModerationQueueItem, *, detail: bool = False
) -> ModerationQueueItemResponse | ModerationCaseResponse:
    # Pending cases show the open reports; decided ones show what was judged.
    reports = list(session.scalars(
        select(ContentReport).where(
            ContentReport.item_type == queue_item.item_type,
            ContentReport.item_id == queue_item.item_id,
            *([ContentReport.status == "pending"] if queue_item.status == "pending" else []),
        ).order_by(ContentReport.created_at.desc())
    ))
    context = _target_context(session, integrations, queue_item.item_type, queue_item.item_id)  # type: ignore[arg-type]
    fields = dict(
        queue_id=queue_item.id,
        item_type=queue_item.item_type,
        item_id=queue_item.item_id,
        title_or_excerpt=context["title_or_excerpt"],
        author_or_owner=context["author_or_owner"],
        reasons=[r.reason for r in reports] or ["Retido pelo filtro automático"],
        reports_count=len(reports),
        status=queue_item.status,
        created_at=queue_item.created_at,
        course_id=context.get("course_id"),
        course_title=context.get("course_title"),
        main_category=_main_category(reports),
        last_reported_at=reports[0].created_at if reports else None,
        decision=queue_item.decision,
        justification=queue_item.justification,
        decided_at=queue_item.decided_at,
    )
    if not detail:
        return ModerationQueueItemResponse(**fields)
    return ModerationCaseResponse(
        **fields,
        lesson_id=context.get("lesson_id"),
        lesson_position=context.get("lesson_position"),
        comment_text=context.get("comment_text"),
        reports=[CaseReportResponse.model_validate(r, from_attributes=True) for r in reports],
    )


def listar_casos(
    session: Session,
    integrations: Integrations,
    status: Literal["pending", "resolved"] = "pending",
    item_type: Literal["lesson", "course", "comment"] | None = None,
) -> list[ModerationQueueItemResponse]:
    """F45 — Fila de moderação: pendentes (mais denunciados primeiro) ou resolvidos (mais recentes primeiro)."""
    query = select(ModerationQueueItem)
    if status == "pending":
        query = query.where(ModerationQueueItem.status == "pending").order_by(ModerationQueueItem.created_at.asc())
    else:
        query = query.where(ModerationQueueItem.status != "pending").order_by(ModerationQueueItem.decided_at.desc())
    if item_type:
        query = query.where(ModerationQueueItem.item_type == item_type)
    items = [_queue_response(session, integrations, row) for row in session.scalars(query)]
    if status == "pending":
        # Most reported first; ties keep the oldest case first.
        items.sort(key=lambda item: -item.reports_count)
    return items


def consultar_denuncias_pendentes(
    session: Session, integrations: Integrations
) -> list[ModerationQueueItemResponse]:
    """F45 — Consultar denúncias pendentes, conteúdo, autor e motivos para a fila de moderação."""
    return listar_casos(session, integrations, "pending")


def detalhar_caso(
    session: Session,
    integrations: Integrations,
    item_type: Literal["lesson", "course", "comment"],
    item_id: str,
) -> ModerationCaseResponse:
    """F45 — Caso de moderação com todas as denúncias e o contexto do item."""
    queue_item = session.scalar(select(ModerationQueueItem).where(
        ModerationQueueItem.item_type == item_type,
        ModerationQueueItem.item_id == canonical_id(item_id),
    ))
    if queue_item is None:
        raise ReportedTargetNotFound("Caso de moderação não encontrado")
    return _queue_response(session, integrations, queue_item, detail=True)  # type: ignore[return-value]


def estatisticas(session: Session) -> ModerationStatsResponse:
    """Indicadores da moderação: pendentes por tipo, resolvidos em 7 dias e tempo médio de resolução."""
    pending_by_type = dict(session.execute(
        select(ModerationQueueItem.item_type, func.count()).where(ModerationQueueItem.status == "pending")
        .group_by(ModerationQueueItem.item_type)
    ).all())
    since = datetime.now(timezone.utc) - timedelta(days=7)
    decided = session.execute(select(ModerationQueueItem.created_at, ModerationQueueItem.decided_at).where(
        ModerationQueueItem.status != "pending", ModerationQueueItem.decided_at.is_not(None))).all()
    recent = [(created, decided_at) for created, decided_at in decided if _aware(decided_at) >= since]
    durations = [(_aware(decided_at) - _aware(created)).total_seconds() / 3600 for created, decided_at in decided]
    return ModerationStatsResponse(
        pending=sum(pending_by_type.values()),
        pending_by_type={key: int(value) for key, value in pending_by_type.items()},
        resolved_last_7_days=len(recent),
        average_resolution_hours=round(sum(durations) / len(durations), 1) if durations else None,
    )


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
