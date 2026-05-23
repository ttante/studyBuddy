import time
import uuid
from contextlib import asynccontextmanager
from typing import Any

import nltk
import numpy as np
import structlog
from fastapi import FastAPI, Request, Response
from pydantic import BaseModel
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST
from sentence_transformers import SentenceTransformer

from logging_config import configure_logging
from metrics import http_requests_total, http_request_duration_seconds
from chunker import chunk_text

configure_logging()
log = structlog.get_logger()

nltk.download("punkt_tab", quiet=True)

_model: SentenceTransformer | None = None


def _detect_device() -> str:
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except ImportError:
        return "cpu"


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        raise RuntimeError("Embedding model not loaded")
    return _model


def _embed(texts: list[str]) -> np.ndarray:
    return _get_model().encode(texts, convert_to_numpy=True, show_progress_bar=False)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _model
    device = _detect_device()
    log.info("ai-service starting", device=device)
    _model = SentenceTransformer("all-mpnet-base-v2", device=device)
    log.info("embedding model loaded", model="all-mpnet-base-v2")
    yield
    log.info("ai-service stopping")


app = FastAPI(title="studyBuddy AI Service", lifespan=lifespan)


@app.middleware("http")
async def request_middleware(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    start = time.perf_counter()

    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(request_id=request_id)

    response = await call_next(request)

    duration = time.perf_counter() - start
    status = str(response.status_code)
    method = request.method
    path = request.url.path

    http_requests_total.labels(method=method, path=path, status=status).inc()
    http_request_duration_seconds.labels(method=method, path=path).observe(duration)

    response.headers["X-Request-ID"] = request_id
    log.info("request", method=method, path=path, status=status, duration_ms=round(duration * 1000, 2))
    return response


# ─── /health ─────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "device": _detect_device()}


# ─── /metrics ────────────────────────────────────────────────────────────────

@app.get("/metrics")
async def metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ─── /embed ──────────────────────────────────────────────────────────────────

class EmbedRequest(BaseModel):
    texts: list[str]


class EmbedResponse(BaseModel):
    embeddings: list[list[float]]


@app.post("/embed", response_model=EmbedResponse)
async def embed(body: EmbedRequest):
    vecs = _embed(body.texts)
    log.info("embedded", count=len(body.texts))
    return {"embeddings": vecs.tolist()}


# ─── /chunk ──────────────────────────────────────────────────────────────────

class ChunkRequest(BaseModel):
    text: str


class ChunkResponse(BaseModel):
    chunks: list[dict[str, Any]]


@app.post("/chunk", response_model=ChunkResponse)
async def chunk(body: ChunkRequest):
    chunks = chunk_text(body.text, _embed)
    log.info("chunked", chunk_count=len(chunks))
    return {"chunks": chunks}
