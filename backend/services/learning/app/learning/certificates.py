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


# AprovaAí palette (frontend/src/app/globals.css)
INK = colors.HexColor("#0A0A0A")
MUTED = colors.HexColor("#5D6268")
LINE = colors.HexColor("#E4E4E4")
ACCENT = colors.HexColor("#1F6B3A")
ACCENT_SOFT = colors.HexColor("#E7F1EA")
ACCENT_SOFT_2 = colors.HexColor("#D5E8DB")


def draw_mark(pdf: canvas.Canvas, x: float, y: float, size: float, ink: colors.Color, accent: colors.Color) -> None:
    """The AprovaAí mark (an A with a check), drawn from the logo's 32-unit SVG with (x, y) at its lower left."""
    scale = size / 32
    pdf.saveState()
    pdf.setLineCap(1)
    pdf.setLineJoin(1)
    pdf.setLineWidth(3.4 * scale)
    for color, points in ((ink, ((5, 27), (16, 5), (27, 27))), (accent, ((10.6, 19.4), (14.2, 23), (21.4, 15.4)))):
        pdf.setStrokeColor(color)
        path = pdf.beginPath()
        for index, (px, py) in enumerate(points):
            (path.lineTo if index else path.moveTo)(x + px * scale, y + (32 - py) * scale)
        pdf.drawPath(path, stroke=1, fill=0)
    pdf.restoreState()


def spaced(pdf: canvas.Canvas, x: float, y: float, value: str, font: str, size: float, color: colors.Color, spacing: float = 1.2) -> None:
    pdf.saveState()
    text = pdf.beginText(x, y)
    text.setFont(font, size)
    text.setCharSpace(spacing)
    text.setFillColor(color)
    text.textOut(value)
    pdf.drawText(text)
    pdf.restoreState()


def certificate_pdf(certificate: Certificate) -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=landscape(A4))
    width, height = landscape(A4)
    pdf.setTitle("Certificado de conclusão — AprovaAí")
    pdf.setAuthor("AprovaAí")

    # a green band on the right carries the mark large; the text column takes the rest
    band = 236
    pdf.setFillColor(ACCENT_SOFT)
    pdf.rect(width - band, 0, band, height, stroke=0, fill=1)
    draw_mark(pdf, width - band + (band - 168) / 2, height / 2 - 70, 168, ACCENT_SOFT_2, ACCENT)

    left = 64
    column = width - band - left - 56
    draw_mark(pdf, left, height - 82, 26, INK, ACCENT)
    pdf.setFont("Helvetica-Bold", 18)
    pdf.setFillColor(INK)
    pdf.drawString(left + 34, height - 75, "Aprova")
    pdf.setFillColor(ACCENT)
    pdf.drawString(left + 34 + pdf.stringWidth("Aprova", "Helvetica-Bold", 18), height - 75, "Aí")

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

    spaced(pdf, left, height - 186, "CERTIFICADO DE CONCLUSÃO", "Helvetica-Bold", 10, ACCENT, 1.6)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 12)
    pdf.drawString(left, height - 218, "Registramos que")
    bottom = block(certificate.student_name, height - 228, 84, "Helvetica-Bold", 36, INK)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 12)
    pdf.drawString(left, bottom - 28, "concluiu o curso")
    block(certificate.course_title, bottom - 38, 58, "Helvetica-Bold", 22, ACCENT)

    total_seconds = round(certificate.workload_seconds)
    hours, remaining = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remaining, 60)
    duration = f"{hours} h {minutes} min" if hours else f"{minutes} min"
    if seconds:
        duration += f" {seconds} s"
    details = (
        ("AULAS NA EMISSÃO", str(certificate.lesson_count)),
        ("DURAÇÃO DOS VÍDEOS", duration),
        ("EMITIDO EM", f"{certificate.issued_at:%d/%m/%Y}"),
    )
    pdf.setStrokeColor(LINE)
    pdf.setLineWidth(1)
    pdf.line(left, 178, left + column, 178)
    step = column / 3
    for index, (label, value) in enumerate(details):
        x = left + index * step
        spaced(pdf, x, 156, label, "Helvetica-Bold", 8, MUTED, 1)
        pdf.setFillColor(INK)
        pdf.setFont("Helvetica-Bold", 16)
        pdf.drawString(x, 135, value)

    spaced(pdf, left, 100, "CÓDIGO DE VERIFICAÇÃO", "Helvetica-Bold", 8, MUTED, 1)
    pdf.setFillColor(INK)
    pdf.setFont("Courier-Bold", 11)
    pdf.drawString(left, 84, certificate.verification_code)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 9)
    pdf.drawString(left, 69, "Confira a autenticidade em Certificados › Verificar certificado, na AprovaAí.")
    pdf.setFont("Helvetica", 8)
    pdf.drawString(left, 40, "Este certificado não constitui assinatura digital qualificada.")
    pdf.drawString(left, 29, "A duração representa os vídeos do curso na emissão, não horas assistidas.")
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
