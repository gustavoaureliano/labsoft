import hashlib
import json
import os
import uuid
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base, get_session, init_db, utcnow
from .auth import Course, CourseLessons, read, student

PAYMENT_URL = os.getenv("PAYMENT_URL", "http://localhost:8004")
SUBSCRIPTION_URL = os.getenv("SUBSCRIPTION_URL", "http://localhost:8003")


class Checkout(Base):
    """One row per purchase attempt, keyed by the client's Idempotency-Key. Persisting it first means a
    crash/retry resumes the same purchase instead of charging twice."""
    __tablename__ = "checkout"
    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: uuid.uuid4().hex)
    idempotency_key: Mapped[str] = mapped_column(unique=True)
    request_hash: Mapped[str]
    user_id: Mapped[uuid.UUID]
    item_id: Mapped[uuid.UUID | None]
    amount: Mapped[int]
    method: Mapped[str]
    plan: Mapped[str]
    payment_id: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    pricing: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    payment_status: Mapped[str | None]


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Servico de Compras", lifespan=lifespan)


@app.middleware("http")
async def private_responses(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers.setdefault("Vary", "Cookie, Authorization")
    return response


class CheckoutIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    course_id: uuid.UUID | None = None
    method: Literal["pix", "credito", "boleto"] = "pix"
    plan: Literal["one_time", "monthly"] = "one_time"
    quote_version: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")


PLAN_MONTHLY_CENTS = 4990
DEFAULT_HOURLY_RATE = Decimal("864.71") / 750


def quote(body: CheckoutIn, access: str | None) -> tuple[int, dict | None]:
    if body.plan == "monthly":
        if body.course_id is not None:
            raise HTTPException(422, "Assinatura completa não aceita course_id")
        return PLAN_MONTHLY_CENTS, None
    if body.course_id is None:
        raise HTTPException(422, "Compra individual exige course_id")
    course = read("CATALOG_URL", f"/api/courses/{body.course_id}/summary", access, Course)
    if course.id != body.course_id:
        raise HTTPException(503, "Curso divergente")
    if course.status != "published" or course.access_type != "paid" or course.price is None:
        raise HTTPException(409, "Compra exige curso pago e publicado")
    try:
        price = Decimal(course.price)
        cents = price * 100
        if not cents.is_finite() or cents != cents.to_integral_value() or cents <= 0:
            raise ValueError("Preço inválido")
    except (InvalidOperation, ValueError) as exc:
        raise HTTPException(503, "Preço do catálogo inválido") from exc

    lessons = read("LEARNING_URL", f"/api/learning/courses/{course.id}/lesson-summaries", access, CourseLessons)
    if lessons.course_id != course.id:
        raise HTTPException(503, "Duração de outro curso")
    seconds = sum((lesson.duration_seconds or Decimal(0) for lesson in lessons.items), Decimal(0))
    try:
        hourly_rate = Decimal(os.getenv("CHECKOUT_INFRASTRUCTURE_BRL_PER_HOUR", str(DEFAULT_HOURLY_RATE)))
        if not hourly_rate.is_finite() or hourly_rate < 0:
            raise ValueError("Taxa inválida")
        infrastructure = int((seconds * hourly_rate * 100 / 3600).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError) as exc:
        raise HTTPException(503, "Taxa de infraestrutura inválida") from exc
    if infrastructure > cents:
        raise HTTPException(409, "A parcela de infraestrutura excede o preço do curso.")
    return int(cents), {
        "course_title": course.title,
        "duration_seconds": format(seconds.normalize(), "f"),
        "hourly_rate_brl": format(hourly_rate.normalize(), "f"),
        "infrastructure_cents": infrastructure,
    }


def _digest(data: dict) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def pricing_details(amount: int, pricing: dict | None) -> dict:
    if pricing is None:
        return {}
    return {**pricing, "content_cents": amount - pricing["infrastructure_cents"]}


def request_hash(user_id: uuid.UUID, amount: int, body: CheckoutIn) -> str:
    digest = _digest(body.model_dump(mode="json", exclude={"quote_version"}))
    return hashlib.sha256(f"{user_id}:{amount}:{digest}".encode()).hexdigest()


def check_quote(body: CheckoutIn, amount: int, pricing: dict | None) -> None:
    if body.quote_version and body.quote_version != _digest({"amount_cents": amount, "pricing": pricing}):
        raise HTTPException(409, {
            "code": "quote_changed",
            "message": "A cotação mudou. Confira os valores antes de confirmar novamente.",
        })


def payment_status(c: Checkout, db: Session) -> str:
    if c.payment_status in ("paid", "failed"):
        return c.payment_status
    if c.payment_id is None:
        return "pending"
    key = os.getenv("INTERNAL_SERVICE_TOKEN", "")
    if not key:
        raise HTTPException(503, "Pagamento interno não configurado")
    try:
        response = httpx.get(f"{PAYMENT_URL}/api/payments/{c.payment_id}", timeout=5, headers={"X-Service-Token": key})
        response.raise_for_status()
        payment = response.json()
        if (
            payment["id"] != c.payment_id or payment["user_id"] != str(c.user_id)
            or payment["amount"] != c.amount or payment["status"] not in ("pending", "paid", "failed")
        ):
            raise ValueError("Pagamento divergente")
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(503, "Não foi possível confirmar o pagamento") from exc
    status = payment["status"]
    if status in ("paid", "failed"):
        c.payment_status = status
        db.commit()
    return status


def view(c: Checkout, access_token: str, db: Session) -> dict:
    """processing -> ok | payment_failed. Eventually consistent: 'ok' only once the subscription is
    actually active, since payment -> subscription happens asynchronously."""
    base = {"checkout_id": c.id, "payment_id": c.payment_id}
    try:
        status = payment_status(c, db)
        if status == "failed":
            return {**base, "status": "payment_failed"}
        if status == "paid":
            sub = httpx.get(f"{SUBSCRIPTION_URL}/api/subscriptions/me", timeout=5,
                            headers={"Authorization": f"Bearer {access_token}"}).json()
            if sub["user_id"] != str(c.user_id):
                return {**base, "status": "processing"}
            if c.plan == "monthly":
                active = (sub.get("complete_plan") or {}).get("status") == "active"
            else:
                active = any(item["course_id"] == str(c.item_id) and item["status"] == "active"
                             for item in sub["items"])
            if active:
                return {**base, "status": "ok"}
    except (HTTPException, httpx.HTTPError, ValueError, KeyError, TypeError):
        pass
    return {**base, "status": "processing"}


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/checkout/quote")
def price_quote(plan: Literal["one_time", "monthly"] = "one_time",
                course_id: uuid.UUID | None = None) -> dict:
    amount, pricing = quote(CheckoutIn(plan=plan, course_id=course_id), None)
    result = {"plan": plan, "course_id": str(course_id) if course_id else None, "amount_cents": amount}
    if pricing is not None:
        result.update(pricing_details(amount, pricing))
        result["quote_version"] = _digest({"amount_cents": amount, "pricing": pricing})
    return result


@app.post("/api/checkout")
def start_checkout(
    body: CheckoutIn, request: Request,
    idempotency_key: str = Header(alias="Idempotency-Key", min_length=8, max_length=128), db: Session = Depends(get_session),
) -> dict:
    """Start (or resume) a purchase. Same Idempotency-Key + same body returns the same checkout;
    different body -> 409. Poll GET /api/checkout/{id} for the outcome."""
    user_id, access = student(request)
    key = os.getenv("INTERNAL_SERVICE_TOKEN", "")
    if not key:
        raise HTTPException(503, "Pagamento interno não configurado")
    c = db.scalar(select(Checkout).where(Checkout.idempotency_key == idempotency_key))
    if c is None:
        amount, pricing = quote(body, access)
        check_quote(body, amount, pricing)
        try:
            subscriptions = httpx.get(f"{SUBSCRIPTION_URL}/api/subscriptions/me", timeout=5,
                                      headers={"Authorization": f"Bearer {access}"})
            subscriptions.raise_for_status()
            grants = subscriptions.json()
            if grants["user_id"] != str(user_id):
                raise HTTPException(503, "Matrículas de outro usuário")
            if body.plan == "monthly":
                plan_status = (grants.get("complete_plan") or {}).get("status")
                if plan_status == "expired":
                    raise HTTPException(409, "Sua assinatura venceu. Aguarde a renovação ou cancele o plano antes de assinar novamente.")
                acquired = plan_status == "active"
            else:
                acquired = any(item["course_id"] == str(body.course_id) and item["status"] == "active"
                               for item in grants["items"])
            if acquired:
                raise HTTPException(409, "Você já possui acesso por esta compra ou matrícula")
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise HTTPException(503, "Não foi possível consultar aquisições existentes") from exc
        c = Checkout(idempotency_key=idempotency_key, request_hash=request_hash(user_id, amount, body), user_id=user_id,
                     item_id=body.course_id, amount=amount, method=body.method, plan=body.plan, pricing=pricing)
        db.add(c)
        try:
            db.commit()
        except IntegrityError:  # concurrent request with the same key won the race
            db.rollback()
            c = db.scalar(select(Checkout).where(Checkout.idempotency_key == idempotency_key))
    if c.user_id != user_id or c.request_hash != request_hash(user_id, c.amount, body):
        raise HTTPException(409, "Idempotency-Key was already used with a different request")
    if c.payment_id is None:  # first attempt, or a previous attempt died before saving the payment id
        try:
            r = httpx.post(f"{PAYMENT_URL}/api/payments", headers={"Idempotency-Key": f"checkout-{c.id}", "X-Service-Token": key}, timeout=5, json={
                "user_id": str(c.user_id), "course_id": str(c.item_id) if c.item_id else None,
                "amount": c.amount, "method": c.method,
                "kind": "initial", "plan": c.plan})
            if r.status_code == 400:
                raise HTTPException(400, r.json()["detail"])
            r.raise_for_status()
        except httpx.HTTPError:
            raise HTTPException(502, "payment service unavailable; retry with the same Idempotency-Key")
        c.payment_id = r.json()["id"]
        db.commit()
    return view(c, access, db)


def receipt_details(purchase: Checkout) -> dict:
    return {
        "checkout_id": purchase.id,
        "amount_cents": purchase.amount,
        "method": purchase.method,
        "created_at": purchase.created_at.replace(tzinfo=timezone.utc).isoformat(),
        **pricing_details(purchase.amount, purchase.pricing),
    }


@app.get("/api/checkout/receipts")
def receipts(request: Request, db: Session = Depends(get_session)) -> list[dict]:
    user_id, _ = student(request)
    purchases = list(db.scalars(
        select(Checkout)
        .where(Checkout.user_id == user_id, Checkout.plan == "one_time", Checkout.payment_id.is_not(None))
        .order_by(Checkout.created_at.desc(), Checkout.id)
    ))
    return [receipt_details(purchase) for purchase in purchases if payment_status(purchase, db) == "paid"]


@app.get("/api/checkout/receipts/{checkout_id}")
def get_receipt(checkout_id: str, request: Request, db: Session = Depends(get_session)) -> dict:
    user_id, _ = student(request)
    purchase = db.get(Checkout, checkout_id)
    if purchase is None or purchase.user_id != user_id or purchase.plan != "one_time":
        raise HTTPException(404, "Comprovante não encontrado.")
    if payment_status(purchase, db) != "paid":
        raise HTTPException(404, "Comprovante não encontrado.")
    return receipt_details(purchase)


@app.get("/api/checkout/{checkout_id}")
def get_checkout(checkout_id: str, request: Request, db: Session = Depends(get_session)) -> dict:
    user_id, access = student(request)
    c = db.get(Checkout, checkout_id)
    if c is None or c.user_id != user_id:
        raise HTTPException(404, "checkout not found")
    return view(c, access, db)
