"""
Tests for the /repos API endpoints.
The indexer is mocked — no ChromaDB or git calls happen.
"""
import pytest
from unittest.mock import AsyncMock, patch, MagicMock


# ---------------------------------------------------------------------------
# POST /repos
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_repo_returns_201(client):
    payload = {"name": "my-repo", "github_url": "https://github.com/user/my-repo", "owner_name": "user"}
    response = await client.post("/repos", json=payload)
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_create_repo_response_shape(client):
    payload = {"name": "shape-repo", "github_url": "https://github.com/u/r", "owner_name": "u"}
    data = (await client.post("/repos", json=payload)).json()
    assert "id" in data
    assert data["name"] == "shape-repo"
    assert data["github_url"] == "https://github.com/u/r"
    assert data["owner_name"] == "u"
    assert data["is_indexed"] is False
    assert "created_at" in data


@pytest.mark.asyncio
async def test_create_repo_missing_field_returns_422(client):
    response = await client.post("/repos", json={"name": "missing-fields"})
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_create_repo_persists(client):
    payload = {"name": "persist-repo", "github_url": "https://github.com/u/p", "owner_name": "u"}
    created = (await client.post("/repos", json=payload)).json()
    fetched = (await client.get(f"/repos/{created['id']}")).json()
    assert fetched["id"] == created["id"]
    assert fetched["name"] == "persist-repo"


# ---------------------------------------------------------------------------
# GET /repos
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_repos_empty(client):
    response = await client.get("/repos")
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.asyncio
async def test_list_repos_returns_all(client):
    for i in range(3):
        await client.post("/repos", json={
            "name": f"repo-{i}", "github_url": f"https://github.com/u/r{i}", "owner_name": "u"
        })
    data = (await client.get("/repos")).json()
    assert len(data) == 3


# ---------------------------------------------------------------------------
# GET /repos/{id}
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_repo_not_found(client):
    response = await client.get("/repos/nonexistent-id")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_get_repo_found(client):
    payload = {"name": "get-test", "github_url": "https://github.com/u/g", "owner_name": "u"}
    created = (await client.post("/repos", json=payload)).json()
    response = await client.get(f"/repos/{created['id']}")
    assert response.status_code == 200
    assert response.json()["id"] == created["id"]


# ---------------------------------------------------------------------------
# POST /repos/{id}/index
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_trigger_index_returns_202(client):
    payload = {"name": "index-me", "github_url": "https://github.com/u/i", "owner_name": "u"}
    created = (await client.post("/repos", json=payload)).json()

    with patch("app.routers.repos._run_indexing", new_callable=AsyncMock):
        response = await client.post(f"/repos/{created['id']}/index")

    assert response.status_code == 202
    assert response.json()["status"] == "indexing_started"
    assert response.json()["repo_id"] == created["id"]


@pytest.mark.asyncio
async def test_trigger_index_not_found(client):
    response = await client.post("/repos/does-not-exist/index")
    assert response.status_code == 404


# ---------------------------------------------------------------------------
# GET /repos/{id}/context
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_context_requires_indexed_repo(client):
    payload = {"name": "not-indexed", "github_url": "https://github.com/u/n", "owner_name": "u"}
    created = (await client.post("/repos", json=payload)).json()
    response = await client.get(f"/repos/{created['id']}/context?query=hello")
    assert response.status_code == 400
    assert "not indexed" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_context_not_found_repo(client):
    response = await client.get("/repos/ghost/context?query=hello")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_context_returns_chunks(client):
    payload = {"name": "indexed-repo", "github_url": "https://github.com/u/x", "owner_name": "u"}
    created = (await client.post("/repos", json=payload)).json()
    repo_id = created["id"]

    # Mark repo as indexed directly via DB fixture would be complex;
    # instead mock the query_index and flip is_indexed flag via index endpoint side-effect
    fake_chunks = [
        {
            "text": "def main(): pass",
            "file_path": "main.py",
            "start_line": 1,
            "end_line": 1,
            "language": "python",
            "distance": 0.1,
        }
    ]

    async def fake_run_indexing(repo_id_, github_url, db):
        from sqlalchemy import select
        from app.models import Repo
        result = await db.execute(select(Repo).where(Repo.id == repo_id_))
        repo = result.scalar_one_or_none()
        if repo:
            repo.is_indexed = True
            await db.commit()

    with patch("app.routers.repos._run_indexing", side_effect=fake_run_indexing):
        await client.post(f"/repos/{repo_id}/index")

    with patch("app.services.indexer.query_index", return_value=fake_chunks):
        response = await client.get(f"/repos/{repo_id}/context?query=main+function")

    assert response.status_code == 200
    body = response.json()
    assert body["repo_id"] == repo_id
    assert body["query"] == "main function"
    assert len(body["chunks"]) == 1
    assert body["chunks"][0]["file_path"] == "main.py"
    assert body["chunks"][0]["language"] == "python"
