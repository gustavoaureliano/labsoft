"""Checkout: idempotent purchase intent and its outcome."""
import os
import uuid
from datetime import datetime
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base, get_session, utcnow
from .payment import Payment, PaymentIn, digest, open_payment

ACCESS_URL = os.getenv("ACCESS_URL", "http://localhost:8001")

router = APIRouter()


class Checkout(Base):
    """One row per purchase attempt, keyed by the client's Idempotency-Key. Persisting it first means a
    crash/retry resumes the same purchase instead of charging twice."""
    __tablename__ = "checkout"
    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: uuid.uuid4().hex)
    idempotency_key: Mapped[str] = mapped_column(unique=True)
    request_hash: Mapped[str]
    user_id: Mapped[int]
    item_id: Mapped[int]
    amount: Mapped[int]
    method: Mapped[str]
    plan: Mapped[str]
    payment_id: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class CheckoutIn(BaseModel):
    user_id: int
    item_id: int
    amount: int  # cents (per cycle for monthly)
    method: str = "pix"
    plan: Literal["one_time", "monthly"] = "one_time"


def ensure_not_owned(user_id: int, item_id: int) -> None:
    """Refuse to sell what the user can already access. Fails closed if the access service is down."""
    try:
        r = httpx.get(f"{ACCESS_URL}/api/subscriptions/{user_id}/{item_id}", timeout=5)
        r.raise_for_status()
        active = r.json()["active"]
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "access service unavailable; retry with the same Idempotency-Key")
    if active:
        raise HTTPException(409, "Você já tem acesso a este item.")


def view(db: Session, c: Checkout) -> dict:
    """processing -> ok | payment_failed. Eventually consistent: 'ok' only once the subscription is
    actually active, since payment -> access service happens asynchronously."""
    base = {"checkout_id": c.id, "payment_id": c.payment_id}
    payment = db.get(Payment, c.payment_id) if c.payment_id is not None else None
    if payment is None:
        return {**base, "status": "processing"}
    if payment.status == "failed":
        return {**base, "status": "payment_failed"}
    if payment.status == "paid":
        try:
            sub = httpx.get(f"{ACCESS_URL}/api/subscriptions/{c.user_id}/{c.item_id}", timeout=5).json()
            if sub["active"]:
                return {**base, "status": "ok"}
        except (httpx.HTTPError, ValueError, KeyError):
            pass
    return {**base, "status": "processing"}


@router.post("/api/checkout")
def start_checkout(
    body: CheckoutIn, idempotency_key: str = Header(alias="Idempotency-Key"), db: Session = Depends(get_session),
) -> dict:
    """Start (or resume) a purchase. Same Idempotency-Key + same body returns the same checkout;
    different body -> 409. Poll GET /api/checkout/{id} for the outcome."""
    request_hash = digest(body)
    c = db.scalar(select(Checkout).where(Checkout.idempotency_key == idempotency_key))
    if c is None:
        ensure_not_owned(body.user_id, body.item_id)  # only for new purchases, retries just resume
        c = Checkout(idempotency_key=idempotency_key, request_hash=request_hash, **body.model_dump())
        db.add(c)
        try:
            db.commit()
        except IntegrityError:  # concurrent request with the same key won the race
            db.rollback()
            c = db.scalar(select(Checkout).where(Checkout.idempotency_key == idempotency_key))
    if c.request_hash != request_hash:
        raise HTTPException(409, "Idempotency-Key was already used with a different request")

    if c.payment_id is None:  # first attempt, or a previous attempt died before saving the payment id
        payment, _ = open_payment(db, PaymentIn(
            user_id=c.user_id, item_id=c.item_id, amount=c.amount, method=c.method,
            kind="initial", plan=c.plan), f"checkout-{c.id}")
        c.payment_id = payment.id
        db.commit()
    return view(db, c)


@router.get("/api/checkout/{checkout_id}")
def get_checkout(checkout_id: str, db: Session = Depends(get_session)) -> dict:
    c = db.get(Checkout, checkout_id)
    if c is None:
        raise HTTPException(404, "checkout not found")
    return view(db, c)
