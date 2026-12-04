from dataclasses import replace

from app.integrations import CourseSection, DemoIntegrations, get_current_user, get_integrations
from app.main import app
from tests.test_lessons import create_lesson, upload


def test_courses_progress_and_continuation(upload_context):
    client, _, _ = upload_context
    first, second = create_lesson(client), create_lesson(client, 2)
    media_id = upload(client)
    for lesson in (first, second):
        client.patch(f"/api/learning/lessons/{lesson['id']}/media", json={"media_id": media_id})
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-demo"]
    course_url = "/api/learning/courses/fisica-quantica"
    data = client.get(course_url).json()
    assert data["progress"] == 0 and data["continue_lesson"]["id"] == first["id"]
    client.patch(f"/api/learning/lessons/{first['id']}/progress", json={"media_id": media_id, "position_seconds": 11})
    data = client.get(course_url).json()
    assert data["progress"] == 50 and data["continue_lesson"]["id"] == second["id"]
    assert client.get("/api/learning/dashboard").json()["current_course"]["id"] == "fisica-quantica"
    assert not client.get("/api/learning/courses/fisica-enem-mecanica").json()["completed"]
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-demo-2"]
    assert client.get(course_url).status_code == 403
    assert len(client.get("/api/learning/courses").json()) == 1


def test_optional_service_failure_does_not_hide_panel(upload_context):
    client, _, _ = upload_context
    class Unavailable(DemoIntegrations):
        def recommendations(self, student_id):
            raise RuntimeError("unavailable")
        def notifications(self, user_id):
            raise RuntimeError("unavailable")
    app.dependency_overrides[get_integrations] = Unavailable
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-demo"]
    response = client.get("/api/learning/dashboard")
    assert response.status_code == 200
    assert response.json()["current_course"] is None
    assert response.json()["recommendations"] == []


def test_expired_and_blocked_courses_have_no_playback_details(upload_context):
    client, _, _ = upload_context
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-acesso-demo"]
    courses = {course["id"]: course for course in client.get("/api/learning/courses").json()}
    assert {key: course["access_status"] for key, course in courses.items()} == {
        "fisica-quantica": "expired", "fisica-enem-mecanica": "active", "biologia-celular": "blocked",
    }
    for key in ("fisica-quantica", "biologia-celular"):
        assert courses[key]["lessons"] == []
        assert courses[key]["continue_lesson"] is None
        assert client.get(f"/api/learning/courses/{key}").status_code == 403
    assert client.get("/api/learning/dashboard").json()["courses"][0]["id"] == "fisica-enem-mecanica"
    assert len(client.get("/api/learning/dashboard").json()["courses"]) == 1


def test_course_sections_follow_lesson_order_and_keep_new_lessons(upload_context):
    client, _, _ = upload_context
    from tests.test_lessons import create_lesson

    first = create_lesson(client, 1)
    second = create_lesson(client, 2)
    extra = create_lesson(client, 3)

    class Grouped(DemoIntegrations):
        def course(self, course_id):
            course = super().course(course_id)
            return replace(course, sections=(
                CourseSection("Fundamentos", (second["id"], first["id"])),
            )) if course and course_id == "fisica-quantica" else course

    app.dependency_overrides[get_integrations] = Grouped
    grouped = client.get("/api/learning/courses/fisica-quantica").json()
    assert grouped["sections"] == [
        {"title": "Fundamentos", "lesson_ids": [first["id"], second["id"]]},
        {"title": "Outras aulas", "lesson_ids": [extra["id"]]},
    ]
    assert [item["id"] for item in grouped["lessons"]] == [first["id"], second["id"], extra["id"]]

    class WithoutSections(Grouped):
        def course(self, course_id):
            course = super().course(course_id)
            return replace(course, sections=()) if course else None

    app.dependency_overrides[get_integrations] = WithoutSections
    assert client.get("/api/learning/courses/fisica-quantica").json()["sections"] == [
        {"title": "Aulas do curso", "lesson_ids": [first["id"], second["id"], extra["id"]]},
    ]


def test_teacher_can_rename_a_lesson_section(upload_context):
    client, _, _ = upload_context
    lesson = client.post("/api/learning/lessons", json={
        "course_id": "fisica-quantica", "title": "Aula do módulo", "position": 1,
        "section_title": "Fundamentos",
    }).json()

    class WithoutSections(DemoIntegrations):
        def course(self, course_id):
            course = super().course(course_id)
            return replace(course, sections=()) if course else None

    app.dependency_overrides[get_integrations] = WithoutSections
    assert client.get("/api/learning/courses/fisica-quantica").json()["sections"] == [
        {"title": "Fundamentos", "lesson_ids": [lesson["id"]]},
    ]
    updated = client.patch(f"/api/learning/lessons/{lesson['id']}", json={"section_title": "Revisão"})
    assert updated.status_code == 200 and updated.json()["section_title"] == "Revisão"
    assert client.get("/api/learning/courses/fisica-quantica").json()["sections"][0]["title"] == "Revisão"


def test_home_chooses_recent_accessible_course(upload_context):
    client, _, _ = upload_context
    quantum = create_lesson(client, 1, "fisica-quantica")
    mechanics = create_lesson(client, 1, "fisica-enem-mecanica")
    media_id = upload(client)
    for lesson in (quantum, mechanics):
        assert client.patch(f"/api/learning/lessons/{lesson['id']}/media", json={"media_id": media_id}).status_code == 200
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-demo"]
    for lesson in (quantum, mechanics):
        assert client.patch(f"/api/learning/lessons/{lesson['id']}/progress", json={"media_id": media_id, "position_seconds": 3}).status_code == 200
    assert client.get("/api/learning/dashboard").json()["current_course"]["continue_lesson"]["id"] == mechanics["id"]

    class WithoutMechanics(DemoIntegrations):
        def has_access(self, student_id, course_id):
            return course_id != "fisica-enem-mecanica" and super().has_access(student_id, course_id)

    app.dependency_overrides[get_integrations] = WithoutMechanics
    assert client.get("/api/learning/dashboard").json()["current_course"]["continue_lesson"]["id"] == quantum["id"]


def test_dashboard_reports_when_student_owns_all_published_courses(upload_context):
    client, _, _ = upload_context
    app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users["aluno-demo"]
    partial = client.get("/api/learning/dashboard").json()
    assert partial["all_courses_owned"] is False

    class AllOwned(DemoIntegrations):
        def has_access(self, student_id, course_id):
            return True

        def recommendations(self, student_id):
            return [self.catalog["biologia-celular"]]

    app.dependency_overrides[get_integrations] = AllOwned
    complete = client.get("/api/learning/dashboard").json()
    assert complete["recommendations"] == []
    assert complete["all_courses_owned"] is True
