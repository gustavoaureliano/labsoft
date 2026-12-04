"""Explicit local-only verified accounts for the integrated development seed."""

import os
import json
import sys

from sqlalchemy import select, text

from app.database import SessionLocal, engine
from app.services.identity_access.models import Profile, User
from app.services.identity_access.security import hash_password, verify_password
from app.services.identity_access.config import Settings
from app.services.identity_access.services.session_service import SessionService


def main():
    password = os.environ.get("APROVAAI_LOCAL_SEED_PASSWORD", "")
    teachers = json.loads(os.environ["APROVAAI_LOCAL_TEACHERS"])
    if (engine.url.host not in {"localhost", "127.0.0.1", "::1"}
            or engine.url.database != "aprovaai" or len(password) < 16):
        raise RuntimeError("Seed exclusivo do PostgreSQL local aprovaai com senha de teste configurada")
    students = json.loads(os.environ.get("APROVAAI_LOCAL_STUDENTS", "{}"))
    with_tokens = "--tokens" in sys.argv
    ensure_password = "--ensure-password" in sys.argv
    tokens = {}
    with SessionLocal.begin() as session:
        if session.scalar(text("SELECT current_schema()")) != "identity":
            raise RuntimeError("Seed de usuários exige schema identity")
        accounts = [("admin", "admin", "Admin Local"), ("aluno", "student", "Aluno Local"),
                    ("aluno-plano", "student", "Aluno Plano Completo")]
        accounts.extend((name, "teacher", display_name) for name, display_name in teachers.items())
        accounts.extend((name, "student", display_name) for name, display_name in students.items())
        if len({name for name, _, _ in accounts}) != len(accounts):
            raise RuntimeError("Identificadores de contas de seed duplicados")
        settings = Settings.from_env() if with_tokens else None
        sessions = SessionService()
        for name, role, display_name in accounts:
            email = f"{name}.local@exemplo.com"
            existing = session.scalar(select(User).where(User.email == email))
            if existing is not None:
                if existing.role != role or existing.status != "active":
                    raise RuntimeError(f"Conta existente divergente: {email}")
                user = existing
                if ensure_password and not verify_password(user.password_hash, password):
                    key = "PREVIOUS_ADMIN_PASSWORD" if role == "admin" else "PREVIOUS_DEMO_PASSWORD"
                    previous_password = os.environ.get(key)
                    if not previous_password or not verify_password(user.password_hash, previous_password):
                        raise RuntimeError(f"Senha anterior não confere para a conta de demonstração: {email}")
                    user.password_hash = hash_password(password)
                    user.token_version += 1
                    sessions.revoke_all(session, user.id)
                profile = session.get(Profile, user.id)
                if name == "professor" and profile and profile.display_name == "Professor Local":
                    profile.display_name = display_name
            else:
                user = User(email=email, password_hash=hash_password(password), role=role,
                            status="active", is_active=True)
                session.add(user)
                session.flush()
                session.add(Profile(user_id=user.id, display_name=display_name, preferences={}))
            if settings is not None and role != "admin":
                tokens[name] = sessions.create(session, user, settings).access_token
    if with_tokens:
        print(json.dumps(tokens))
    else:
        print("Contas locais criadas/preservadas pela identidade.")


if __name__ == "__main__":
    main()
