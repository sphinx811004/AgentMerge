"""
Indexer: orchestrates crawler → chunker → embed → ChromaDB upsert.

The embedding model is loaded lazily and stored in `_model` so tests can
replace it with a mock via `set_embedding_model(mock)`.
"""
import shutil
from typing import Callable

from app.services.chroma_client import get_or_create_collection
from app.services.crawler import clone_and_crawl
from app.services.chunker import chunk_file

_model = None
_embed_fn: Callable[[list[str]], list[list[float]]] | None = None


def set_embedding_model(model) -> None:
    """Inject a mock model in tests."""
    global _model
    _model = model


def set_embed_fn(fn: Callable[[list[str]], list[list[float]]]) -> None:
    """Inject a mock embedding function in tests."""
    global _embed_fn
    _embed_fn = fn


def _get_embeddings(texts: list[str]) -> list[list[float]]:
    global _model, _embed_fn
    if _embed_fn is not None:
        return _embed_fn(texts)
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model.encode(texts, show_progress_bar=False).tolist()


async def index_repo(repo_id: str, github_url: str) -> int:
    """
    Clone `github_url`, chunk every file, embed, and upsert into ChromaDB.
    Returns the number of chunks indexed.
    """
    files, tmpdir = clone_and_crawl(github_url)

    try:
        all_chunks: list[dict] = []
        for file_path, content in files:
            chunks = chunk_file(file_path, content)
            all_chunks.extend(chunks)

        if not all_chunks:
            return 0

        collection = get_or_create_collection(repo_id)

        texts = [c["text"] for c in all_chunks]
        embeddings = _get_embeddings(texts)

        ids = [f"{repo_id}__{i}" for i in range(len(all_chunks))]
        metadatas = [
            {
                "file_path": c["file_path"],
                "start_line": c["start_line"],
                "end_line": c["end_line"],
                "language": c["language"],
            }
            for c in all_chunks
        ]

        # Upsert in batches of 100 to avoid request size limits
        batch_size = 100
        for start in range(0, len(all_chunks), batch_size):
            end = start + batch_size
            collection.upsert(
                ids=ids[start:end],
                embeddings=embeddings[start:end],
                documents=texts[start:end],
                metadatas=metadatas[start:end],
            )

        return len(all_chunks)
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def query_index(repo_id: str, query_text: str, n_results: int = 8) -> list[dict]:
    """
    Query ChromaDB for the top-k most relevant chunks for `query_text`.
    Returns a list of chunk dicts with an added `distance` field.
    """
    collection = get_or_create_collection(repo_id)
    query_embedding = _get_embeddings([query_text])

    count = collection.count()
    if count == 0:
        return []

    actual_n = min(n_results, count)
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=actual_n,
        include=["documents", "metadatas", "distances"],
    )

    chunks: list[dict] = []
    documents = results.get("documents", [[]])[0]
    metadatas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    for doc, meta, dist in zip(documents, metadatas, distances):
        chunks.append(
            {
                "text": doc,
                "file_path": meta.get("file_path", ""),
                "start_line": meta.get("start_line", 0),
                "end_line": meta.get("end_line", 0),
                "language": meta.get("language", "text"),
                "distance": round(float(dist), 4),
            }
        )

    return chunks
