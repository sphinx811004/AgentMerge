"""
Tests for the indexer service.
ChromaDB is replaced with an in-memory EphemeralClient.
The sentence-transformers model is replaced with a deterministic fake embedder.
"""
import os
import pytest
import chromadb

import app.services.indexer as indexer_module
import app.services.chroma_client as chroma_module
from app.services.indexer import query_index


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def use_ephemeral_chroma():
    """Replace the ChromaDB HTTP client with an in-memory client for all tests."""
    client = chromadb.EphemeralClient()
    chroma_module.set_chroma_client(client)
    yield client
    # Clean up all collections after each test
    for col in client.list_collections():
        client.delete_collection(col.name)
    chroma_module.set_chroma_client(None)


@pytest.fixture(autouse=True)
def use_fake_embedder():
    """Replace the sentence-transformers model with a deterministic fake."""
    def fake_embed(texts: list[str]) -> list[list[float]]:
        # 384-dim vector: one unique float per text based on its hash
        return [[float(hash(t) % 1000) / 1000.0] * 384 for t in texts]

    indexer_module.set_embed_fn(fake_embed)
    yield
    indexer_module.set_embed_fn(None)


# ---------------------------------------------------------------------------
# index_repo (mocking clone_and_crawl)
# ---------------------------------------------------------------------------

SAMPLE_FILES = [
    ("main.py", "def main():\n    print('hello')\n\ndef helper():\n    return 42\n"),
    ("utils.py", "def add(a, b):\n    return a + b\n\nclass Math:\n    pass\n"),
    ("README.md", "# My Project\n\nA sample project.\n"),
]


@pytest.fixture
def patch_crawl(monkeypatch):
    """Make clone_and_crawl return our SAMPLE_FILES without touching the network."""
    import tempfile, shutil

    def fake_clone_and_crawl(github_url: str):
        tmpdir = tempfile.mkdtemp()
        return SAMPLE_FILES, tmpdir

    monkeypatch.setattr("app.services.indexer.clone_and_crawl", fake_clone_and_crawl)


@pytest.mark.asyncio
async def test_index_repo_returns_chunk_count(patch_crawl):
    count = await indexer_module.index_repo("repo_001", "https://github.com/fake/repo")
    assert count > 0


@pytest.mark.asyncio
async def test_index_repo_stores_chunks_in_chroma(patch_crawl, use_ephemeral_chroma):
    await indexer_module.index_repo("repo_002", "https://github.com/fake/repo")
    col = chroma_module.get_or_create_collection("repo_002")
    assert col.count() > 0


@pytest.mark.asyncio
async def test_index_repo_empty_files_returns_zero(monkeypatch):
    """If the crawl returns no files, index_repo should return 0."""
    import tempfile
    def fake_clone_empty(url):
        return [], tempfile.mkdtemp()

    monkeypatch.setattr("app.services.indexer.clone_and_crawl", fake_clone_empty)
    count = await indexer_module.index_repo("repo_empty", "https://github.com/fake/empty")
    assert count == 0


@pytest.mark.asyncio
async def test_index_repo_only_indexes_text_content(patch_crawl):
    """All indexed chunks should have non-empty text."""
    await indexer_module.index_repo("repo_003", "https://github.com/fake/repo")
    col = chroma_module.get_or_create_collection("repo_003")
    results = col.get(include=["documents"])
    for doc in results["documents"]:
        assert doc.strip() != ""


# ---------------------------------------------------------------------------
# query_index
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_query_returns_chunks(patch_crawl):
    await indexer_module.index_repo("repo_q1", "https://github.com/fake/repo")
    results = query_index("repo_q1", "main function", n_results=3)
    assert isinstance(results, list)
    assert len(results) >= 1


@pytest.mark.asyncio
async def test_query_chunk_has_required_keys(patch_crawl):
    await indexer_module.index_repo("repo_q2", "https://github.com/fake/repo")
    results = query_index("repo_q2", "add two numbers")
    for chunk in results:
        assert "text" in chunk
        assert "file_path" in chunk
        assert "start_line" in chunk
        assert "end_line" in chunk
        assert "language" in chunk
        assert "distance" in chunk


@pytest.mark.asyncio
async def test_query_respects_n_results(patch_crawl):
    await indexer_module.index_repo("repo_q3", "https://github.com/fake/repo")
    results = query_index("repo_q3", "hello", n_results=2)
    assert len(results) <= 2


@pytest.mark.asyncio
async def test_query_empty_collection_returns_empty_list():
    results = query_index("repo_nonexistent_xyz", "anything", n_results=5)
    assert results == []


@pytest.mark.asyncio
async def test_query_distance_is_float(patch_crawl):
    await indexer_module.index_repo("repo_q4", "https://github.com/fake/repo")
    results = query_index("repo_q4", "class definition")
    for chunk in results:
        assert isinstance(chunk["distance"], float)
