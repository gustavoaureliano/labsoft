"""Access check: may this user open this content?"""
from enum import Enum

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .db import get_session
from .subscription import COMPLETE_PLAN_ITEM, active_items

router = APIRouter()


class ContentType(str, Enum):
    VIDEO = "video"
    RESUMO = "resumo"


@router.get("/api/access")
def check_access(user_id: int, item_id: int, content_type: ContentType, db: Session = Depends(get_session)) -> dict:
    """Prototype rule: allowed iff the user subscribes to the item or to the complete plan."""
    owned = active_items(db, user_id)
    allowed = item_id in owned or COMPLETE_PLAN_ITEM in owned
    return {
        "user_id": user_id,
        "item_id": item_id,
        "content_type": content_type,
        "access": "allowed" if allowed else "denied",
    }
