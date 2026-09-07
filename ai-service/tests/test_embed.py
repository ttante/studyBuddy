import pytest


async def test_embed_returns_correct_shape(client):
    resp = await client.post("/embed", json={"texts": ["Hello world", "How are you?"]})
    assert resp.status_code == 200
    data = resp.json()
    assert "embeddings" in data
    assert len(data["embeddings"]) == 2
    assert len(data["embeddings"][0]) == 768
    assert len(data["embeddings"][1]) == 768


async def test_embed_single_text(client):
    resp = await client.post("/embed", json={"texts": ["Single sentence."]})
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["embeddings"]) == 1
    assert len(data["embeddings"][0]) == 768


async def test_embed_empty_list(client):
    resp = await client.post("/embed", json={"texts": []})
    assert resp.status_code == 200
    data = resp.json()
    assert data["embeddings"] == []


async def test_embed_missing_texts_field_returns_422(client):
    resp = await client.post("/embed", json={})
    assert resp.status_code == 422


async def test_embed_returns_floats(client):
    resp = await client.post("/embed", json={"texts": ["test"]})
    assert resp.status_code == 200
    embedding = resp.json()["embeddings"][0]
    assert all(isinstance(v, float) for v in embedding)


async def test_embed_response_has_x_request_id_header(client):
    resp = await client.post("/embed", json={"texts": ["hi"]})
    assert "x-request-id" in resp.headers


async def test_embed_uses_provided_request_id(client):
    resp = await client.post(
        "/embed",
        json={"texts": ["hi"]},
        headers={"X-Request-ID": "test-req-123"},
    )
    assert resp.headers["x-request-id"] == "test-req-123"
