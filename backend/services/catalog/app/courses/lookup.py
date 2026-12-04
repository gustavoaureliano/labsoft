import math
import os
import secrets
from uuid import UUID
from typing import Literal
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_session
from app.integrations import principal, token
from .models import Course, CourseReview

router = APIRouter(prefix="/api", tags=["Course contracts"])


class ModerationIn(BaseModel):
    decision: Literal["keep", "hide", "delete"]


def summary(course):
    return {"id": str(course.id), "teacher_id": str(course.teacher_id), "teacher_name": course.teacher_name,
            "title": course.title, "status": course.status, "access_type": course.access_type,
            "price": str(course.price) if course.price is not None else None, "cover_url": course.cover_url,
            "moderation_status": course.moderation_status}


@router.get("/courses/{course_id}/summary")
def course_summary(course_id: UUID, request: Request, db: Session = Depends(get_session)):
    user = principal(request) if token(request, required=False) else None
    course = db.get(Course, course_id)
    owner = user and course is not None and (user[1] == "admin" or user[1] == "teacher" and course.teacher_id == user[0])
    if course is None or not owner and (course.status != "published" or course.moderation_status != "visible"):
        raise HTTPException(404, "Curso não encontrado")
    return summary(course)


@router.get("/teacher/courses/summary")
def teacher_courses(request: Request, page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100), db: Session = Depends(get_session)):
    uid, role, _ = principal(request)
    if role != "teacher": raise HTTPException(403, "Ação exclusiva do professor")
    total = db.scalar(select(func.count()).select_from(Course).where(Course.teacher_id == uid))
    rows = db.scalars(select(Course).where(Course.teacher_id == uid).order_by(Course.updated_at.desc(), Course.id).offset((page-1)*size).limit(size))
    return {"items": [summary(c) for c in rows], "pagination": {"page": page, "size": size, "total": total, "pages": math.ceil(total/size)}}


def _require_service(service_token: str | None, message: str) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN", "")
    if len(expected) < 16 or not service_token or not secrets.compare_digest(service_token, expected):
        raise HTTPException(403, message)


@router.put("/courses/{course_id}/moderation")
def moderate_course(course_id: UUID, body: ModerationIn, request: Request,
                    service_token: str | None = Header(default=None, alias="X-Service-Token"),
                    db: Session = Depends(get_session)):
    _require_service(service_token, "Comando exclusivo do serviço de moderação")
    _, role, _ = principal(request)
    if role != "admin":
        raise HTTPException(403, "Ação exclusiva do administrador")
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(404, "Curso não encontrado")
    if course.moderation_status == "deleted" and body.decision != "delete":
        raise HTTPException(409, "Exclusão lógica não pode ser revertida")
    course.moderation_status = {"keep":"visible", "hide":"hidden", "delete":"deleted"}[body.decision]
    db.commit()
    return {"course_id": str(course_id), "moderation_status": course.moderation_status}


class FeaturedIn(BaseModel):
    featured: bool


def _require_admin(request: Request) -> None:
    _, role, _ = principal(request)
    if role != "admin":
        raise HTTPException(403, "Ação exclusiva do administrador")


@router.get("/admin/courses")
def admin_courses(request: Request, db: Session = Depends(get_session), q: str = "",
                  status: str | None = Query(default=None, pattern="^(draft|published|archived)$"),
                  moderation: str | None = Query(default=None, pattern="^(visible|hidden|deleted)$"),
                  page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100)):
    """Every course for the administrator, including drafts and moderated ones."""
    _require_admin(request)
    query = select(Course)
    if q.strip():
        pattern = f"%{q.strip().lower()[:120]}%"
        query = query.where(func.lower(Course.title).like(pattern) | func.lower(Course.teacher_name).like(pattern))
    if status:
        query = query.where(Course.status == status)
    if moderation:
        query = query.where(Course.moderation_status == moderation)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(Course.updated_at.desc(), Course.id).offset((page - 1) * size).limit(size))
    counts = {
        "status": dict(db.execute(select(Course.status, func.count()).group_by(Course.status)).all()),
        "moderation": dict(db.execute(select(Course.moderation_status, func.count()).group_by(Course.moderation_status)).all()),
    }
    return {
        "items": [{**summary(c), "subject": c.subject, "featured": c.featured, "view_count": c.view_count,
                   "created_at": c.created_at.isoformat() if c.created_at else None,
                   "published_at": c.published_at.isoformat() if c.published_at else None,
                   "updated_at": c.updated_at.isoformat() if c.updated_at else None} for c in rows],
        "pagination": {"page": page, "size": size, "total": total, "pages": max(1, math.ceil(total / size))},
        "counts": counts,
    }


@router.patch("/admin/courses/{course_id}/featured")
def set_featured(course_id: UUID, body: FeaturedIn, request: Request, db: Session = Depends(get_session)):
    """Highlight a published, visible course on the landing page."""
    _require_admin(request)
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(404, "Curso não encontrado")
    if body.featured and (course.status != "published" or course.moderation_status != "visible"):
        raise HTTPException(409, "Só cursos publicados e visíveis podem ser destacados")
    course.featured = body.featured
    db.commit()
    return {"course_id": str(course.id), "featured": course.featured}


class ReviewIn(BaseModel):
    stars: int = Field(ge=1, le=5)


@router.put("/courses/{course_id}/reviews/mine")
def save_own_review(course_id: UUID, body: ReviewIn, request: Request,
                    service_token: str | None = Header(default=None, alias="X-Service-Token"),
                    db: Session = Depends(get_session)):
    """Mirror a student's course rating from the engagement service, which already checked the access."""
    _require_service(service_token, "Comando exclusivo do serviço de engajamento")
    uid, role, _ = principal(request)
    if role != "student":
        raise HTTPException(403, "Ação exclusiva do aluno")
    if db.get(Course, course_id) is None:
        raise HTTPException(404, "Curso não encontrado")

    def upsert():
        review = db.scalar(select(CourseReview).where(CourseReview.course_id == course_id,
                                                      CourseReview.student_id == uid))
        if review is None:
            db.add(CourseReview(course_id=course_id, student_id=uid, rating=body.stars))
        else:
            review.rating = body.stars
        db.commit()

    try:
        upsert()
    except IntegrityError:
        # A concurrent first rating by the same student won the insert; update it instead.
        db.rollback()
        upsert()
    return {"course_id": str(course_id), "rating": body.stars}
