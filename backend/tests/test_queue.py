"""
Tests for the Redis job queue service using fakeredis (in-memory).
"""
import pytest
import fakeredis.aioredis

import app.services.queue as queue_module
from app.services.queue import enqueue_job, dequeue_job, try_dequeue_job, queue_length, QUEUE_KEY


@pytest.fixture(autouse=True)
async def fake_redis():
    client = fakeredis.aioredis.FakeRedis(decode_responses=False)
    queue_module.set_redis_client(client)
    yield client
    await client.delete(QUEUE_KEY)
    queue_module.set_redis_client(None)


@pytest.mark.asyncio
async def test_enqueue_adds_to_queue():
    await enqueue_job("job-abc")
    length = await queue_length()
    assert length == 1


@pytest.mark.asyncio
async def test_enqueue_multiple():
    for i in range(5):
        await enqueue_job(f"job-{i}")
    assert await queue_length() == 5


@pytest.mark.asyncio
async def test_dequeue_returns_job_id():
    await enqueue_job("job-xyz")
    result = await dequeue_job(timeout=1)
    assert result == "job-xyz"


@pytest.mark.asyncio
async def test_dequeue_fifo_order():
    """Jobs should be dequeued in FIFO order (LPUSH + BRPOP = FIFO)."""
    for i in range(3):
        await enqueue_job(f"job-{i}")
    results = []
    for _ in range(3):
        results.append(await dequeue_job(timeout=1))
    assert results == ["job-0", "job-1", "job-2"]


@pytest.mark.asyncio
async def test_try_dequeue_empty_returns_none():
    """Non-blocking dequeue on empty queue returns None immediately."""
    result = await try_dequeue_job()
    assert result is None


@pytest.mark.asyncio
async def test_try_dequeue_returns_job_id():
    await enqueue_job("job-nonblocking")
    result = await try_dequeue_job()
    assert result == "job-nonblocking"


@pytest.mark.asyncio
async def test_dequeue_reduces_queue_length():
    await enqueue_job("job-1")
    await enqueue_job("job-2")
    await dequeue_job(timeout=1)
    assert await queue_length() == 1


@pytest.mark.asyncio
async def test_queue_length_empty():
    assert await queue_length() == 0


@pytest.mark.asyncio
async def test_enqueue_stores_string_job_id():
    job_id = "550e8400-e29b-41d4-a716-446655440000"
    await enqueue_job(job_id)
    result = await dequeue_job(timeout=1)
    assert result == job_id
