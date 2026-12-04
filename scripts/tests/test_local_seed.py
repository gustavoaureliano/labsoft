import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local import ROOT, local_url, seed_certificate, seed_course_purchase, seed_learning_activity, seed_question, seed_teacher_profiles
from showcase import COURSES, TEACHERS, TEACHER_PROFILES, lessons_for
from showcase_materials import materials_for
from showcase_videos import ANIMATED_FILES, seed_lesson_video


class SeedTests(unittest.TestCase):
    def test_catalog_matches_the_delivery_scenario(self):
        self.assertEqual(len(COURSES), 8)
        self.assertEqual(len({course[0] for course in COURSES}), len(COURSES))
        self.assertEqual(len({course[1] for course in COURSES}), len(COURSES))
        self.assertEqual(len(TEACHERS), 6)
        self.assertEqual(set(TEACHER_PROFILES), set(TEACHERS))
        self.assertEqual({course[2] for course in COURSES}, set(TEACHERS))
        self.assertEqual(sum(course[9] for course in COURSES), 7)
        self.assertEqual(sum(len(lessons_for(course[0])) for course in COURSES), 157)
        for key, _, _, cover, *_, published, _ in COURSES:
            asset = f"images/courses/{cover}" if cover.endswith(".webp") else cover
            self.assertTrue((ROOT / "frontend/public" / asset).is_file(), asset)
            if published:
                self.assertTrue(lessons_for(key))
        offerings = {key: (price, published) for key, _, _, _, _, _, _, _, price, published, _ in COURSES}
        self.assertEqual(offerings["fisica-enem-mecanica"], ("29.90", True))
        self.assertEqual(offerings["fisica-quantica"], ("29.90", True))
        self.assertGreaterEqual(len(lessons_for("fisica-enem-mecanica")), 2)
        self.assertEqual(len(lessons_for("fisica-quantica")), 5)

    def test_teacher_profiles_fill_only_empty_fields(self):
        tokens = {name: name for name in TEACHERS}
        profiles = {name: dict(fields) for name, fields in TEACHER_PROFILES.items()}
        profiles["professor"].update(bio="Biografia editada pelo professor", education="")

        def handle(service, method, path, headers, *, data=None):
            profile = profiles[headers["Authorization"].removeprefix("Bearer ")]
            if method == "PATCH":
                profile.update(json.loads(data["details"]))
            return profile.copy()

        request = Mock(side_effect=handle)
        self.assertEqual(seed_teacher_profiles(request, tokens, "http://localhost:3000"), 1)
        writes = [call for call in request.call_args_list if call.args[1] == "PATCH"]
        self.assertEqual(len(writes), 1)
        self.assertEqual(json.loads(writes[0].kwargs["data"]["details"]), {
            "education": TEACHER_PROFILES["professor"]["education"],
        })
        self.assertEqual(seed_teacher_profiles(request, tokens, "http://localhost:3000"), 0)
        self.assertEqual(profiles["professor"]["bio"], "Biografia editada pelo professor")

    def test_animated_media_replaces_the_placeholder_only_when_requested(self):
        lesson = {"id": "lesson", "media_id": "current"}
        teacher = {"Authorization": "Bearer teacher"}
        path = Path(__file__)
        request = Mock()
        seed_lesson_video(request, teacher, lesson, path)
        request.assert_not_called()

        filename = ANIMATED_FILES["fisica-quantica"][0]
        request = Mock(side_effect=[
            {"status": "available", "original_filename": "aula-local.mp4"}, {"id": "animated"}, {},
        ])
        seed_lesson_video(request, teacher, lesson, path, filename)
        self.assertEqual([call.args[1] for call in request.call_args_list], ["GET", "POST", "PATCH"])
        self.assertEqual(request.call_args.kwargs["json"], {"media_id": "animated"})

        request = Mock(return_value={"status": "available", "original_filename": filename})
        seed_lesson_video(request, teacher, lesson, path, filename)
        request.assert_called_once_with("learning", "GET", "/api/media/current", teacher)

    def test_materials_cover_the_published_courses(self):
        for key, *_, published, _ in COURSES:
            materials = list(materials_for(key))
            self.assertEqual(sum(access == "public" for _, access, _ in materials), int(published), key)
            self.assertEqual(sum(access == "enrolled" for _, access, _ in materials),
                             int(key in {"fisica-enem-mecanica", "fisica-quantica"}), key)

    def test_database_guard(self):
        with patch.dict(os.environ, {"DATABASE_URL": "postgresql://demo:demo@localhost:5432/aprovaai"}):
            self.assertEqual(local_url().database, "aprovaai")
        with patch.dict(os.environ, {"DATABASE_URL": "postgresql://demo:demo@remote:5432/aprovaai"}):
            with self.assertRaises(RuntimeError):
                local_url()

    def test_learning_activity_adds_missing_activity_and_resends_course_rating(self):
        headers = {"Authorization": "Bearer student"}
        request = Mock(side_effect=[
            [], {"duration_seconds": 8, "position_seconds": 0, "completed": False, "media_id": "video"},
            {}, {}, [{"target_type": "course", "target_id": "course", "stars": 2}], {}, {},
        ])
        seed_learning_activity(request, headers, "course", "lesson", fraction=0.5)
        writes = [call for call in request.call_args_list if call.args[1] != "GET"]
        self.assertEqual([call.args[2] for call in writes], [
            "/api/learning/lessons/lesson/progress",
            "/api/library/history/lesson",
            "/api/interactions/ratings/course",
            "/api/interactions/ratings/lesson",
        ])
        self.assertEqual(writes[0].kwargs["json"], {"media_id": "video", "position_seconds": 4})
        self.assertEqual(writes[2].kwargs["json"], {"target_type": "course", "stars": 2})

        request = Mock(side_effect=[
            [{"lesson_id": "lesson"}], [{"target_type": "course", "target_id": "course", "stars": 2},
                                      {"target_type": "lesson", "target_id": "lesson", "stars": 3}], {},
        ])
        seed_learning_activity(request, headers, "course", "lesson", fraction=0.5)
        writes = [call for call in request.call_args_list if call.args[1] != "GET"]
        self.assertEqual([(call.args[2], call.kwargs["json"]["stars"]) for call in writes],
                         [("/api/interactions/ratings/course", 2)])

    def test_question_reuses_existing_answer(self):
        headers = {"Authorization": "Bearer student"}
        existing = {"course_id": "course", "prompt": "Como praticar?", "status": "answered"}
        request = Mock(return_value=[existing])
        self.assertEqual(seed_question(request, headers, "course", "lesson", "Como praticar?"), existing)
        request.assert_called_once_with("engagement", "GET", "/api/questions/me", headers)

    def test_certificate_completes_only_missing_progress_and_keeps_existing_certificate(self):
        student = {"Authorization": "Bearer student"}
        lessons = [
            {"id": "finished", "completed": True},
            {"id": "unfinished", "completed": False, "playable": True, "duration_seconds": 8, "media_id": "video"},
        ]
        request = Mock(side_effect=[[], {"lessons": lessons}, [{"lesson_id": "finished"}], {}, {}, {}])
        seed_certificate(request, student, "course")
        writes = [call for call in request.call_args_list if call.args[1] != "GET"]
        self.assertEqual([call.args[2] for call in writes], [
            "/api/learning/lessons/unfinished/progress",
            "/api/library/history/unfinished",
            "/api/learning/courses/course/certificate",
        ])
        self.assertEqual(writes[0].kwargs["json"], {"media_id": "video", "position_seconds": 8})

        request = Mock(return_value=[{"course_id": "course"}])
        seed_certificate(request, student, "course")
        request.assert_called_once_with("learning", "GET", "/api/learning/certificates", student)

    def test_course_purchase_replaces_free_enrollment_and_keeps_paid_access(self):
        headers = {"Authorization": "Bearer student"}
        enrollment = {"course_id": "mechanics", "status": "active", "price": 0}
        request = Mock(side_effect=[
            {"user_id": "student", "items": [enrollment]}, None, {"status": "ok"},
        ])
        seed_course_purchase(request, headers, "mechanics")
        self.assertEqual(request.call_args_list[1].args, (
            "subscription", "DELETE", "/api/subscriptions/me/mechanics", headers,
        ))
        self.assertEqual(request.call_args_list[2].args, (
            "checkout", "POST", "/api/checkout",
            {**headers, "Idempotency-Key": "seed-course-student-mechanics"},
        ))
        self.assertEqual(request.call_args_list[2].kwargs["json"], {
            "plan": "one_time", "course_id": "mechanics", "method": "pix",
        })

        request = Mock(return_value={"user_id": "student", "items": [{**enrollment, "price": 2990}]})
        seed_course_purchase(request, headers, "mechanics")
        request.assert_called_once_with("subscription", "GET", "/api/subscriptions/me", headers)


if __name__ == "__main__":
    unittest.main()
