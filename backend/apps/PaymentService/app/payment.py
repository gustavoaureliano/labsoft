"""Payments: PSP integration, webhook and reconciliation."""
import asyncio
import hashlib
import json
import logging
import os
from datetime import datetime, timedelta

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base, engine, get_session, utcnow

logger = logging.getLogger("payment")

PSP_URL = os.getenv("PSP_URL", "http://localhost:8007")
ACCESS_URL = os.getenv("ACCESS_URL", "http://localhost:8001")
# where the PSP sends webhooks; Render sets RENDER_EXTERNAL_URL on its own
SELF_URL = os.getenv("PAYMENT_SELF_URL") or os.getenv("RENDER_EXTERNAL_URL", "http://localhost:8004")
RECONCILE_INTERVAL_S = float(os.getenv("RECONCILE_INTERVAL_S", "2"))
RECONCILE_MIN_AGE_S = float(os.getenv("RECONCILE_MIN_AGE_S", "5"))  # give the webhook a chance first

METHODS = {"pix", "credito", "boleto"}

router = APIRouter()


class Payment(Base):
    __tablename__ = "payment"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    idempotency_key: Mapped[str] = mapped_column(unique=True)
    request_hash: Mapped[str]
    user_id: Mapped[int]
    item_id: Mapped[int]
    amount: Mapped[int]  # cents
    method: Mapped[str]
    kind: Mapped[str]  # initial | renewal
    plan: Mapped[str]  # one_time | monthly
    status: Mapped[str]  # pending | paid | failed
    psp_charge_id: Mapped[str | None]
    notified: Mapped[bool] = mapped_column(default=False)  # subscription service told about the outcome
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    settled_at: Mapped[datetime | None]

    def view(self) -> dict:
        return {c: getattr(self, c) for c in (
            "id", "user_id", "item_id", "amount", "method", "kind", "plan", "status", "psp_charge_id")}


# ---- PSP + notification plumbing ------------------------------------------------

def submit_to_psp(db: Session, p: Payment) -> None:
    """Idempotent on the PSP side (key = payment id), so safe to retry after any failure."""
    try:
        r = httpx.post(
            f"{PSP_URL}/v1/charges",
            headers={"Idempotency-Key": f"payment-{p.id}"},
            json={"amount": p.amount, "method": p.method, "reference": str(p.id),
                  "webhook_url": f"{SELF_URL}/api/payments/webhooks/psp"},
            timeout=5,
        )
        r.raise_for_status()
        p.psp_charge_id = r.json()["id"]
        db.commit()
    except httpx.HTTPError as e:
        logger.warning("PSP submit failed for payment %s, reconcile will retry: %s", p.id, e)


def notify_subscription(db: Session, p: Payment) -> None:
    """Tell the access service the outcome. Receiver is idempotent by payment_id; retried by reconcile."""
    try:
        r = httpx.post(f"{ACCESS_URL}/api/subscriptions/events/payment", timeout=5, json={
            "payment_id": p.id, "user_id": p.user_id, "item_id": p.item_id, "amount": p.amount,
            "method": p.method, "kind": p.kind, "plan": p.plan, "status": p.status})
        r.raise_for_status()
        p.notified = True
        db.commit()
    except httpx.HTTPError as e:
        logger.warning("notify failed for payment %s, reconcile will retry: %s", p.id, e)


def settle(db: Session, p: Payment, status: str, source: str) -> None:
    """Apply a final outcome. Duplicates / out-of-order events are no-ops once terminal.
    The conditional UPDATE lets only one of webhook / reconcile make the transition."""
    changed = db.execute(update(Payment).where(Payment.id == p.id, Payment.status == "pending")
                         .values(status=status, settled_at=utcnow())).rowcount
    db.commit()
    db.refresh(p)
    if changed:
        logger.info("payment %s: pending -> %s (via %s)", p.id, status, source)
    else:
        logger.info("payment %s already %s, %s ignored", p.id, p.status, source)
    if not p.notified:  # may repeat a notification in flight: Subscription deduplicates
        notify_subscription(db, p)


def reconcile(db: Session, min_age_s: float = RECONCILE_MIN_AGE_S) -> dict:
    """Heal anything the happy path (webhook) missed: unsent charges, lost webhooks, lost notifications."""
    cutoff = utcnow() - timedelta(seconds=min_age_s)
    stats = {"resubmitted": 0, "settled": 0, "renotified": 0}
    pending = select(Payment).where(Payment.status == "pending", Payment.created_at <= cutoff)
    for p in db.scalars(pending).all():
        if p.psp_charge_id is None:
            submit_to_psp(db, p)
            stats["resubmitted"] += 1
        if p.psp_charge_id is None:
            continue
        try:
            r = httpx.get(f"{PSP_URL}/v1/charges/{p.psp_charge_id}", timeout=5)
            r.raise_for_status()
            status = r.json()["status"]
        except (httpx.HTTPError, ValueError, KeyError) as e:
            logger.warning("PSP query failed for payment %s, will retry: %s", p.id, e)
            continue
        if status in ("succeeded", "failed"):
            settle(db, p, "paid" if status == "succeeded" else "failed", "reconcile")
            stats["settled"] += 1
    unnotified = select(Payment).where(Payment.status != "pending", Payment.notified.is_(False))
    for p in db.scalars(unnotified).all():
        notify_subscription(db, p)
        stats["renotified"] += 1
    return stats


async def reconcile_loop() -> None:
    while True:
        await asyncio.sleep(RECONCILE_INTERVAL_S)
        try:
            with Session(engine) as db:
                await asyncio.to_thread(reconcile, db)
        except Exception:
            logger.exception("reconcile loop error")


class PaymentIn(BaseModel):
    user_id: int
    item_id: int
    amount: int  # cents
    method: str
    kind: str = "initial"  # initial | renewal
    plan: str = "one_time"  # one_time | monthly


def digest(body: BaseModel) -> str:
    return hashlib.sha256(json.dumps(body.model_dump(), sort_keys=True).encode()).hexdigest()


@router.get("/api/payments/methods")
def methods() -> list[str]:
    return sorted(METHODS)


def open_payment(db: Session, body: PaymentIn, idempotency_key: str) -> tuple[Payment, bool]:
    """Creates a `pending` payment; the outcome arrives later (webhook or reconcile).
    Same Idempotency-Key + same body returns the same payment; different body -> 409.
    Used by the checkout (in process) and by renewals (HTTP). Returns (payment, created)."""
    request_hash = digest(body)
    same_key = select(Payment).where(Payment.idempotency_key == idempotency_key)
    p, created = db.scalar(same_key), False
    if p is None:
        if body.method not in METHODS:
            raise HTTPException(400, f"unknown method, use one of {sorted(METHODS)}")
        if body.amount <= 0:
            raise HTTPException(400, "amount must be positive")
        p = Payment(idempotency_key=idempotency_key, request_hash=request_hash, status="pending",
                    **body.model_dump())
        db.add(p)
        try:
            db.commit()
            created = True
        except IntegrityError:  # concurrent request with the same key won the race
            db.rollback()
            p = db.scalar(same_key)
    if p.request_hash != request_hash:
        raise HTTPException(409, "Idempotency-Key was already used with a different request")
    if p.psp_charge_id is None:
        submit_to_psp(db, p)
    return p, created


@router.post("/api/payments", status_code=201)
def create_payment(
    body: PaymentIn, response: Response,
    idempotency_key: str = Header(alias="Idempotency-Key"), db: Session = Depends(get_session),
) -> dict:
    p, created = open_payment(db, body, idempotency_key)
    if not created:
        response.status_code = 200
    return p.view()


@router.get("/api/payments/{payment_id}")
def get_payment(payment_id: int, db: Session = Depends(get_session)) -> dict:
    p = db.get(Payment, payment_id)
    if p is None:
        raise HTTPException(404, "payment not found")
    return p.view()


class PspEvent(BaseModel):
    event_id: str
    type: str
    charge_id: str


@router.post("/api/payments/webhooks/psp")
def psp_webhook(event: PspEvent, db: Session = Depends(get_session)) -> dict:
    status = {"charge.succeeded": "paid", "charge.failed": "failed"}.get(event.type)
    if status is None:
        raise HTTPException(400, "unknown event type")
    p = db.scalar(select(Payment).where(Payment.psp_charge_id == event.charge_id))
    if p is None:  # may arrive before we stored the charge id; non-2xx makes the PSP retry
        raise HTTPException(404, "unknown charge")
    settle(db, p, status, "webhook")
    return {"received": True}


@router.post("/api/payments/reconcile")
def reconcile_now(min_age: float = 0, db: Session = Depends(get_session)) -> dict:
    return reconcile(db, min_age)
