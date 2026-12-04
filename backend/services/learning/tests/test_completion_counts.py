from datetime import datetime, timedelta, timezone
from uuid import UUID

from app.integrations import DemoIntegrations, get_current_user
from app.learning.models import Lesson, LessonProgress
from app.main import app


def test_course_completion_counts_current_progress_and_visible_lessons(upload_context):
    client, sessions, _ = upload_context
    course = "fisica-quantica"
    path = f"/api/learning/courses/{course}/completion-counts"
    cutoff = datetime(2026, 1, 1, tzinfo=timezone.utc)
    params = {"since": cutoff.isoformat()}
    assert client.get(path, params=params).json() == {
        "started": 0, "completed": 0, "completed_minutes_per_student": 0,
    }

    def upload(name):
        response = client.post("/api/media", files={"file": (name, b"video", "video/mp4")})
        response.raise_for_status()
        return UUID(response.json()["id"])

    current, old = upload("atual.mp4"), upload("anterior.mp4")
    completed_at = cutoff
    with sessions() as session:
        session.add_all([
            Lesson(id="first", course_id=course, title="Primeira", position=1, media_id=current),
            Lesson(id="second", course_id=course, title="Segunda", position=2, media_id=current),
            Lesson(id="hidden", course_id=course, title="Oculta", position=3, media_id=current,
                   moderation_status="hidden"),
        ])
        session.flush()
        session.add_all([
            LessonProgress(student_id="finished", lesson_id="first", media_id=current,
                           position_seconds=0, completed_at=completed_at),
            LessonProgress(student_id="finished", lesson_id="second", media_id=current,
                           position_seconds=12, completed_at=completed_at),
            LessonProgress(student_id="started", lesson_id="first", media_id=current, position_seconds=4),
            LessonProgress(student_id="started", lesson_id="second", media_id=current,
                           position_seconds=12, completed_at=completed_at),
            LessonProgress(student_id="stale", lesson_id="first", media_id=old,
                           position_seconds=12, completed_at=completed_at),
            LessonProgress(student_id="finished", lesson_id="hidden", media_id=current,
                           position_seconds=12, completed_at=completed_at),
            LessonProgress(student_id="earlier", lesson_id="first", media_id=current,
                           position_seconds=12, completed_at=cutoff - timedelta(seconds=1)),
            LessonProgress(student_id="zero", lesson_id="first", media_id=current, position_seconds=0),
        ])
        session.commit()

    assert client.get(path, params=params).json() == {
        "started": 3, "completed": 1, "completed_minutes_per_student": 0.3,
    }
    for actor in ("professor-demo-2", "aluno-demo"):
        app.dependency_overrides[get_current_user] = lambda: DemoIntegrations.users[actor]
        assert client.get(path, params=params).status_code == 403
