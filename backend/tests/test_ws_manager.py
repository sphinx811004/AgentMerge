"""
Unit tests for the WebSocket ConnectionManager and the /ws/{channel_id} endpoint.
Manager tests use a mock WebSocket; endpoint test uses starlette TestClient.
"""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.services.ws_manager import ConnectionManager
from app.main import app


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def make_mock_ws():
    ws = MagicMock()
    ws.accept = AsyncMock()
    ws.send_json = AsyncMock()
    ws.receive_text = AsyncMock(return_value="ping")
    return ws


# ---------------------------------------------------------------------------
# ConnectionManager unit tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_connect_accepts_websocket():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    await mgr.connect("repo-1", ws)
    ws.accept.assert_awaited_once()


@pytest.mark.asyncio
async def test_connect_registers_in_channel():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    await mgr.connect("repo-1", ws)
    assert mgr.active_connections("repo-1") == 1


@pytest.mark.asyncio
async def test_connect_multiple_clients_same_channel():
    mgr = ConnectionManager()
    for _ in range(3):
        await mgr.connect("repo-1", make_mock_ws())
    assert mgr.active_connections("repo-1") == 3


@pytest.mark.asyncio
async def test_disconnect_removes_client():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    await mgr.connect("repo-1", ws)
    mgr.disconnect("repo-1", ws)
    assert mgr.active_connections("repo-1") == 0


@pytest.mark.asyncio
async def test_disconnect_cleans_empty_channel():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    await mgr.connect("repo-1", ws)
    mgr.disconnect("repo-1", ws)
    assert "repo-1" not in mgr.all_channels()


@pytest.mark.asyncio
async def test_disconnect_unknown_ws_is_safe():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    mgr.disconnect("no-such-channel", ws)  # must not raise


@pytest.mark.asyncio
async def test_broadcast_sends_to_all_clients():
    mgr = ConnectionManager()
    clients = [make_mock_ws() for _ in range(3)]
    for ws in clients:
        await mgr.connect("repo-1", ws)

    await mgr.broadcast("repo-1", "new_bid", {"bid_id": "b1"})

    for ws in clients:
        ws.send_json.assert_awaited_once_with({"event": "new_bid", "payload": {"bid_id": "b1"}})


@pytest.mark.asyncio
async def test_broadcast_event_shape():
    mgr = ConnectionManager()
    ws = make_mock_ws()
    await mgr.connect("ch", ws)
    await mgr.broadcast("ch", "bid_approved", {"job_id": "j1"})

    call_args = ws.send_json.call_args[0][0]
    assert call_args["event"] == "bid_approved"
    assert call_args["payload"] == {"job_id": "j1"}


@pytest.mark.asyncio
async def test_broadcast_no_channel_does_not_raise():
    mgr = ConnectionManager()
    await mgr.broadcast("nonexistent", "event", {})  # must not raise


@pytest.mark.asyncio
async def test_broadcast_drops_dead_connection():
    mgr = ConnectionManager()
    dead_ws = make_mock_ws()
    dead_ws.send_json = AsyncMock(side_effect=Exception("connection closed"))
    live_ws = make_mock_ws()

    await mgr.connect("repo-1", dead_ws)
    await mgr.connect("repo-1", live_ws)

    await mgr.broadcast("repo-1", "test", {})

    # Dead connection should have been removed
    assert mgr.active_connections("repo-1") == 1
    live_ws.send_json.assert_awaited_once()


@pytest.mark.asyncio
async def test_active_connections_empty_channel():
    mgr = ConnectionManager()
    assert mgr.active_connections("unknown") == 0


@pytest.mark.asyncio
async def test_all_channels_lists_active():
    mgr = ConnectionManager()
    await mgr.connect("ch-a", make_mock_ws())
    await mgr.connect("ch-b", make_mock_ws())
    channels = mgr.all_channels()
    assert "ch-a" in channels
    assert "ch-b" in channels


@pytest.mark.asyncio
async def test_separate_channels_isolated():
    mgr = ConnectionManager()
    ws_a = make_mock_ws()
    ws_b = make_mock_ws()
    await mgr.connect("channel-a", ws_a)
    await mgr.connect("channel-b", ws_b)

    await mgr.broadcast("channel-a", "ping", {})

    ws_a.send_json.assert_awaited_once()
    ws_b.send_json.assert_not_called()


# ---------------------------------------------------------------------------
# WebSocket endpoint — starlette TestClient
# ---------------------------------------------------------------------------

def test_ws_endpoint_connects_and_stays_open():
    from starlette.testclient import TestClient
    with TestClient(app) as client:
        with client.websocket_connect("/ws/test-repo-id") as ws:
            # Send a ping — server just reads and stays open
            ws.send_text("ping")


def test_ws_endpoint_different_channels_independent():
    from starlette.testclient import TestClient
    with TestClient(app) as client:
        with client.websocket_connect("/ws/repo-aaa") as ws1:
            with client.websocket_connect("/ws/repo-bbb") as ws2:
                ws1.send_text("hello")
                ws2.send_text("hello")
