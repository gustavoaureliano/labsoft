from __future__ import annotations

from io import BytesIO
from typing import BinaryIO
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import User, Profile
from ..schemas import ProfileUpdateIn, TeacherProfileOut, TeacherProfileUpdateIn
from .errors import ServiceError


MAX_PHOTO_BYTES = 2 * 1024 * 1024
MAX_PHOTO_PIXELS = 16_000_000
PHOTO_FORMATS = ("JPEG", "PNG", "WEBP")


def _normalize_photo(source: BinaryIO) -> bytes:
    original = source.read(MAX_PHOTO_BYTES + 1)
    if len(original) > MAX_PHOTO_BYTES:
        raise ServiceError("too_large", "A foto deve ter até 2 MB.")
    try:
        with Image.open(BytesIO(original), formats=PHOTO_FORMATS) as image:
            if image.width * image.height > MAX_PHOTO_PIXELS:
                raise ServiceError("too_large", "A foto deve ter até 16 megapixels.")
            if getattr(image, "is_animated", False):
                raise ServiceError("invalid", "Escolha uma foto sem animação.")
            oriented = ImageOps.exif_transpose(image)
            oriented.thumbnail((512, 512))
            rgba = oriented.convert("RGBA")
            clean = Image.new("RGB", rgba.size, "white")
            clean.paste(rgba, mask=rgba.getchannel("A"))
            output = BytesIO()
            clean.save(output, format="JPEG", quality=88)
            return output.getvalue()
    except Image.DecompressionBombError as exc:
        raise ServiceError("too_large", "A foto deve ter até 16 megapixels.") from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ServiceError("invalid", "Envie uma foto válida em JPEG, PNG ou WebP.") from exc


class ProfileService:

    def create(
        self,
        db: Session,
        user: User,
        display_name: str,
    ) -> Profile:

        profile = Profile(
            user_id=user.id,
            display_name=display_name.strip(),
            preferences={},
        )

        db.add(profile)
        db.flush()

        return profile

    def get(
        self,
        db: Session,
        user: User,
    ) -> Profile:

        profile = db.get(
            Profile, user.id
        )

        if profile is None:
            raise ServiceError(
                "not_found",
                "Perfil não encontrado.",
            )

        return profile

    def update(
        self,
        db: Session,
        user: User,
        data: ProfileUpdateIn,
    ) -> Profile:

        profile = self.get(db, user)

        if data.display_name is not None:
            profile.display_name = (
                data.display_name.strip()
            )

        if data.preferences is not None:
            if len(data.preferences) > 30:
                raise ServiceError(
                    "invalid",
                    "Número excessivo de preferências.",
                )

            profile.preferences = data.preferences

        db.flush()

        return profile

    def update_avatar(self, profile: Profile, photo: BinaryIO | None) -> None:
        profile.avatar_photo = _normalize_photo(photo) if photo is not None else None
        profile.avatar_url = f"/api/v1/profiles/me/avatar?v={uuid4()}" if photo is not None else None

    def get_public_teacher(self, db: Session, teacher_id: str) -> Profile:
        profile = db.scalar(
            select(Profile)
            .join(User, Profile.user_id == User.id)
            .where(
                User.id == teacher_id,
                User.role == "teacher",
                User.status == "active",
                User.is_active.is_(True),
            )
        )
        if profile is None:
            raise ServiceError("not_found", "Perfil do professor não encontrado.")
        return profile

    def teacher_view(
        self,
        profile: Profile,
        *,
        photo_path: str = "/api/v1/profiles/me/teacher/photo",
    ) -> TeacherProfileOut:
        version = profile.teacher_photo_version
        return TeacherProfileOut(
            display_name=profile.display_name,
            bio=profile.teacher_bio or "",
            education=profile.teacher_education or "",
            experience=profile.teacher_experience or "",
            expertise=profile.teacher_expertise or "",
            photo_url=f"{photo_path}?v={version}" if version else None,
        )

    def update_teacher(
        self,
        profile: Profile,
        details: TeacherProfileUpdateIn,
        *,
        photo: BinaryIO | None,
        remove_photo: bool,
    ) -> None:
        if photo is not None and remove_photo:
            raise ServiceError("invalid", "Escolha entre substituir ou remover a foto.")
        if photo is not None:
            profile.teacher_photo = _normalize_photo(photo)
            profile.teacher_photo_version = str(uuid4())
        elif remove_photo:
            profile.teacher_photo = None
            profile.teacher_photo_version = None

        if details.bio is not None:
            profile.teacher_bio = details.bio or None
        if details.education is not None:
            profile.teacher_education = details.education or None
        if details.experience is not None:
            profile.teacher_experience = details.experience or None
        if details.expertise is not None:
            profile.teacher_expertise = details.expertise or None
