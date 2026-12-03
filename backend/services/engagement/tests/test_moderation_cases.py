"""Moderation cases: report category and minute, case detail, resolved queue, stats and notifications."""

from sqlalchemy import select

from app.communication.models import Notification
from tests.conftest import BackendTestCase

ADMIN = {"X-Demo-User": "admin-demo"}


def _report(client, user, **data):
    return client.post("/api/moderation/reports", json=data, headers={"X-Demo-User": user})


def _run_case_flow(test_context):
    client, sessions, _ = test_context
    first = _report(client, "aluno-demo", item_type="lesson", item_id="leis-newton",
                    reason="Sinal trocado na segunda lei", category="incorrect", timestamp_seconds=310)
    assert first.status_code == 201
    assert first.json()["category"] == "incorrect"
    assert first.json()["timestamp_seconds"] == 310
    assert _report(client, "aluno-demo-2", item_type="lesson", item_id="leis-newton",
                   reason="Áudio falha", category="media", timestamp_seconds=95).status_code == 201
    assert _report(client, "aluno-demo-2", item_type="lesson", item_id="leis-newton",
                   reason="x", category="nope").status_code == 422

    queue = client.get("/api/moderation/queue", headers=ADMIN).json()
    assert len(queue) == 1
    item = queue[0]
    assert item["reports_count"] == 2
    assert item["course_id"] == "fisica-enem-mecanica"
    assert item["course_title"] == "Física para o ENEM: Mecânica"
    assert item["main_category"] in {"incorrect", "media"}
    assert client.get("/api/moderation/queue?type=comment", headers=ADMIN).json() == []
    assert client.get("/api/moderation/queue", headers={"X-Demo-User": "aluno-demo"}).status_code == 403

    case = client.get("/api/moderation/cases/lesson/leis-newton", headers=ADMIN)
    assert case.status_code == 200
    body = case.json()
    assert body["lesson_id"] == "leis-newton"
    assert sorted(r["timestamp_seconds"] for r in body["reports"]) == [95, 310]
    assert all("reporter_id" not in r for r in body["reports"])  # reporters stay anonymous
    assert client.get("/api/moderation/cases/lesson/nao-existe", headers=ADMIN).status_code == 404

    stats = client.get("/api/moderation/stats", headers=ADMIN).json()
    assert stats["pending"] == 1
    assert stats["pending_by_type"] == {"lesson": 1}
    assert stats["resolved_last_7_days"] == 0

    decision = client.post("/api/moderation/queue/leis-newton/decision", headers=ADMIN, json={
        "item_type": "lesson", "decision": "hide", "justification": "Erro conceitual confirmado no trecho denunciado.",
    })
    assert decision.status_code == 200

    assert client.get("/api/moderation/queue", headers=ADMIN).json() == []
    resolved = client.get("/api/moderation/queue?status=resolved", headers=ADMIN).json()
    assert [(r["item_id"], r["decision"], r["status"]) for r in resolved] == [("leis-newton", "hide", "hidden")]
    assert resolved[0]["justification"].startswith("Erro conceitual")

    stats = client.get("/api/moderation/stats", headers=ADMIN).json()
    assert stats["pending"] == 0
    assert stats["resolved_last_7_days"] == 1
    assert stats["average_resolution_hours"] is not None

    with sessions() as session:
        notes = session.scalars(select(Notification)).all()
    by_user = {(n.user_id, n.kind) for n in notes}
    assert ("aluno-demo", "report_decision") in by_user
    assert ("aluno-demo-2", "report_decision") in by_user
    assert ("professor-demo", "moderation_action") in by_user


def _run_comment_timestamp_ignored(test_context):
    client, _, _ = test_context
    comment = client.post("/api/interactions/lessons/leis-newton/comments",
                          json={"content": "Ótima aula!"}, headers={"X-Demo-User": "aluno-demo"})
    assert comment.status_code == 201
    report = _report(client, "aluno-demo-2", item_type="comment", item_id=comment.json()["id"],
                     reason="Spam", category="spam", timestamp_seconds=40)
    assert report.status_code == 201
    assert report.json()["timestamp_seconds"] is None  # minutes only make sense for lessons

    client.post(f"/api/moderation/queue/{comment.json()['id']}/decision", headers=ADMIN,
                json={"item_type": "comment", "decision": "keep", "justification": "Comentário adequado."})
    case = client.get(f"/api/moderation/cases/comment/{comment.json()['id']}", headers=ADMIN).json()
    assert case["comment_text"] == "Ótima aula!"
    assert case["decision"] == "keep"
    assert [r["status"] for r in case["reports"]] == ["resolved"]


def test_case_flow(test_context):
    _run_case_flow(test_context)


def test_comment_report_ignores_timestamp(test_context):
    _run_comment_timestamp_ignored(test_context)


class TestModerationCases(BackendTestCase):
    def test_case_flow(self):
        _run_case_flow(self.test_context)

    def test_comment_report_ignores_timestamp(self):
        _run_comment_timestamp_ignored(self.test_context)
