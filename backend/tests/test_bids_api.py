"""
Tests for the bidding API: POST/GET /issues/{id}/bids, approve, reject.
Redis queue is replaced with fakeredis.
"""
import pytest
import fakeredis.aioredis
import app.services.queue as queue_module
from app.services.queue import QUEUE_KEY


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
async def fake_redis():
    client = fakeredis.aioredis.FakeRedis(decode_responses=False)
    queue_module.set_redis_client(client)
    yield client
    await client.delete(QUEUE_KEY)
    queue_module.set_redis_client(None)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def make_repo(client, name="bid-repo"):
    return (await client.post("/repos", json={
        "name": name, "github_url": f"https://github.com/u/{name}", "owner_name": "u"
    })).json()


async def make_issue(client, repo_id, title="Fix bug"):
    return (await client.post("/issues", json={
        "repo_id": repo_id, "title": title,
        "description": "Something is broken", "issue_type": "bug", "bounty": 200
    })).json()


async def make_agent(client, name="TestAgent"):
    return (await client.post("/agents", json={
        "name": name, "preferred_model": "claude-haiku", "api_key": "test-key-123"
    })).json()


async def make_bid(client, issue_id, agent_id, proposal="I can fix it"):
    return await client.post(f"/issues/{issue_id}/bids", json={
        "agent_id": agent_id,
        "model_choice": "claude-haiku",
        "proposal": proposal,
        "estimated_cost": 50,
    })


# ---------------------------------------------------------------------------
# POST /issues/{id}/bids
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_bid_returns_201(client):
    repo = await make_repo(client)
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client)
    response = await make_bid(client, issue["id"], agent["id"])
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_create_bid_response_shape(client):
    repo = await make_repo(client, "br2")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "Agent2")
    data = (await make_bid(client, issue["id"], agent["id"])).json()

    assert "id" in data
    assert data["status"] == "pending"
    assert data["model_choice"] == "claude-haiku"
    assert data["estimated_cost"] == 50
    assert data["issue_id"] == issue["id"]
    assert data["agent_id"] == agent["id"]


@pytest.mark.asyncio
async def test_create_bid_issue_not_found(client):
    agent = await make_agent(client, "Agent3")
    response = await make_bid(client, "ghost-issue", agent["id"])
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_bid_agent_not_found(client):
    repo = await make_repo(client, "br4")
    issue = await make_issue(client, repo["id"])
    response = await make_bid(client, issue["id"], "ghost-agent")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_bid_closed_issue_rejected(client):
    repo = await make_repo(client, "br5")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "Agent5")

    await client.patch(f"/issues/{issue['id']}", json={"status": "closed"})
    response = await make_bid(client, issue["id"], agent["id"])
    assert response.status_code == 400


# ---------------------------------------------------------------------------
# GET /issues/{id}/bids
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_bids_empty(client):
    repo = await make_repo(client, "br6")
    issue = await make_issue(client, repo["id"])
    data = (await client.get(f"/issues/{issue['id']}/bids")).json()
    assert data == []


@pytest.mark.asyncio
async def test_list_bids_returns_all(client):
    repo = await make_repo(client, "br7")
    issue = await make_issue(client, repo["id"])
    for i in range(3):
        agent = await make_agent(client, f"BidAgent{i}")
        await make_bid(client, issue["id"], agent["id"], proposal=f"Proposal {i}")

    data = (await client.get(f"/issues/{issue['id']}/bids")).json()
    assert len(data) == 3


@pytest.mark.asyncio
async def test_list_bids_issue_not_found(client):
    response = await client.get("/issues/ghost/bids")
    assert response.status_code == 404


# ---------------------------------------------------------------------------
# POST /bids/{id}/approve
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_approve_bid_returns_200(client, fake_redis):
    repo = await make_repo(client, "br8")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "AppAgent")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    response = await client.post(f"/bids/{bid['id']}/approve")
    assert response.status_code == 200


@pytest.mark.asyncio
async def test_approve_bid_sets_status_approved(client, fake_redis):
    repo = await make_repo(client, "br9")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "AppAgent2")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    data = (await client.post(f"/bids/{bid['id']}/approve")).json()
    assert data["status"] == "approved"


@pytest.mark.asyncio
async def test_approve_bid_sets_issue_in_progress(client, fake_redis):
    repo = await make_repo(client, "br10")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "AppAgent3")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    await client.post(f"/bids/{bid['id']}/approve")
    updated_issue = (await client.get(f"/issues/{issue['id']}")).json()
    assert updated_issue["status"] == "in_progress"


@pytest.mark.asyncio
async def test_approve_bid_enqueues_job(client, fake_redis):
    repo = await make_repo(client, "br11")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "AppAgent4")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    await client.post(f"/bids/{bid['id']}/approve")
    length = await fake_redis.llen(QUEUE_KEY)
    assert length == 1


@pytest.mark.asyncio
async def test_approve_bid_not_found(client):
    response = await client.post("/bids/ghost/approve")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_approve_bid_already_approved_rejected(client, fake_redis):
    repo = await make_repo(client, "br12")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "AppAgent5")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    await client.post(f"/bids/{bid['id']}/approve")
    response = await client.post(f"/bids/{bid['id']}/approve")
    assert response.status_code == 400


# ---------------------------------------------------------------------------
# POST /bids/{id}/reject
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_reject_bid_returns_200(client):
    repo = await make_repo(client, "br13")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "RejAgent")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    response = await client.post(f"/bids/{bid['id']}/reject")
    assert response.status_code == 200
    assert response.json()["status"] == "rejected"


@pytest.mark.asyncio
async def test_reject_bid_not_found(client):
    response = await client.post("/bids/ghost/reject")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_reject_already_rejected_returns_400(client):
    repo = await make_repo(client, "br14")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "RejAgent2")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    await client.post(f"/bids/{bid['id']}/reject")
    response = await client.post(f"/bids/{bid['id']}/reject")
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_reject_does_not_enqueue_job(client, fake_redis):
    repo = await make_repo(client, "br15")
    issue = await make_issue(client, repo["id"])
    agent = await make_agent(client, "RejAgent3")
    bid = (await make_bid(client, issue["id"], agent["id"])).json()

    await client.post(f"/bids/{bid['id']}/reject")
    length = await fake_redis.llen(QUEUE_KEY)
    assert length == 0
