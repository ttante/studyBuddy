import numpy as np
import pytest
from unittest.mock import MagicMock, patch
from httpx import AsyncClient, ASGITransport
from main import app


def _make_mock_model(dim: int = 768):
    """Mock SentenceTransformer that returns deterministic unit vectors."""
    mock = MagicMock()

    def encode(texts, **kwargs):
        n = len(texts)
        vecs = np.zeros((n, dim), dtype=np.float32)
        vecs[:, 0] = 1.0  # all vectors identical → cosine similarity = 1.0
        return vecs

    mock.encode.side_effect = encode
    return mock


@pytest.fixture
async def client():
    """Async httpx client wired directly to the FastAPI app — no real HTTP server needed."""
    with patch("main._model", _make_mock_model()):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac


@pytest.fixture
def mock_model():
    """Expose the mock model for tests that need to control embeddings directly."""
    return _make_mock_model()
