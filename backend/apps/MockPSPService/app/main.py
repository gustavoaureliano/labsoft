"""MOCK of an external payment provider (PSP). In memory: restarting it forgets everything.
No real money, bank or card data is involved.

Imitates what makes a payment integration hard, so our services must cope with it:
- Idempotency: POST with the same Idempotency-Key + same body returns the SAME charge
  (no second charge); same key + different body -> 409.
- Eventual consistency: a charge is created `pending` and only settles after PSP_SETTLE_DELAY_S.
- Webhooks: delivered at-least-once (retried until 2xx, then once more as a duplicate).

/admin/* are test controls that a real PSP would not offer:
- GET  /admin/charges         every charge, with its webhook delivery log
- POST /admin/fail-next       {"count": n}  the next n new charges are refused
- POST /admin/drop-webhooks   {"count": n}  the next n new charges never send a webhook
- POST /admin/outage          {"on": true}  /v1/* answers 503
- POST /admin/reset-controls  turns the three controls above off
Magic amounts in cents, handy for manual tests: 13 -> refused, 77 -> webhook lost.
"""
import asyncio
import hashlib
import json
import logging
import os
import time
import uuid

import httpx
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("psp")
SETTLE_DELAY = float(os.getenv("PSP_SETTLE_DELAY_S", "2"))
WEBHOOK_ATTEMPTS = 5

_charges: dict[str, dict] = {}
_idempotency: dict[str, tuple[str, str]] = {}  # key -> (request hash, charge id)
_tasks: set[asyncio.Task] = set()
_controls = {"fail_next": 0, "drop_webhooks": 0, "outage": False}


class ChargeIn(BaseModel):
    amount: int
    method: str
    reference: str | None = None
    webhook_url: str | None = None


def _digest(body: BaseModel) -> str:
    return hashlib.sha256(json.dumps(body.model_dump(), sort_keys=True).encode()).hexdigest()


def _charge_view(c: dict) -> dict:
    status = c["final"] if time.time() >= c["settle_at"] else "pending"
    return {"id": c["id"], "status": status, "amount": c["amount"], "method": c["method"], "reference": c["reference"]}


def _consume(control: str) -> bool:
    if _controls[control] > 0:
        _controls[control] -= 1
        return True
    return False


async def _post_webhook(client: httpx.AsyncClient, c: dict, payload: dict) -> bool:
    try:
        code = (await client.post(c["webhook_url"], json=payload)).status_code
        result, delivered = f"HTTP {code}", code < 300
    except httpx.HTTPError as e:
        result, delivered = f"erro de conexao: {type(e).__name__}", False
    c["webhooks"].append({"type": payload["type"], "result": result})
    logger.info("webhook %s for %s: %s", payload["type"], c["id"], result)
    return delivered


async def _deliver_webhook(c: dict) -> None:
    await asyncio.sleep(SETTLE_DELAY)
    if not c["webhook_url"]:
        return
    if c["drop_webhook"]:
        c["webhooks"].append({"type": "-", "result": "perdido (simulacao)"})
        logger.info("webhook for %s LOST on purpose", c["id"])
        return
    payload = {
        "event_id": f"evt_{c['id']}",
        "type": "charge.succeeded" if c["final"] == "succeeded" else "charge.failed",
        "charge_id": c["id"],
    }
    async with httpx.AsyncClient(timeout=5) as client:
        for _ in range(WEBHOOK_ATTEMPTS):  # retry until the receiver answers 2xx
            if await _post_webhook(client, c, payload):
                await _post_webhook(client, c, payload)  # at-least-once: send a duplicate
                return
            await asyncio.sleep(1)


def require_up() -> None:
    if _controls["outage"]:
        raise HTTPException(503, "PSP indisponivel (simulacao)")


app = FastAPI(title="Mock PSP")
v1 = APIRouter(prefix="/v1", dependencies=[Depends(require_up)])


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@v1.post("/charges", status_code=201)
async def create_charge(
    body: ChargeIn, response: Response, idempotency_key: str = Header(alias="Idempotency-Key")
) -> dict:
    entry = _idempotency.get(idempotency_key)
    if entry is not None:
        if entry[0] != _digest(body):
            raise HTTPException(409, "Idempotency-Key was already used with a different request")
        response.status_code = 200
        response.headers["Idempotent-Replay"] = "true"
        return _charge_view(_charges[entry[1]])

    fail = body.amount == 13 or _consume("fail_next")
    c = {
        "id": f"ch_{uuid.uuid4().hex[:12]}", "amount": body.amount, "method": body.method,
        "reference": body.reference, "webhook_url": body.webhook_url, "idempotency_key": idempotency_key,
        "final": "failed" if fail else "succeeded", "settle_at": time.time() + SETTLE_DELAY,
        "drop_webhook": body.amount == 77 or _consume("drop_webhooks"), "webhooks": [],
    }
    _charges[c["id"]] = c
    _idempotency[idempotency_key] = (_digest(body), c["id"])
    task = asyncio.create_task(_deliver_webhook(c))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
    return _charge_view(c)


@v1.get("/charges/{charge_id}")
def get_charge(charge_id: str) -> dict:
    if charge_id not in _charges:
        raise HTTPException(404, "charge not found")
    return _charge_view(_charges[charge_id])


app.include_router(v1)


class Count(BaseModel):
    count: int


class Outage(BaseModel):
    on: bool


@app.get("/admin/charges")
def list_charges() -> list[dict]:
    return [{**_charge_view(c), "idempotency_key": c["idempotency_key"], "webhooks": c["webhooks"]}
            for c in _charges.values()]


@app.post("/admin/fail-next")
def fail_next(body: Count) -> dict:
    _controls["fail_next"] = body.count
    return _controls


@app.post("/admin/drop-webhooks")
def drop_webhooks(body: Count) -> dict:
    _controls["drop_webhooks"] = body.count
    return _controls


@app.post("/admin/outage")
def outage(body: Outage) -> dict:
    _controls["outage"] = body.on
    return _controls


@app.post("/admin/reset-controls")
def reset_controls() -> dict:
    _controls.update(fail_next=0, drop_webhooks=0, outage=False)
    return _controls
