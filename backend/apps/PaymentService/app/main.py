"""Servico de Pagamentos: checkout + pagamento + reconciliacao."""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import checkout, payment
from .db import init_db

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    task = asyncio.create_task(payment.reconcile_loop())
    yield
    task.cancel()


app = FastAPI(title="Servico de Pagamentos", lifespan=lifespan)
app.include_router(checkout.router)
app.include_router(payment.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
