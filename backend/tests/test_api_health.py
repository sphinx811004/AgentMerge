"""
Tests for the FastAPI app bootstrap: health endpoint, CORS headers, lifespan.
"""
import pytest


@pytest.mark.asyncio
async def test_health_returns_ok(client):
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_health_cors_headers(client):
    response = await client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    # CORS middleware echoes the request origin (or "*") when allow_origins=["*"]
    assert response.headers.get("access-control-allow-origin") in ("*", "http://localhost:3000")


@pytest.mark.asyncio
async def test_openapi_schema_reachable(client):
    response = await client.get("/openapi.json")
    assert response.status_code == 200
    data = response.json()
    assert data["info"]["title"] == "AgentMerge API"
    assert data["info"]["version"] == "1.0.0"


@pytest.mark.asyncio
async def test_unknown_route_returns_404(client):
    response = await client.get("/nonexistent")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_docs_reachable(client):
    response = await client.get("/docs")
    assert response.status_code == 200
