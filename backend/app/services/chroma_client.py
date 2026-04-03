"""
Thin wrapper around ChromaDB.  The module-level `_client` can be replaced in
tests via `set_chroma_client(mock)` without patching deep internals.
"""
from app.config import settings

_client = None


def set_chroma_client(client) -> None:
    """Override the client — used in tests to inject an EphemeralClient."""
    global _client
    _client = client


def get_chroma_client():
    global _client
    if _client is None:
        import chromadb
        _client = chromadb.HttpClient(host=settings.chroma_host, port=settings.chroma_port)
    return _client


def get_or_create_collection(repo_id: str):
    """Return (or create) the ChromaDB collection for a given repo."""
    client = get_chroma_client()
    return client.get_or_create_collection(
        name=f"repo_{repo_id}",
        metadata={"hnsw:space": "cosine"},
    )


def delete_collection(repo_id: str) -> None:
    """Delete a repo's collection — used in tests for cleanup."""
    client = get_chroma_client()
    try:
        client.delete_collection(name=f"repo_{repo_id}")
    except Exception:
        pass
