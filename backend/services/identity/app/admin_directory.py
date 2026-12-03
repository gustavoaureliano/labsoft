"""Read models for the admin area: user directory, user detail and the audit log."""

import math

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.services.identity_access.models import AuditEvent, AuthSession, Profile, User

# Administrative actions shown in the audit log (logins and docs access stay out).
ADMIN_EVENTS = (
    "content.moderated",
    "user.role.changed",
    "user.status.changed",
    "teacher_application.reviewed",
)
# Account events shown in a user's own history; their details may carry IPs, so only the
# event name and moment are exposed for them.
ACCOUNT_EVENTS = ("user.registered", "user.email.verified", "auth.login", "auth.logout")


def _iso(value):
    return value.isoformat() if value else None


def _last_access_subquery():
    return (
        select(AuthSession.user_id, func.max(AuthSession.last_activity_at).label("last_access"))
        .group_by(AuthSession.user_id)
        .subquery()
    )


def list_users(db: Session, q: str = "", role: str | None = None, status: str | None = None,
               page: int = 1, size: int = 20) -> dict:
    last = _last_access_subquery()
    query = (
        select(User, Profile.display_name, Profile.avatar_url, last.c.last_access)
        .outerjoin(Profile, Profile.user_id == User.id)
        .outerjoin(last, last.c.user_id == User.id)
    )
    if q.strip():
        pattern = f"%{q.strip().lower()}%"
        query = query.where(or_(func.lower(User.email).like(pattern), func.lower(Profile.display_name).like(pattern)))
    if role:
        query = query.where(User.role == role)
    if status:
        query = query.where(User.status == status)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(query.order_by(User.created_at.desc(), User.id).offset((page - 1) * size).limit(size)).all()
    counts = dict(db.execute(select(User.status, func.count(User.id)).group_by(User.status)).all())
    return {
        "items": [_user_row(user, name, avatar, last_access) for user, name, avatar, last_access in rows],
        "pagination": {"page": page, "size": size, "total": total, "pages": max(1, math.ceil(total / size))},
        "status_counts": counts,
    }


def _user_row(user: User, name, avatar, last_access) -> dict:
    return {
        "id": user.id, "email": user.email, "name": name or user.email.split("@")[0],
        "avatar_url": avatar, "role": user.role, "status": user.status,
        "created_at": _iso(user.created_at), "last_access_at": _iso(last_access),
    }


def user_detail(db: Session, user_id: str) -> dict | None:
    user = db.get(User, user_id)
    if user is None:
        return None
    profile = db.get(Profile, user_id)
    last_access = db.scalar(select(func.max(AuthSession.last_activity_at)).where(AuthSession.user_id == user_id))
    sessions = db.scalars(
        select(AuthSession).where(AuthSession.user_id == user_id).order_by(AuthSession.created_at.desc()).limit(5)
    ).all()
    events = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.subject_id == user_id, AuditEvent.event.in_(ADMIN_EVENTS + ACCOUNT_EVENTS))
        .order_by(AuditEvent.occurred_at.desc())
        .limit(20)
    ).all()
    people = _names(db, {event.actor_id for event in events if event.actor_id} | {user_id})
    return {
        **_user_row(user, profile.display_name if profile else None, profile.avatar_url if profile else None, last_access),
        "verified_at": _iso(user.verified_at),
        "sessions": [
            {"created_at": _iso(item.created_at), "last_activity_at": _iso(item.last_activity_at),
             "active": item.revoked_at is None}
            for item in sessions
        ],
        "history": [_event_row(event, people) for event in events],
    }


def _names(db: Session, user_ids: set[str]) -> dict[str, dict]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(User.id, User.email, Profile.display_name)
        .outerjoin(Profile, Profile.user_id == User.id)
        .where(User.id.in_(user_ids))
    ).all()
    return {uid: {"id": uid, "email": email, "name": name or email.split("@")[0]} for uid, email, name in rows}


def _event_row(event: AuditEvent, people: dict[str, dict]) -> dict:
    return {
        "id": event.id,
        "event": event.event,
        "outcome": event.outcome,
        "occurred_at": _iso(event.occurred_at),
        "actor": people.get(event.actor_id) if event.actor_id else None,
        "subject": people.get(event.subject_id) if event.subject_id else None,
        "details": event.details if event.event in ADMIN_EVENTS else {},
    }


def list_audit(db: Session, event: str | None = None, actor_id: str | None = None,
               page: int = 1, size: int = 30) -> dict:
    query = select(AuditEvent).where(AuditEvent.event.in_((event,) if event else ADMIN_EVENTS))
    if actor_id:
        query = query.where(AuditEvent.actor_id == actor_id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(AuditEvent.occurred_at.desc(), AuditEvent.id).offset((page - 1) * size).limit(size)).all()
    people = _names(db, {uid for row in rows for uid in (row.actor_id, row.subject_id) if uid})
    return {
        "items": [_event_row(row, people) for row in rows],
        "pagination": {"page": page, "size": size, "total": total, "pages": max(1, math.ceil(total / size))},
    }

