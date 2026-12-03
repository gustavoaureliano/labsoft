"""Demo data for the dashboards on the local integration (run after `local.sh seed`).

Adds four extra students, past logins over the last year, lesson progress, history,
favorites and playlists so the student history and the admin overview have data.
Only targets the local PostgreSQL/services started by scripts/local.py. Safe to re-run.
"""

import json
import random
import subprocess
import sys

import httpx

from local import ORIGIN, SEED_PASSWORD, SERVICES, ROOT, service_env
from showcase import COURSES

FREE_TITLES = {title for _, title, *_rest in COURSES if _rest[6] == "0.00" and _rest[7]}


def main():
    identity = ROOT / SERVICES["identity"][0]
    tokens = json.loads(subprocess.check_output(
        [str(identity / ".venv/bin/python"), "-m", "app.seed_dashboard"], cwd=identity,
        env={**service_env("identity"), "APROVAAI_LOCAL_SEED_PASSWORD": SEED_PASSWORD}, text=True))
    admin_token = tokens.pop("admin", None)
    print(f"Identidade: {len(tokens)} alunos e logins dos últimos 12 meses.")
    rng = random.Random(7)

    with httpx.Client(timeout=30, trust_env=False) as client:
        def call(service, method, path, token, ok=(), **kwargs):
            port = SERVICES[service][1]
            headers = {"Authorization": f"Bearer {token}", "Origin": ORIGIN}
            response = client.request(method, f"http://127.0.0.1:{port}{path}", headers=headers, **kwargs)
            if response.status_code in ok:
                return None
            response.raise_for_status()
            return response.json() if response.content else None

        catalog = call("catalog", "GET", "/api/courses?size=100", tokens["aluno"])["items"]
        free_ids = [course["id"] for course in catalog if course["title"] in FREE_TITLES]

        def watch(token, lesson, fraction):
            if not lesson.get("playable") or not lesson.get("media_id") or not lesson.get("duration_seconds"):
                return False
            position = round(lesson["duration_seconds"] * fraction, 2)
            call("learning", "PATCH", f"/api/learning/lessons/{lesson['id']}/progress", token,
                 json={"media_id": lesson["media_id"], "position_seconds": position})
            call("engagement", "POST", f"/api/library/history/{lesson['id']}", token)
            return True

        def study(name, token, plan):
            """plan: per course index -> (lessons completed, partially watched lesson?)"""
            courses = [c for c in call("learning", "GET", "/api/learning/courses", token) if c["access_status"] == "active"]
            courses.sort(key=lambda c: c["title"])
            touched = []
            for index, (done, partial) in plan.items():
                if index >= len(courses):
                    continue
                lessons = sorted(courses[index]["lessons"], key=lambda lesson: lesson["position"])
                for lesson in lessons[:done]:
                    if watch(token, lesson, 1.0):
                        touched.append(lesson)
                if partial and len(lessons) > done and watch(token, lessons[done], rng.uniform(.25, .7)):
                    touched.append(lessons[done])
            print(f"{name}: {len(touched)} aulas com progresso em {len(plan)} cursos.")
            return courses, touched

        # Main test student (complete plan, access to all published courses).
        token = tokens["aluno-plano"]
        courses, touched = study("aluno-plano", token, {0: (8, True), 1: (3, True), 2: (12, False), 3: (1, True),
                                                       4: (5, True), 5: (0, True), 6: (2, False)})
        for lesson in rng.sample(touched, min(5, len(touched))):
            call("engagement", "POST", f"/api/library/favorites/{lesson['id']}", token, ok=(409,))
        all_lessons = [lesson for course in courses for lesson in sorted(course["lessons"], key=lambda l: l["position"])]
        unseen = [lesson for lesson in all_lessons if lesson not in touched]
        playlists = {
            "Revisão para o ENEM": rng.sample(touched, min(6, len(touched))),
            "Assistir depois": unseen[:4],
            "Biologia celular": [l for c in courses if "Biologia" in c["title"] for l in c["lessons"]][:5],
        }
        existing = {p["name"]: p["id"] for p in call("engagement", "GET", "/api/library/playlists", token)}
        for name, lessons in playlists.items():
            playlist_id = existing.get(name) or call("engagement", "POST", "/api/library/playlists", token,
                                                     json={"name": name})["id"]
            call("engagement", "PUT", f"/api/library/playlists/{playlist_id}/lessons", token,
                 json={"lesson_ids": [lesson["id"] for lesson in lessons]})
        print(f"aluno-plano: favoritos e {len(playlists)} playlists.")

        # Other students: free courses only.
        for name, token in tokens.items():
            if name == "aluno-plano":
                continue
            for course_id in free_ids:
                call("subscription", "POST", "/api/subscriptions", token, ok=(409,), json={"course_id": course_id})
            plan = {index: (rng.randint(0, 6), rng.random() < .7) for index in range(len(free_ids)) if rng.random() < .8}
            study(name, token, plan or {0: (2, True)})

        seed_reports(call, tokens)
        seed_admin_actions(call, admin_token)

    print("Pronto. Novas contas: aluna-ana, aluno-bruno, aluna-carla, aluno-diego, aluno-eduardo (suspenso) e aluna-fernanda (professora) — .local@exemplo.com, mesma senha do seed.")


LESSON_REPORTS = [
    # (lesson index in the free lessons, reporters, category, reason, minute in seconds)
    (0, ["aluna-ana", "aluno-bruno", "aluna-carla"], "incorrect", "A fórmula mostrada no quadro está diferente da explicação.", 4),
    (1, ["aluno-diego", "aluna-ana"], "media", "O áudio fica abafado e some por alguns segundos.", 2),
    (2, ["aluno-bruno"], "copyright", "Os slides parecem copiados de outro cursinho.", None),
    (3, ["aluna-carla"], "other", "A aula termina de repente, parece cortada.", 6),
]


def seed_reports(call, tokens):
    """Reports with categories and video minutes so the moderation queue has cases to review."""
    courses = [c for c in call("learning", "GET", "/api/learning/courses", tokens["aluna-ana"]) if c["access_status"] == "active"]
    lessons = [lesson for course in sorted(courses, key=lambda c: c["title"])
               for lesson in sorted(course["lessons"], key=lambda l: l["position"])]
    if len(lessons) < 5:
        print("Denúncias: aulas gratuitas insuficientes, etapa ignorada.")
        return
    created = 0
    for index, reporters, category, reason, minute in LESSON_REPORTS:
        for offset, name in enumerate(reporters):
            report = call("engagement", "POST", "/api/moderation/reports", tokens[name], ok=(409,), json={
                "item_type": "lesson", "item_id": lessons[index]["id"], "category": category,
                "reason": reason if offset == 0 else f"Mesmo problema: {reason.lower()}",
                "timestamp_seconds": None if minute is None else minute + offset,
            })
            created += report is not None

    # A spam comment reported by two students, and one held by the automatic filter.
    lesson_id = lessons[4]["id"]
    path = f"/api/interactions/lessons/{lesson_id}/comments"
    spam = "Quer passar fácil? Chama no meu perfil que vendo o resumo pronto."
    existing = [c for c in call("engagement", "GET", path, tokens["aluno-diego"]) if c["content"] == spam]
    if not existing:
        comment = call("engagement", "POST", path, tokens["aluno-diego"], json={"content": spam})
        call("engagement", "POST", path, tokens["aluno-bruno"], json={"content": "Explicação improprio, que palavrao de aula."})
        for name, category, reason in [("aluna-ana", "spam", "Propaganda de venda de material."),
                                       ("aluna-carla", "inappropriate", "Parece golpe.")]:
            call("engagement", "POST", "/api/moderation/reports", tokens[name], ok=(409,), json={
                "item_type": "comment", "item_id": comment["id"], "category": category, "reason": reason})
            created += 1
    print(f"Moderação: {created} novas denúncias com categoria e minuto do vídeo.")


def seed_admin_actions(call, admin_token):
    """A suspended account and a promoted teacher, so the users page and the audit log have history."""
    if not admin_token:
        print("Admin: conta admin.local não encontrada, etapa ignorada.")
        return

    def find(email):
        rows = call("identity", "GET", "/api/v1/admin/users", admin_token, params={"q": email})["items"]
        return rows[0] if rows else None

    done = 0
    eduardo = find("aluno-eduardo.local@exemplo.com")
    if eduardo and eduardo["status"] == "active":
        call("identity", "PATCH", f"/api/v1/admin/users/{eduardo['id']}/status", admin_token,
             json={"status": "suspended", "reason": "Divulgou venda de respostas em vários comentários."})
        done += 1
    fernanda = find("aluna-fernanda.local@exemplo.com")
    if fernanda and fernanda["role"] == "student":
        call("identity", "PATCH", f"/api/v1/admin/users/{fernanda['id']}/role", admin_token,
             json={"role": "teacher", "reason": "Professora convidada; formação verificada pela coordenação."})
        done += 1
    print(f"Admin: {done} ações registradas na auditoria (suspensão e mudança de papel).")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError, httpx.HTTPError, OSError) as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        sys.exit(1)
