"""Start and seed the integrated application on the existing local database."""

import argparse
import json
import os
import signal
import subprocess
import sys
import time
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen

from showcase import CANDIDATE_NAME, SEED_PASSWORD, TEACHERS, TEACHER_PROFILES

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL_ENV = ROOT.parent / "labsoft/backend/.env"
RUN = Path("/tmp/opencode/aprovaai-local")
ORIGIN = "http://localhost:3000"
SERVICES = {
    "identity": ("backend/services/identity", 18101),
    "learning": ("backend/services/learning", 18102),
    "catalog": ("backend/services/catalog", 18103),
    "subscription": ("backend/apps/SubscriptionService", 18104),
    "access": ("backend/apps/AccessService", 18105),
    "engagement": ("backend/services/engagement", 18106),
    "psp": ("backend/apps/MockPSPService", 18110),
    "payment": ("backend/apps/PaymentService", 18108),
    "checkout": ("backend/apps/CheckoutService", 18107),
}
SCHEMAS = ("identity", "learning", "catalog", "subscription", "engagement", "payment", "checkout")
def local_url():
    from sqlalchemy.engine import make_url

    raw = os.environ.get("DATABASE_URL")
    if not raw:
        for path in (ROOT / "backend/.env", ROOT / ".env", ORIGINAL_ENV):
            if path.is_file():
                raw = read_env(path).get("DATABASE_URL")
                if raw:
                    break
    if not raw:
        raise RuntimeError("Defina DATABASE_URL ou crie backend/.env com a URL do PostgreSQL local")
    url = make_url(raw.strip().strip('"').strip("'"))
    if url.host not in {"localhost", "127.0.0.1", "::1"} or url.database != "aprovaai" or (url.port or 5432) != 5432:
        raise RuntimeError("Recusado: somente PostgreSQL local localhost:5432/aprovaai")
    return url


def schema_url(url, schema):
    return url.set(drivername="postgresql+psycopg", query={"options": f"-csearch_path={schema}"}).render_as_string(hide_password=False)


def save(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and not path.read_text().startswith("# gerado por scripts/local.py\n"):
        raise RuntimeError(f"Arquivo não gerenciado; não vou sobrescrever: {path}")
    path.write_text("# gerado por scripts/local.py\n" + text)
    path.chmod(0o600)


def read_env(path):
    return dict(line.split("=", 1) for line in path.read_text().splitlines()
                if "=" in line and not line.lstrip().startswith("#"))


def setup():
    if state_file().exists():
        raise RuntimeError("Encerre os processos com down antes de executar setup")
    url = local_url()
    print("Destino confirmado: localhost:5432/aprovaai; schema public será mantido.", flush=True)
    clean_env = {key: value for key, value in os.environ.items() if key != "VIRTUAL_ENV"}
    for name, (directory, _) in SERVICES.items():
        if name == "psp":
            continue  # PaymentService's environment also has the mock PSP's dependencies.
        print("Instalando", name, flush=True)
        subprocess.run(["uv", "sync", "--locked"], cwd=ROOT / directory, env=clean_env, check=True)
    if not (ROOT / "frontend/node_modules").exists():
        subprocess.run(["npm", "ci"], cwd=ROOT / "frontend", check=True)

    identity_example = read_env(ROOT / SERVICES["identity"][0] / ".env.example")
    catalog_example = read_env(ROOT / SERVICES["catalog"][0] / ".env.example")
    internal_token = identity_example["INTERNAL_SERVICE_TOKEN"]
    if len(internal_token) < 16:
        raise RuntimeError("Configure a chave interna local nos .env.example")

    import psycopg
    from psycopg import sql

    with psycopg.connect(host=url.host, port=url.port or 5432, dbname=url.database,
                         user=url.username, password=url.password, connect_timeout=5) as db:
        if not db.execute("SELECT has_database_privilege(current_user, current_database(), 'CREATE')").fetchone()[0]:
            raise RuntimeError("O usuário do .env não pode criar schemas neste banco")
        for schema in SCHEMAS:
            owner = db.execute("SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname=%s", (schema,)).fetchone()
            if owner and owner[0] != url.username:
                raise RuntimeError(f"Schema {schema} pertence a outro usuário; nada será alterado nele")
            db.execute(sql.SQL("CREATE SCHEMA IF NOT EXISTS {}").format(sql.Identifier(schema)))
        db.commit()

    base = {
        "IDENTITY_URL": "http://127.0.0.1:18101", "LEARNING_URL": "http://127.0.0.1:18102",
        "CATALOG_URL": "http://127.0.0.1:18103", "SUBSCRIPTION_URL": "http://127.0.0.1:18104",
        "ACCESS_URL": "http://127.0.0.1:18105", "ENGAGEMENT_URL": "http://127.0.0.1:18106",
        "CHECKOUT_URL": "http://127.0.0.1:18107", "PAYMENT_URL": "http://127.0.0.1:18108",
        "PSP_URL": "http://127.0.0.1:18110", "FRONTEND_ORIGIN": ORIGIN,
    }
    by_service = {
        "identity": {"AA_FRONTEND_ORIGIN": ORIGIN, "AA_PUBLIC_APP_URL": ORIGIN,
                     "AA_PASSWORD_RESET_URL": ORIGIN + "/recuperar-acesso", "AA_COOKIE_SECURE": "false",
                     "AA_EMAIL_FLOWS_ENABLED": "false",
                     "AA_MEDIA_ROOT": str(ROOT / "backend/services/identity/private_uploads"),
                     "AA_JWT_PRIVATE_KEY_B64": identity_example["AA_JWT_PRIVATE_KEY_B64"]},
        "learning": {"LEARNING_DEMO_MODE": "false", "STORAGE_DIR": str(ROOT / "backend/services/learning/storage")},
        "catalog": {"CATALOG_DEMO_MODE": "false", "MEDIA_ROOT": str(ROOT / "backend/services/catalog/var/media"),
                    "MEDIA_SIGNING_KEY": catalog_example["MEDIA_SIGNING_KEY"]},
        "engagement": {"LEARNING_DEMO_MODE": "false"},
        "subscription": {},
        "payment": {"PAYMENT_SELF_URL": "http://127.0.0.1:18108"},
        "checkout": {},
        "psp": {},
        "access": {},
    }
    for name, (directory, _) in SERVICES.items():
        settings = {**base, "INTERNAL_SERVICE_TOKEN": internal_token, **by_service[name]}
        if name in SCHEMAS:
            settings["DATABASE_URL"] = schema_url(url, name)
        save(ROOT / directory / ".env", "".join(f"{key}={value}\n" for key, value in settings.items()))

    frontend = {"NEXT_PUBLIC_AUTH_ENABLED": "true", "NEXT_PUBLIC_EMAIL_FLOWS_ENABLED": "false",
                "BACKEND_URL": base["LEARNING_URL"], **base}
    save(ROOT / "frontend/.env.local", "".join(f"{key}={value}\n" for key, value in frontend.items()))
    for name in SCHEMAS:
        directory = ROOT / SERVICES[name][0]
        env = {**clean_env, **base, "INTERNAL_SERVICE_TOKEN": internal_token,
               **by_service[name], "DATABASE_URL": schema_url(url, name)}
        print("Migrando", name, flush=True)
        subprocess.run([str(directory / ".venv/bin/python"), "-m", "alembic", "upgrade", "head"],
                       cwd=directory, env=env, check=True)
        subprocess.run([str(directory / ".venv/bin/python"), "-m", "alembic", "check"],
                       cwd=directory, env=env, check=True)
    print("Preparado. Nenhuma tabela de public foi removida. Execute 'up' e depois 'seed'.")


def service_env(name):
    path = ROOT / SERVICES[name][0] / ".env"
    if not path.is_file():
        raise RuntimeError(f"Falta {path}; execute setup")
    return {**os.environ, **read_env(path)}


def proc_start(pid):
    try:
        return (Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)[1].split()[19])
    except (FileNotFoundError, IndexError):
        return None


def owned(pid, started, directory):
    try:
        return proc_start(pid) == started and Path(f"/proc/{pid}/cwd").resolve() == directory.resolve()
    except (FileNotFoundError, PermissionError):
        return False


def state_file():
    return RUN / "processes.json"


def health(port, frontend=False):
    target = ORIGIN if frontend else f"http://127.0.0.1:{port}/api/health"
    try:
        with urlopen(target, timeout=2) as response:
            return response.status == 200
    except Exception:
        return False


def up():
    if state_file().exists():
        raise RuntimeError("Há um registro de processos; use status/down antes de subir novamente")
    RUN.mkdir(parents=True, exist_ok=True)
    targets = [(name, ROOT / directory, port) for name, (directory, port) in SERVICES.items()]
    targets.append(("frontend", ROOT / "frontend", 3000))
    if any(health(port, name == "frontend") for name, _, port in targets):
        raise RuntimeError("Uma das portas já responde. Confira os serviços antes de continuar")
    processes = {}
    try:
        for name, directory, port in targets:
            if name == "frontend":
                env = {**os.environ, **read_env(directory / ".env.local")}
                command = ["npm", "run", "dev", "--", "--hostname", "localhost", "--port", "3000"]
            else:
                env = service_env(name)
                python = ROOT / SERVICES["payment"][0] / ".venv/bin/python" if name == "psp" else directory / ".venv/bin/python"
                command = [str(python), "-m", "uvicorn", "app.main:app",
                           "--host", "127.0.0.1", "--port", str(port)]
            with (RUN / f"{name}.log").open("w") as log:
                process = subprocess.Popen(command, cwd=directory, env=env, stdout=log, stderr=subprocess.STDOUT,
                                           start_new_session=True)
            processes[name] = {"pid": process.pid, "started": proc_start(process.pid), "directory": str(directory), "port": port}
            state_file().write_text(json.dumps(processes))
            for _ in range(120):
                if process.poll() is not None:
                    raise RuntimeError(f"{name} encerrou; consulte {RUN / (name + '.log')}")
                if health(port, name == "frontend"):
                    print(f"{name}: http://{'localhost' if name == 'frontend' else '127.0.0.1'}:{port}", flush=True)
                    break
                time.sleep(.5)
            else:
                raise RuntimeError(f"{name} não respondeu; consulte {RUN / (name + '.log')}")
    except Exception:
        down()
        raise


def down():
    if not state_file().exists():
        print("Nenhum processo registrado")
        return
    processes = json.loads(state_file().read_text())
    for name, record in reversed(list(processes.items())):
        pid = record["pid"]
        if owned(pid, record["started"], Path(record["directory"])):
            os.killpg(pid, signal.SIGTERM)
            print("Encerrado:", name)
    state_file().unlink()


def status():
    if not state_file().exists():
        print("Nenhum processo registrado")
        return
    for name, record in json.loads(state_file().read_text()).items():
        alive = owned(record['pid'], record['started'], Path(record['directory']))
        print(f"{name}: {'ok' if alive and health(record['port'], name == 'frontend') else 'parado'}")


def reset():
    """Remove data from the local integration and legacy schemas; setup creates them again."""
    if state_file().exists():
        raise RuntimeError("Encerre os serviços com down antes do reset")
    url = local_url()
    if input("Apagar TODOS os dados de localhost:5432/aprovaai, inclusive public? Digite aprovaai: ") != "aprovaai":
        raise RuntimeError("Reset cancelado")

    import psycopg
    from psycopg import sql

    with psycopg.connect(host=url.host, port=url.port or 5432, dbname=url.database,
                         user=url.username, password=url.password, connect_timeout=5) as db:
        owns_database = db.execute("SELECT pg_get_userbyid(datdba)=current_user FROM pg_database WHERE datname=current_database()").fetchone()[0]
        if not owns_database:
            raise RuntimeError("O usuário do .env não é dono do banco; reset recusado")
        for schema in (*SCHEMAS, "public"):
            owner = db.execute("SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname=%s", (schema,)).fetchone()
            if owner and owner[0] not in {url.username, "pg_database_owner"}:
                raise RuntimeError(f"Schema {schema} pertence a outro usuário; reset recusado")
        for schema in (*SCHEMAS, "public"):
            db.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(schema)))
        db.execute("CREATE SCHEMA public")
        db.commit()
    print("Banco local vazio. Agora execute setup, up e seed, nessa ordem.")


def seed_learning_activity(request, student, course_id, lesson_id, fraction):
    history = request("engagement", "GET", "/api/library/history", student)
    if not any(row["lesson_id"] == lesson_id for row in history):
        playback = request("learning", "GET", f"/api/learning/lessons/{lesson_id}/playback", student)
        if playback["duration_seconds"] and playback["position_seconds"] == 0 and not playback["completed"]:
            request("learning", "PATCH", f"/api/learning/lessons/{lesson_id}/progress", student, json={
                "media_id": playback["media_id"],
                "position_seconds": playback["duration_seconds"] * fraction,
            })
        request("engagement", "POST", f"/api/library/history/{lesson_id}", student)

    ratings = request("engagement", "GET", "/api/interactions/ratings", student)
    given = {(row["target_type"], row["target_id"]): row["stars"] for row in ratings}
    for target_type, target_id, stars in (("course", course_id, 4), ("lesson", lesson_id, 5)):
        current = given.get((target_type, target_id))
        # A course rating made before the catalog mirror existed is sent again unchanged so the catalog average catches up.
        if current is None or target_type == "course":
            request("engagement", "PUT", f"/api/interactions/ratings/{target_id}", student,
                    json={"target_type": target_type, "stars": current or stars})


def seed_certificate(request, student, course_id):
    certificates = request("learning", "GET", "/api/learning/certificates", student)
    if any(certificate["course_id"] == course_id for certificate in certificates):
        return

    course = request("learning", "GET", f"/api/learning/courses/{course_id}", student)
    lessons = course["lessons"]
    incomplete = [lesson for lesson in lessons if not lesson["completed"]]
    if not lessons or any(not lesson["playable"] or not lesson["duration_seconds"] for lesson in incomplete):
        raise RuntimeError(f"Seed: {course['title']} tem aulas sem vídeo disponível para emitir certificado")

    history = request("engagement", "GET", "/api/library/history", student)
    viewed_ids = {item["lesson_id"] for item in history}
    for lesson in lessons:
        lesson_id = lesson["id"]
        if not lesson["completed"]:
            request("learning", "PATCH", f"/api/learning/lessons/{lesson_id}/progress", student, json={
                "media_id": lesson["media_id"],
                "position_seconds": lesson["duration_seconds"],
            })
        if lesson_id not in viewed_ids:
            request("engagement", "POST", f"/api/library/history/{lesson_id}", student)

    request("learning", "POST", f"/api/learning/courses/{course_id}/certificate", student)


def seed_question(request, student, course_id, lesson_id, prompt):
    questions = request("engagement", "GET", "/api/questions/me", student)
    for question in questions:
        if question["course_id"] == course_id and question["prompt"] == prompt:
            return question
    return request("engagement", "POST", "/api/questions", student,
                   json={"course_id": course_id, "lesson_id": lesson_id, "prompt": prompt})


def confirm_seed_checkout(request, student, key, payload):
    checkout = request("checkout", "POST", "/api/checkout",
                       {**student, "Idempotency-Key": key}, json={"method": "pix", **payload})
    deadline = time.monotonic() + 30
    while checkout["status"] == "processing" and time.monotonic() < deadline:
        time.sleep(.25)
        checkout = request("checkout", "GET", f"/api/checkout/{checkout['checkout_id']}", student)
    if checkout["status"] != "ok":
        raise RuntimeError(f"Pagamento simulado não confirmado ({key}): {checkout['status']}")


def seed_course_purchase(request, student, course_id):
    subscriptions = request("subscription", "GET", "/api/subscriptions/me", student)
    for item in subscriptions["items"]:
        if item["course_id"] == course_id and item["status"] == "active":
            if item["price"] > 0:
                return
            # Checkout blocks duplicate access, including the old seed's free enrollment.
            request("subscription", "DELETE", f"/api/subscriptions/me/{course_id}", student)
            break
    key = f"seed-course-{subscriptions['user_id']}-{course_id}"
    confirm_seed_checkout(request, student, key, {"plan": "one_time", "course_id": course_id})


def seed(video_dir=None):
    from showcase_videos import animated_video_sources

    videos = animated_video_sources(video_dir)
    local_url()
    # Refuse payment simulation unless the configured PSP is the local mock.
    if (service_env("payment").get("PSP_URL", "").rstrip("/") != "http://127.0.0.1:18110"
            or service_env("checkout").get("PAYMENT_URL", "").rstrip("/") != "http://127.0.0.1:18108"):
        raise RuntimeError("Seed de pagamentos exige o PSP simulado local")
    from sqlalchemy.engine import make_url
    for name in SCHEMAS:
        url = make_url(service_env(name)["DATABASE_URL"])
        if (url.host not in {"localhost", "127.0.0.1", "::1"} or url.database != "aprovaai"
                or (url.port or 5432) != 5432 or url.query.get("options") != f"-csearch_path={name}"):
            raise RuntimeError(f"Configuração de banco não local ou schema divergente: {name}")
    # Check running services before creating accounts.
    if any(not health(SERVICES[name][1]) for name in SERVICES):
        raise RuntimeError("Suba todos os serviços locais com scripts/local.sh up antes do seed")
    RUN.mkdir(parents=True, exist_ok=True)

    identity = ROOT / SERVICES["identity"][0]
    tokens = json.loads(subprocess.check_output(
        [str(identity / ".venv/bin/python"), "-m", "app.seed_local", "--tokens"], cwd=identity,
        env={**service_env("identity"), "APROVAAI_LOCAL_SEED_PASSWORD": SEED_PASSWORD,
             "APROVAAI_LOCAL_TEACHERS": json.dumps(TEACHERS),
             "APROVAAI_LOCAL_STUDENTS": json.dumps({"candidato": CANDIDATE_NAME})}, text=True))
    print("Contas locais criadas/preservadas pela identidade.")

    urls = {name: f"http://127.0.0.1:{port}" for name, (_, port) in SERVICES.items()}
    seed_content(urls, tokens, ORIGIN, RUN, videos)
    print("Contas locais: admin.local@exemplo.com, professor.local@exemplo.com,")
    print("aluno.local@exemplo.com, aluno-plano.local@exemplo.com e candidato.local@exemplo.com")
    print(f"Senha compartilhada de teste: {SEED_PASSWORD}")


def seed_teacher_profiles(request, tokens, origin):
    path = "/api/v1/profiles/me/teacher"
    updated = 0
    for name, defaults in TEACHER_PROFILES.items():
        teacher = {"Authorization": f"Bearer {tokens[name]}", "Origin": origin}
        profile = request("identity", "GET", path, teacher)
        missing = {field: value for field, value in defaults.items() if not profile[field].strip()}
        if missing:
            request("identity", "PATCH", path, teacher, data={"details": json.dumps(missing)})
            updated += 1
    return updated


def seed_content(urls, tokens, origin, run_dir, videos=None):
    """Populate the same scenario with the authenticated APIs of either environment."""
    import httpx
    from io import BytesIO
    from PIL import Image
    from reportlab.pdfgen import canvas
    from showcase import COURSES, lessons_for
    from showcase_materials import material_pdf, materials_for
    from showcase_videos import seed_lesson_video

    videos = videos or {}
    run_dir.mkdir(parents=True, exist_ok=True)
    video = run_dir / "aula-local.mp4"
    if not video.exists():
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi",
                        "-i", "testsrc=size=320x180:rate=24", "-t", "8", "-c:v", "libx264",
                        "-pix_fmt", "yuv420p", str(video)], check=True)

    with httpx.Client(timeout=30, trust_env=False) as client:
        def request(service, method, path, headers=None, *, missing_ok=False, **kwargs):
            result = client.request(method, urls[service] + path, headers=headers, **kwargs)
            if missing_ok and result.status_code == 404:
                return None
            if result.is_error:
                raise RuntimeError(f"Seed: {service} {method} {path}: HTTP {result.status_code}: {result.text[:500]}")
            result.raise_for_status()
            if result.status_code == 204:
                return None
            return result.json()

        updated_profiles = seed_teacher_profiles(request, tokens, origin)
        print(f"Perfis públicos de professores preenchidos: {updated_profiles}")

        student = {"Authorization": f"Bearer {tokens['aluno']}", "Origin": origin}
        plan_student = {"Authorization": f"Bearer {tokens['aluno-plano']}", "Origin": origin}
        purchased_courses = {"fisica-enem-mecanica", "fisica-quantica"}
        activity_courses = {}
        listings = {}
        for key, title, owner, cover, subject, area, exams, summary, price, published, audience in COURSES:
            teacher = {"Authorization": f"Bearer {tokens[owner]}", "Origin": origin}
            if owner not in listings:
                listing = request("catalog", "GET", "/api/teacher/courses/summary?size=100", teacher)
                items = listing["items"]
                for page in range(2, listing["pagination"]["pages"] + 1):
                    items.extend(request("catalog", "GET", f"/api/teacher/courses/summary?size=100&page={page}", teacher)["items"])
                listings[owner] = items
            items = listings[owner]
            matches = [item for item in items if item["title"] == title]
            if len(matches) > 1:
                raise RuntimeError(f"Cursos duplicados com título {title}; seed interrompido")
            course = matches[0] if matches else None
            cover_url = f"/images/courses/{cover}" if cover.endswith(".webp") else f"/{cover}"
            access_type = "paid" if price != "0.00" else "free"
            if course is None:
                course = request("catalog", "POST", "/api/courses", teacher, json={
                    "title": title, "subject": subject, "area": area, "summary": summary,
                    "audience": audience, "exams": exams,
                    "access_type": access_type, "price": price, "cover_url": cover_url,
                })
            elif key in purchased_courses and (
                course["access_type"] != access_type or Decimal(course["price"]) != Decimal(price)
            ):
                course = request("catalog", "PATCH", f"/api/courses/{course['id']}", teacher,
                                 json={"access_type": access_type, "price": price})
            course_id = course["id"]
            existing = request("learning", "GET", f"/api/learning/courses/{course_id}/lessons", teacher)
            by_position = {lesson["position"]: lesson for lesson in existing}
            lesson_ids = []

            for position, (lesson_title, description, section) in enumerate(lessons_for(key), 1):
                lesson = by_position.get(position)
                if lesson is None:
                    lesson = request("learning", "POST", "/api/learning/lessons", teacher, json={
                        "course_id": course_id, "title": lesson_title, "description": description,
                        "section_title": section, "position": position,
                    })
                elif lesson["title"] != lesson_title:
                    raise RuntimeError(f"Aula {position} de {title} foi alterada; não vou sobrescrevê-la")
                lesson_ids.append(lesson["id"])
                path, filename = videos.get((key, position), (video, None))
                seed_lesson_video(request, teacher, lesson, path, filename)
                if key == "fisica-enem-mecanica" and lesson_title == "Leis de Newton e suas aplicações" and not lesson["thumbnail_id"]:
                    source = ROOT / "frontend/public/images/video/leis-de-newton.webp"
                    output = BytesIO()
                    with Image.open(source) as image:
                        image.save(output, format="PNG")
                    thumbnail = request("learning", "POST", "/api/media/thumbnails", teacher,
                                        files={"file": ("leis-de-newton.png", output.getvalue(), "image/png")})
                    request("learning", "PATCH", f"/api/learning/lessons/{lesson['id']}/thumbnail", teacher,
                            json={"media_id": thumbnail["id"]})

            materials = list(materials_for(key))
            if materials:
                preview = request("catalog", "GET", f"/api/courses/{course_id}/preview", teacher)
                existing_titles = {item["title"] for item in preview["materials"]}
                for material_title, access_level, sections in materials:
                    if material_title in existing_titles:
                        continue
                    content = material_pdf(title, material_title, sections)
                    request("catalog", "POST", f"/api/courses/{course_id}/materials/upload", teacher,
                            data={"title": material_title, "kind": "PDF", "access_level": access_level},
                            files={"file": (f"{material_title}.pdf", content, "application/pdf")})

            if published and course["status"] != "published":
                request("catalog", "POST", f"/api/courses/{course_id}/publication", teacher,
                        json={"action": "publish"})
            if published and price == "0.00":
                request("subscription", "POST", "/api/subscriptions", student, json={"course_id": course_id})
            if key in purchased_courses:
                activity_courses[key] = (course_id, lesson_ids, teacher)
            print(f"{title}: {len(lesson_ids)} aulas ({'publicado' if published else 'rascunho'})")

        subscription = request("subscription", "GET", "/api/subscriptions/me", plan_student)
        plan = subscription["complete_plan"]
        if plan is None:
            quote = request("checkout", "GET", "/api/checkout/quote?plan=monthly")
            if quote["amount_cents"] != 4990:
                raise RuntimeError("Preço do plano divergente; seed interrompido")
            key = f"seed-complete-plan-{subscription['user_id']}"
            confirm_seed_checkout(request, plan_student, key, {"plan": "monthly"})
        elif plan["status"] != "active" or plan["price"] != 4990:
            raise RuntimeError("Plano anterior está inativo ou divergente; seed não altera decisões do usuário")

        mechanics, mechanics_lessons, _ = activity_courses["fisica-enem-mecanica"]
        quantum, quantum_lessons, teacher = activity_courses["fisica-quantica"]
        for course_id in (mechanics, quantum):
            seed_course_purchase(request, student, course_id)
        seed_certificate(request, student, quantum)
        mechanics_lesson = mechanics_lessons[0]
        quantum_lesson = quantum_lessons[0]
        seed_learning_activity(request, student, mechanics, mechanics_lesson, fraction=0.5)
        seed_learning_activity(request, plan_student, quantum, quantum_lesson, fraction=0.25)
        seed_question(request, student, mechanics, mechanics_lesson,
                      "Como posso revisar o conteúdo desta primeira aula?")
        question = seed_question(request, plan_student, quantum, quantum_lesson,
                                 "Como o efeito fotoelétrico se relaciona com o conteúdo desta aula?")
        if question["status"] == "pending":
            request("engagement", "PATCH", f"/api/questions/{question['id']}/answer", teacher, json={
                "answer": "Compare como a luz transfere energia aos elétrons e use o exemplo da terceira aula para revisar.",
            })

        comments_path = f"/api/interactions/lessons/{quantum_lesson}/comments"
        content = "A introdução ajudou a entender por que a física clássica precisava de novos modelos."
        comments = request("engagement", "GET", comments_path, plan_student)
        if not any(row["author_id"] == subscription["user_id"] and row["content"] == content for row in comments):
            request("engagement", "POST", comments_path, plan_student, json={"content": content})

        reported_lesson = mechanics_lessons[1]
        report = request("engagement", "GET", f"/api/moderation/reports/my/lesson/{reported_lesson}", student)
        if not report["reported"]:
            request("engagement", "POST", "/api/moderation/reports", student, json={
                "item_type": "lesson", "item_id": reported_lesson,
                "reason": "O exemplo do exercício não corresponde à descrição da aula.",
            })

        candidate = {"Authorization": f"Bearer {tokens['candidato']}", "Origin": origin}
        if request("identity", "GET", "/api/v1/teacher-applications/me", candidate, missing_ok=True) is None:
            output = BytesIO()
            pdf = canvas.Canvas(output)
            pdf.drawString(64, 760, "DOCUMENTO FICTÍCIO - TESTE LOCAL")
            pdf.drawString(64, 730, CANDIDATE_NAME)
            pdf.save()
            document = request("identity", "POST", "/api/v1/media/documents", candidate,
                               files={"file": ("documento-teste.pdf", output.getvalue(), "application/pdf")})
            request("identity", "POST", "/api/v1/teacher-applications", candidate, json={
                "legal_name": CANDIDATE_NAME,
                "professional_summary": "Perfil fictício de docente para validar o fluxo de cadastro e avaliação.",
                "expertise": "Ensino médio e preparação para vestibulares",
                "document_ids": [document["id"]],
            })
        print("Cenário preparado: materiais complementares, certificado de Física Quântica, uma denúncia e uma candidatura.")
    print("Pagamentos individuais e assinaturas demonstrativas: somente PSP simulado, sem cobrança real.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("setup", "up", "seed", "status", "down", "reset"))
    parser.add_argument("--video-dir", type=Path, help="Pasta dos MP4 animados usados pelo seed")
    args = parser.parse_args()
    if args.video_dir is not None and args.command != "seed":
        parser.error("--video-dir só pode ser usado com seed")
    try:
        if args.command == "seed":
            seed(args.video_dir)
        else:
            globals()[args.command]()
    except (RuntimeError, subprocess.CalledProcessError, OSError) as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        sys.exit(1)
