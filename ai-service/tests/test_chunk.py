import numpy as np
import pytest
from unittest.mock import patch
from chunker import chunk_text


# ─── Unit tests for chunk_text (bypasses HTTP layer) ─────────────────────────

def _uniform_embed(texts):
    """All sentences similar — cosine similarity = 1.0, no topic boundaries."""
    n = len(texts)
    vecs = np.zeros((n, 768), dtype=np.float32)
    vecs[:, 0] = 1.0
    return vecs


def _split_embed(split_at: int):
    """Sentences before split_at are in cluster A, rest in cluster B (sim ≈ 0)."""
    def embed(texts):
        n = len(texts)
        vecs = np.zeros((n, 768), dtype=np.float32)
        for i, _ in enumerate(texts):
            if i < split_at:
                vecs[i, 0] = 1.0   # cluster A
            else:
                vecs[i, 1] = 1.0   # cluster B
        return vecs
    return embed


def _make_long_text(n_sentences: int = 50) -> str:
    """Generate text long enough that merging must respect token limits."""
    return " ".join(
        f"The mitochondria produces ATP through oxidative phosphorylation in eukaryotic cells sentence {i}."
        for i in range(n_sentences)
    )


def test_empty_text_returns_empty_list():
    assert chunk_text("", _uniform_embed) == []


def test_single_sentence_returns_one_chunk():
    result = chunk_text("This is a single sentence.", _uniform_embed)
    assert len(result) == 1
    assert result[0]["content"] == "This is a single sentence."
    assert isinstance(result[0]["token_count"], int)
    assert result[0]["token_count"] > 0


def test_each_chunk_has_content_and_token_count():
    text = "First sentence. Second sentence. Third sentence."
    result = chunk_text(text, _uniform_embed)
    for chunk in result:
        assert "content" in chunk
        assert "token_count" in chunk
        assert len(chunk["content"]) > 0
        assert chunk["token_count"] > 0


def test_similarity_drop_triggers_boundary():
    # Set MAX_TOKENS low enough that the two topic clusters cannot be merged.
    # MIN_TOKENS=0 prevents the post-pass from absorbing small chunks.
    # This isolates boundary-detection from the size-merging heuristics.
    sentences_a = [
        "Mitochondria produce ATP through oxidative phosphorylation.",
        "The electron transport chain drives proton gradients.",
        "ATP synthase converts the gradient into usable energy.",
    ]
    sentences_b = [
        "Photosynthesis converts light energy into glucose.",
        "Chloroplasts contain chlorophyll which absorbs sunlight.",
        "The Calvin cycle fixes carbon dioxide into organic molecules.",
    ]
    text = " ".join(sentences_a + sentences_b)
    with patch("chunker.MIN_TOKENS", 0), patch("chunker.MAX_TOKENS", 30):
        result = chunk_text(text, _split_embed(split_at=3))
    assert len(result) >= 2


def test_no_mid_sentence_splits():
    """Chunks must start and end at sentence boundaries."""
    import re
    sentences = [
        "The nucleus contains the cell's genetic material.",
        "DNA replication occurs during the S phase of the cell cycle.",
        "Transcription produces mRNA from a DNA template.",
        "Translation converts mRNA into protein at the ribosome.",
    ]
    text = " ".join(sentences)
    result = chunk_text(text, _uniform_embed)
    reconstructed = " ".join(c["content"] for c in result)
    # All original sentences must appear intact somewhere in the output
    for sentence in sentences:
        assert sentence in reconstructed


def test_token_count_is_accurate():
    import tiktoken
    enc = tiktoken.get_encoding("cl100k_base")
    text = "The quick brown fox jumps over the lazy dog."
    result = chunk_text(text, _uniform_embed)
    assert len(result) == 1
    expected = len(enc.encode(result[0]["content"]))
    assert result[0]["token_count"] == expected


def test_long_text_chunks_do_not_exceed_max_tokens():
    text = _make_long_text(60)
    result = chunk_text(text, _uniform_embed)
    import tiktoken
    enc = tiktoken.get_encoding("cl100k_base")
    for chunk in result:
        actual = len(enc.encode(chunk["content"]))
        assert actual <= 400, f"chunk exceeded MAX_TOKENS: {actual}"


def test_returns_list_in_order():
    """Content from earlier sentences must appear before later ones."""
    text = "First topic sentence A. First topic sentence B. Second topic sentence A."
    result = chunk_text(text, _uniform_embed)
    full = " ".join(c["content"] for c in result)
    assert full.index("First") < full.index("Second")


# ─── Integration tests via HTTP ───────────────────────────────────────────────

async def test_chunk_endpoint_returns_chunks(client):
    text = "The cell is the basic unit of life. All organisms are made of cells."
    resp = await client.post("/chunk", json={"text": text})
    assert resp.status_code == 200
    data = resp.json()
    assert "chunks" in data
    assert isinstance(data["chunks"], list)
    assert len(data["chunks"]) >= 1


async def test_chunk_endpoint_each_item_has_required_fields(client):
    text = "Enzymes catalyze chemical reactions. They lower activation energy."
    resp = await client.post("/chunk", json={"text": text})
    assert resp.status_code == 200
    for chunk in resp.json()["chunks"]:
        assert "content" in chunk
        assert "token_count" in chunk


async def test_chunk_endpoint_missing_text_returns_422(client):
    resp = await client.post("/chunk", json={})
    assert resp.status_code == 422


async def test_chunk_endpoint_preserves_all_content(client):
    """All words from the input should appear somewhere in the output chunks."""
    marker = "xyzzyunique42"
    text = f"This text contains a marker word {marker}. Another sentence follows."
    resp = await client.post("/chunk", json={"text": text})
    assert resp.status_code == 200
    combined = " ".join(c["content"] for c in resp.json()["chunks"])
    assert marker in combined
