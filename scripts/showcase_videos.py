"""Optional animated videos for the lessons in the demonstration catalog."""

from hashlib import file_digest


ANIMATED_FILES = {
    "fisica-enem-mecanica": (
        "grandezas-vetores-private-v1.mp4",
        "movimento-uniforme-aula-v2-private.mp4",
        "movimento-variado-private-v2.mp4",
        "queda-livre-private-v1.mp4",
        "lancamentos-private-v1.mp4",
    ),
    "fisica-quantica": (
        "q1-private-v2.mp4",
        "q2-private-v1.mp4",
        "q3-private-v2.mp4",
        "q4-private-v1.mp4",
        "q5-private-v1.mp4",
    ),
}


def animated_video_sources(directory):
    if directory is None:
        return {}
    videos = {}
    for course, filenames in ANIMATED_FILES.items():
        for position, filename in enumerate(filenames, 1):
            path = directory / filename
            if not path.is_file() or not path.stat().st_size:
                raise RuntimeError(f"Vídeo animado ausente ou vazio: {path}")
            with path.open("rb") as video:
                digest = file_digest(video, "sha256").hexdigest()[:16]
            videos[course, position] = (path, f"{course}-{position:02d}-{digest}.mp4")
    return videos


def seed_lesson_video(request, teacher, lesson, path, animated_filename=None):
    if lesson["media_id"]:
        if animated_filename is None:
            return
        current = request("learning", "GET", f"/api/media/{lesson['media_id']}", teacher)
        if current["status"] == "available" and current["original_filename"] == animated_filename:
            return

    with path.open("rb") as stream:
        media = request("learning", "POST", "/api/media", teacher,
                        files={"file": (animated_filename or "aula-local.mp4", stream, "video/mp4")})
    request("learning", "PATCH", f"/api/learning/lessons/{lesson['id']}/media", teacher,
            json={"media_id": media["id"]})
