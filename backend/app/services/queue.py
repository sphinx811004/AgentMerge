"""
Redis job queue.

`_redis_client` can be replaced via `set_redis_client()` for tests
(use fakeredis.aioredis.FakeRedis).
"""
from app.config import settings

QUEUE_KEY = "agentmerge:jobs"

_redis_client = None


def set_redis_client(client) -> None:
    global _redis_client
    _redis_client = client


def get_redis_client():
    global _redis_client
    if _redis_client is None:
        import redis.asyncio as aioredis
        _redis_client = aioredis.from_url(settings.redis_url, decode_responses=False)
    return _redis_client


async def enqueue_job(job_id: str) -> None:
    """Push a job_id onto the left end of the queue."""
    client = get_redis_client()
    await client.lpush(QUEUE_KEY, job_id)


async def dequeue_job(timeout: int = 5) -> str | None:
    """
    Block until a job_id is available (right-pop) or timeout expires.
    Returns the job_id string, or None on timeout.
    """
    client = get_redis_client()
    result = await client.brpop(QUEUE_KEY, timeout=timeout)
    if result:
        _, raw = result
        return raw.decode() if isinstance(raw, bytes) else raw
    return None


async def try_dequeue_job() -> str | None:
    """Non-blocking dequeue — returns None immediately if the queue is empty."""
    client = get_redis_client()
    result = await client.rpop(QUEUE_KEY)
    if result:
        return result.decode() if isinstance(result, bytes) else result
    return None


async def queue_length() -> int:
    client = get_redis_client()
    return await client.llen(QUEUE_KEY)
