from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_session
from app.integrations import Integrations, User, get_current_user, get_integrations
from app.permissions import require_media, require_teacher
from app.media import service
from app.media.schemas import MediaResponse
from app.media.storage import UploadTooLarge
from app.media.inspection import InspectionUnavailable

router = APIRouter(prefix="/api/media", tags=["Mídia"])


@router.post("/thumbnails", response_model=MediaResponse, status_code=201)
def upload_thumbnail(
    file: UploadFile, session: Annotated[Session, Depends(get_session)],
    user: Annotated[User, Depends(get_current_user)],
) -> MediaResponse:
    require_teacher(user)
    try:
        media = service.upload_thumbnail(session, file.file, file.filename or "", file.content_type or "", user.id)
    except UploadTooLarge as exc:
        raise HTTPException(413, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    finally:
        file.file.close()
    return MediaResponse.model_validate(media)


@router.post("", response_model=MediaResponse, status_code=status.HTTP_201_CREATED)
def upload_media(
    file: UploadFile, session: Annotated[Session, Depends(get_session)],
    user: Annotated[User, Depends(get_current_user)],
) -> MediaResponse:
    require_teacher(user)
    try:
        media = service.upload_video(
            session, file.file, file.filename or "", file.content_type or "", user.id
        )
    except UploadTooLarge as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except InspectionUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        file.file.close()

    return MediaResponse.model_validate(media)


@router.get("/{media_id}", response_model=MediaResponse)
def get_media(
    media_id: UUID, session: Annotated[Session, Depends(get_session)],
    user: Annotated[User, Depends(get_current_user)],
    integrations: Annotated[Integrations, Depends(get_integrations)],
) -> MediaResponse:
    try:
        media = service.get_media(session, media_id)
        require_media(user, integrations, session, media)
    except service.MediaNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return MediaResponse.model_validate(media)


@router.get(
    "/{media_id}/content",
    response_class=FileResponse,
    responses={
        200: {"content": {"video/mp4": {}, "video/webm": {}, "image/png": {}, "image/jpeg": {}}},
        206: {"description": "Trecho do vídeo solicitado por HTTP Range"},
        404: {"description": "Mídia indisponível ou arquivo não encontrado"},
        416: {"description": "Intervalo solicitado fora do arquivo"},
    },
)
def get_media_content(
    media_id: UUID, session: Annotated[Session, Depends(get_session)],
    user: Annotated[User, Depends(get_current_user)],
    integrations: Annotated[Integrations, Depends(get_integrations)],
    download: bool = False,
) -> FileResponse:
    try:
        require_media(user, integrations, session, service.get_media(session, media_id))
        media, path = service.get_video_content(session, media_id)
    except (service.MediaNotFound, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return FileResponse(
        path,
        media_type=media.content_type,
        filename=media.original_filename,
        content_disposition_type="attachment" if download else "inline",
        headers={"Cache-Control": "private, no-store", "Vary": "Cookie, Authorization, X-Demo-User"},
    )
