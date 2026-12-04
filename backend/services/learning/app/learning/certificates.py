import logging
from io import BytesIO
from html import escape
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Annotated
from datetime import datetime

from app.database import get_session
from app.integrations import Integrations, User, get_current_user, get_integrations
from app.learning.brand import LINE, LOGO_HEIGHT, LOGO_WIDTH, MUTED, NAVY, TEAL, TEAL_SOFT, draw_logo
from app.learning.dashboard import course_detail
from app.learning.models import Certificate
from app.learning.service import lock_course
from app.permissions import require_course

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/learning", tags=["Certificados"])


class CertificateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    verification_code: str
    course_id: str
    student_name: str
    course_title: str
    lesson_count: int
    workload_seconds: float
    issued_at: datetime


def issue_certificate(session: Session, user: User, integrations: Integrations, course_id: str) -> Certificate:
    if user.role != "student":
        raise HTTPException(403, "Certificado exclusivo do aluno")
    course = require_course(user, integrations, course_id)
    lock_course(session, course_id)
    certificate = session.scalar(select(Certificate).where(Certificate.student_id == user.id, Certificate.course_id == course_id))
    if certificate is None:
        detail = course_detail(session, user, course)
        if not detail["completed"]:
            raise HTTPException(409, "Conclua todas as aulas do curso antes de emitir")
        certificate = Certificate(student_id=user.id, course_id=course_id, student_name=user.name, course_title=course.title,
                                  lesson_count=detail["total_lessons"], workload_seconds=sum(lesson["duration_seconds"] or 0 for lesson in detail["lessons"]))
        session.add(certificate)
        session.commit()
    if not certificate.notification_sent:
        try:
            integrations.notify_certificate(user.id, str(certificate.id))
            certificate.notification_sent = True
            session.commit()
        except Exception:
            session.rollback()
            logger.warning("Certificate persisted, notification failed; retry on next issuance request", exc_info=True)
    return certificate


def owned_certificate(session: Session, user: User, certificate_id: UUID) -> Certificate:
    certificate = session.get(Certificate, certificate_id)
    if certificate is None:
        raise HTTPException(404, "Certificado não encontrado")
    if certificate.student_id != user.id:
        raise HTTPException(403, "Sem acesso ao certificado")
    return certificate


NAVY_DEEP = colors.HexColor("#12365F")
PENCIL = colors.HexColor("#7CC3DA")


def certificate_pdf(certificate: Certificate) -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=landscape(A4))
    width, height = landscape(A4)
    pdf.setTitle("Certificado de conclusão — AprovaAí")
    pdf.setAuthor("AprovaAí")

    # a navy band on the right carries the logo's "Aí" large, its pencil stroke in light teal
    band = 248
    pdf.setFillColor(NAVY)
    pdf.rect(width - band, 0, band, height, stroke=0, fill=1)
    pdf.setFillColor(TEAL)
    pdf.rect(width - band, 0, 5, height, stroke=0, fill=1)
    mark_height = 168
    scale = mark_height / LOGO_HEIGHT
    mark_left, mark_right = 139.9, LOGO_WIDTH  # the "Aí" glyphs within the logo
    origin = width - band / 2 - (mark_left + mark_right) / 2 * scale - 8
    draw_logo(pdf, origin, height / 2 - mark_height / 2, mark_height, NAVY_DEEP, {"A_2", "i_1", "i_2"})
    draw_logo(pdf, origin, height / 2 - mark_height / 2, mark_height, PENCIL, {"i_3"})

    left = 64
    column = width - band - left - 56
    draw_logo(pdf, left, height - 92, 32)

    def block(value: str, top: float, max_height: float, font: str, start_size: int, color: colors.Color) -> float:
        """Draws the text from top down, shrinking it until it fits; returns where it ends."""
        for size in range(start_size, 9, -1):
            style = ParagraphStyle("certificate-text", fontName=font, fontSize=size, leading=size * 1.12, textColor=color)
            paragraph = Paragraph(escape(value), style)
            _, paragraph_height = paragraph.wrap(column, max_height)
            if paragraph_height <= max_height or size == 10:
                paragraph.drawOn(pdf, left, top - paragraph_height)
                return top - paragraph_height
        return top

    pdf.setFillColor(TEAL)
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(left, height - 156, "Certificado de conclusão")
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 12)
    pdf.drawString(left, height - 196, "Registramos que")
    bottom = block(certificate.student_name, height - 206, 84, "Helvetica-Bold", 36, NAVY)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 12)
    pdf.drawString(left, bottom - 28, "concluiu o curso")
    block(certificate.course_title, bottom - 38, 58, "Helvetica-Bold", 22, TEAL)

    total_seconds = round(certificate.workload_seconds)
    hours, remaining = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remaining, 60)
    duration = f"{hours} h {minutes} min" if hours else f"{minutes} min"
    if seconds:
        duration += f" {seconds} s"
    details = (
        ("Aulas na emissão", str(certificate.lesson_count)),
        ("Duração dos vídeos", duration),
        ("Emitido em", f"{certificate.issued_at:%d/%m/%Y}"),
    )
    pdf.setStrokeColor(LINE)
    pdf.setLineWidth(1)
    pdf.line(left, 182, left + column, 182)
    step = column / 3
    for index, (label, value) in enumerate(details):
        x = left + index * step
        pdf.setFillColor(MUTED)
        pdf.setFont("Helvetica", 9.5)
        pdf.drawString(x, 160, label)
        pdf.setFillColor(NAVY)
        pdf.setFont("Helvetica-Bold", 17)
        pdf.drawString(x, 139, value)

    # the verification code sits in a soft teal panel, the one thing a reader copies from the page
    pdf.setFillColor(TEAL_SOFT)
    pdf.roundRect(left, 66, column, 50, 8, stroke=0, fill=1)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 9)
    pdf.drawString(left + 16, 98, "Código de verificação")
    pdf.setFillColor(NAVY)
    pdf.setFont("Courier-Bold", 12)
    pdf.drawString(left + 16, 80, certificate.verification_code)
    pdf.setFillColor(TEAL)
    pdf.setFont("Helvetica", 8.5)
    pdf.drawRightString(left + column - 16, 98, "Confira a autenticidade em")
    pdf.drawRightString(left + column - 16, 86, "Certificados › Verificar certificado, na AprovaAí.")
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 8)
    pdf.drawString(left, 42, "Este certificado não constitui assinatura digital qualificada.")
    pdf.drawString(left, 31, "A duração representa os vídeos do curso na emissão, não horas assistidas.")
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


@router.post("/courses/{course_id}/certificate", response_model=CertificateResponse)
def issue(course_id: str, session: Annotated[Session, Depends(get_session)], user: Annotated[User, Depends(get_current_user)], integrations: Annotated[Integrations, Depends(get_integrations)]) -> CertificateResponse:
    return CertificateResponse.model_validate(issue_certificate(session, user, integrations, course_id))


@router.get("/certificates", response_model=list[CertificateResponse])
def list_certificates(session: Annotated[Session, Depends(get_session)], user: Annotated[User, Depends(get_current_user)]) -> list[CertificateResponse]:
    return [CertificateResponse.model_validate(item) for item in session.scalars(select(Certificate).where(Certificate.student_id == user.id).order_by(Certificate.issued_at.desc()))]


@router.get("/certificates/verify/{verification_code}")
def verify(verification_code: str, session: Annotated[Session, Depends(get_session)]) -> dict:
    certificate = session.scalar(select(Certificate).where(Certificate.verification_code == verification_code))
    if certificate is None:
        raise HTTPException(404, "Certificado não encontrado")
    return {"student_name": certificate.student_name, "course_title": certificate.course_title, "issued_at": certificate.issued_at, "verification_code": certificate.verification_code}


@router.get("/certificates/{certificate_id}", response_model=CertificateResponse)
def detail(certificate_id: UUID, session: Annotated[Session, Depends(get_session)], user: Annotated[User, Depends(get_current_user)]) -> CertificateResponse:
    return CertificateResponse.model_validate(owned_certificate(session, user, certificate_id))


@router.get("/certificates/{certificate_id}/download")
def download(certificate_id: UUID, session: Annotated[Session, Depends(get_session)], user: Annotated[User, Depends(get_current_user)]) -> Response:
    certificate = owned_certificate(session, user, certificate_id)
    return Response(certificate_pdf(certificate), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="certificado-{certificate.id}.pdf"', "Cache-Control": "private, no-store"})
