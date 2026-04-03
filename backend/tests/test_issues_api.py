"""
Tests for the /issues API endpoints.
"""
import pytest
from unittest.mock import patch


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def create_repo(client, name="test-repo"):
    payload = {"name": name, "github_url": f"https://github.com/u/{name}", "owner_name": "u"}
    return (await client.post("/repos", json=payload)).json()


async def create_issue(client, repo_id, **kwargs):
    payload = {
        "repo_id": repo_id,
        "title": kwargs.get("title", "Fix null pointer"),
        "description": kwargs.get("description", "App crashes on login"),
        "issue_type": kwargs.get("issue_type", "bug"),
        "bounty": kwargs.get("bounty", 100),
    }
    return await client.post("/issues", json=payload)


# ---------------------------------------------------------------------------
# POST /issues
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_issue_returns_201(client):
    repo = await create_repo(client)
    response = await create_issue(client, repo["id"])
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_create_issue_response_shape(client):
    repo = await create_repo(client)
    data = (await create_issue(client, repo["id"])).json()
    assert "id" in data
    assert data["title"] == "Fix null pointer"
    assert data["status"] == "open"
    assert data["bounty"] == 100
    assert data["issue_type"] == "bug"
    assert isinstance(data["context_pages"], list)


@pytest.mark.asyncio
async def test_create_issue_bad_repo_404(client):
    response = await create_issue(client, "nonexistent-repo-id")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_issue_missing_fields_422(client):
    response = await client.post("/issues", json={"title": "oops"})
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_create_issue_attaches_context_when_indexed(client):
    repo = await create_repo(client, "indexed-repo")
    repo_id = repo["id"]

    fake_chunks = [{"text": "def foo(): pass", "file_path": "a.py",
                    "start_line": 1, "end_line": 1, "language": "python", "distance": 0.1}]

    # Mark repo as indexed
    from sqlalchemy import select
    from app.models import Repo
    # Use DB session directly via conftest override
    with patch("app.services.indexer.query_index", return_value=fake_chunks):
        # Manually flip is_indexed via the index endpoint side-effect
        async def fake_run(repo_id_, url, db):
            result = await db.execute(select(Repo).where(Repo.id == repo_id_))
            r = result.scalar_one_or_none()
            if r:
                r.is_indexed = True
                await db.commit()

        with patch("app.routers.repos._run_indexing", side_effect=fake_run):
            await client.post(f"/repos/{repo_id}/index")

        response = await create_issue(client, repo_id)

    data = response.json()
    assert len(data["context_pages"]) == 1
    assert data["context_pages"][0]["file_path"] == "a.py"


@pytest.mark.asyncio
async def test_create_issue_context_empty_if_not_indexed(client):
    repo = await create_repo(client)
    data = (await create_issue(client, repo["id"])).json()
    assert data["context_pages"] == []


@pytest.mark.asyncio
async def test_create_issue_all_types(client):
    repo = await create_repo(client)
    for itype in ("bug", "feature", "architecture"):
        resp = await create_issue(client, repo["id"], issue_type=itype, title=f"Issue {itype}")
        assert resp.status_code == 201
        assert resp.json()["issue_type"] == itype


# ---------------------------------------------------------------------------
# GET /issues
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_issues_empty(client):
    response = await client.get("/issues")
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.asyncio
async def test_list_issues_returns_created(client):
    repo = await create_repo(client)
    await create_issue(client, repo["id"])
    await create_issue(client, repo["id"], title="Another issue")
    data = (await client.get("/issues")).json()
    assert len(data) == 2


@pytest.mark.asyncio
async def test_list_issues_filter_by_status(client):
    repo = await create_repo(client)
    resp = await create_issue(client, repo["id"])
    issue_id = resp.json()["id"]

    # Patch one to in_progress
    await client.patch(f"/issues/{issue_id}", json={"status": "in_progress"})

    open_issues = (await client.get("/issues?status=open")).json()
    in_progress = (await client.get("/issues?status=in_progress")).json()

    assert len(open_issues) == 0
    assert len(in_progress) == 1


@pytest.mark.asyncio
async def test_list_issues_filter_by_repo(client):
    repo1 = await create_repo(client, "r1")
    repo2 = await create_repo(client, "r2")
    await create_issue(client, repo1["id"], title="r1 issue")
    await create_issue(client, repo2["id"], title="r2 issue")

    r1_issues = (await client.get(f"/issues?repo_id={repo1['id']}")).json()
    assert len(r1_issues) == 1
    assert r1_issues[0]["repo_id"] == repo1["id"]


@pytest.mark.asyncio
async def test_list_issues_pagination(client):
    repo = await create_repo(client)
    for i in range(5):
        await create_issue(client, repo["id"], title=f"Issue {i}")

    page1 = (await client.get("/issues?limit=2&offset=0")).json()
    page2 = (await client.get("/issues?limit=2&offset=2")).json()

    assert len(page1) == 2
    assert len(page2) == 2
    assert page1[0]["id"] != page2[0]["id"]


# ---------------------------------------------------------------------------
# GET /issues/{id}
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_issue_found(client):
    repo = await create_repo(client)
    created = (await create_issue(client, repo["id"])).json()
    fetched = (await client.get(f"/issues/{created['id']}")).json()
    assert fetched["id"] == created["id"]
    assert fetched["title"] == created["title"]


@pytest.mark.asyncio
async def test_get_issue_not_found(client):
    response = await client.get("/issues/does-not-exist")
    assert response.status_code == 404


# ---------------------------------------------------------------------------
# PATCH /issues/{id}
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_patch_issue_status(client):
    repo = await create_repo(client)
    created = (await create_issue(client, repo["id"])).json()

    response = await client.patch(f"/issues/{created['id']}", json={"status": "closed"})
    assert response.status_code == 200
    assert response.json()["status"] == "closed"


@pytest.mark.asyncio
async def test_patch_issue_not_found(client):
    response = await client.patch("/issues/ghost", json={"status": "closed"})
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_patch_issue_invalid_status_422(client):
    repo = await create_repo(client)
    created = (await create_issue(client, repo["id"])).json()
    response = await client.patch(f"/issues/{created['id']}", json={"status": "flying"})
    assert response.status_code == 422
