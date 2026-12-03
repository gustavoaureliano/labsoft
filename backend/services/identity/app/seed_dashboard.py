"""Local-only demo data for dashboards: extra students and past logins (sessions) spread over a year.

Run via scripts/seed_dashboard.py; prints access tokens for the students as JSON.
"""

import json
import os
import random
from datetime import timedelta

from sqlalchemy import func, select, text

from app.database import SessionLocal, engine
from app.services.identity_access.config import Settings
from app.services.identity_access.models import AuthSession, Profile, User, utcnow
from app.services.identity_access.security import hash_password
from app.services.identity_access.services.session_service import SessionService

EXTRA_STUDENTS = {
    "aluna-ana": "Ana Beatriz Souza",
    "aluno-bruno": "Bruno Henrique Lima",
    "aluna-carla": "Carla Mendes",
    "aluno-diego": "Diego Ferreira",
    # Used by the admin area seed: one gets suspended, the other promoted to teacher.
    "aluno-eduardo": "Eduardo Martins",
    "aluna-fernanda": "Fernanda Lopes",
}
STUDENTS = ["aluno", "aluno-plano", *EXTRA_STUDENTS]


def main():
    password = os.environ.get("APROVAAI_LOCAL_SEED_PASSWORD", "")
    if (engine.url.host not in {"localhost", "127.0.0.1", "::1"}
            or engine.url.database != "aprovaai" or len(password) < 16):
        raise RuntimeError("Seed exclusivo do PostgreSQL local aprovaai com senha de teste configurada")
    rng = random.Random(42)
    now = utcnow()
    tokens = {}
    with SessionLocal.begin() as session:
        if session.scalar(text("SELECT current_schema()")) != "identity":
            raise RuntimeError("Seed de usuários exige schema identity")
        for name, display_name in EXTRA_STUDENTS.items():
            email = f"{name}.local@exemplo.com"
            if session.scalar(select(User).where(User.email == email)) is None:
                user = User(email=email, password_hash=hash_password(password), role="student",
                            status="active", is_active=True, created_at=now - timedelta(days=rng.randint(30, 330)))
                session.add(user)
                session.flush()
                session.add(Profile(user_id=user.id, display_name=display_name, preferences={}))
            # Seeded accounts count as confirmed, so an admin can reactivate them after a suspension.
            seeded = session.scalar(select(User).where(User.email == email))
            if seeded.verified_at is None:
                seeded.verified_at = seeded.created_at
        users = list(session.scalars(select(User).where(User.role.in_(["student", "teacher", "admin"]))))
        for user in users:
            already = session.scalar(select(func.count(AuthSession.id)).where(
                AuthSession.user_id == user.id, AuthSession.created_at < now - timedelta(days=35)))
            if already:
                continue  # past logins were seeded before; keep the run idempotent
            # More logins in recent months, so the annual chart shows growth.
            for _ in range(rng.randint(8, 30) if user.role == "student" else rng.randint(3, 10)):
                days_ago = int(min(rng.expovariate(1 / 90), 360))
                start = now - timedelta(days=days_ago, hours=rng.randint(0, 23), minutes=rng.randint(0, 59))
                session.add(AuthSession(user_id=user.id, created_at=start, last_activity_at=start + timedelta(minutes=40),
                                        expires_at=start + timedelta(days=30), revoked_at=start + timedelta(hours=1)))
        settings = Settings.from_env()
        for name in STUDENTS:
            user = session.scalar(select(User).where(User.email == f"{name}.local@exemplo.com"))
            if user is not None and user.status == "active" and user.role == "student":  # skip suspended or promoted demo accounts
                tokens[name] = SessionService().create(session, user, settings).access_token
        admin = session.scalar(select(User).where(User.email == "admin.local@exemplo.com"))
        if admin is not None:
            tokens["admin"] = SessionService().create(session, admin, settings).access_token
    print(json.dumps(tokens))


if __name__ == "__main__":
    main()
