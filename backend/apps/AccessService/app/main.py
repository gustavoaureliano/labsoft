"""Servico de Acesso: assinaturas + verificacao de acesso."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import access, subscription
from .db import init_db

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Servico de Acesso", lifespan=lifespan)
app.include_router(access.router)
app.include_router(subscription.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
