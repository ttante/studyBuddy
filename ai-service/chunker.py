"""
Semantic chunking: split text at topic-boundary sentences, merge small chunks.

Algorithm:
  1. Split text into sentences (NLTK punkt).
  2. Embed every sentence with the shared embedding model.
  3. Compute cosine similarity between each adjacent sentence pair.
  4. A similarity drop below CHUNK_SIMILARITY_THRESHOLD triggers a boundary.
  5. Merge consecutive chunks until each is within [MIN_TOKENS, MAX_TOKENS].
"""

from __future__ import annotations

import os
import numpy as np
import tiktoken
from nltk.tokenize import sent_tokenize

CHUNK_SIMILARITY_THRESHOLD = float(os.getenv("CHUNK_SIMILARITY_THRESHOLD", "0.75"))
MIN_TOKENS = 200
MAX_TOKENS = 400

_tokenizer = tiktoken.get_encoding("cl100k_base")


def _token_count(text: str) -> int:
    return len(_tokenizer.encode(text))


def _cosine(a: np.ndarray, b: np.ndarray) -> float:
    denom = np.linalg.norm(a) * np.linalg.norm(b)
    return float(np.dot(a, b) / denom) if denom else 1.0


def _split_oversized(text: str) -> list[str]:
    """Split a single chunk that exceeds MAX_TOKENS at sentence boundaries."""
    parts: list[str] = []
    buf = ""
    for s in sent_tokenize(text):
        trial = (buf + " " + s).strip() if buf else s
        if buf and _token_count(trial) > MAX_TOKENS:
            parts.append(buf)
            buf = s
        else:
            buf = trial
    if buf:
        parts.append(buf)
    return parts or [text]


def _merge(raw_chunks: list[str]) -> list[str]:
    """
    Merge raw semantic chunks into chunks of [MIN_TOKENS, MAX_TOKENS].
    Never combines chunks that would exceed MAX_TOKENS.
    Absorbs tiny trailing chunks into the previous one when it fits.
    """
    merged: list[str] = []
    buf = ""
    buf_tokens = 0

    for chunk in raw_chunks:
        ct = _token_count(chunk)

        if ct > MAX_TOKENS:
            # Flush buffer, then split the oversized chunk at sentence level
            if buf:
                merged.append(buf)
                buf = ""
                buf_tokens = 0
            merged.extend(_split_oversized(chunk))

        elif buf and buf_tokens + ct > MAX_TOKENS:
            # Adding this chunk would overflow — flush and start fresh
            merged.append(buf)
            buf = chunk
            buf_tokens = ct

        else:
            buf = (buf + " " + chunk).strip() if buf else chunk
            buf_tokens += ct

    if buf:
        merged.append(buf)

    # Post-pass: absorb small chunks (< MIN_TOKENS) into their neighbour
    result: list[str] = []
    for chunk in merged:
        ct = _token_count(chunk)
        if result and ct < MIN_TOKENS:
            candidate = result[-1] + " " + chunk
            if _token_count(candidate) <= MAX_TOKENS:
                result[-1] = candidate.strip()
                continue
        result.append(chunk)

    return result


def chunk_text(text: str, embed_fn) -> list[dict]:
    """
    Returns [{"content": str, "token_count": int}, ...] in order.
    embed_fn: callable(list[str]) -> np.ndarray  (shape [n, dim])
    """
    sentences = sent_tokenize(text)
    if not sentences:
        return []

    if len(sentences) == 1:
        return [{"content": sentences[0], "token_count": _token_count(sentences[0])}]

    embeddings = embed_fn(sentences)  # shape [n, dim]

    # Identify split boundaries where similarity drops below threshold
    boundaries: list[int] = [0]
    for i in range(len(sentences) - 1):
        if _cosine(embeddings[i], embeddings[i + 1]) < CHUNK_SIMILARITY_THRESHOLD:
            boundaries.append(i + 1)
    boundaries.append(len(sentences))

    raw_chunks = [
        " ".join(sentences[start:end])
        for start, end in zip(boundaries, boundaries[1:])
    ]

    final = _merge(raw_chunks)
    return [{"content": c, "token_count": _token_count(c)} for c in final if c.strip()]
