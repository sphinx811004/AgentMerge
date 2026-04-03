"""
WebSocket connection manager.

Channels are keyed by repo_id.  All bid and job events for a repo
are broadcast to every connected client on that channel.
"""
import json
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        # channel_id → list of active WebSocket connections
        self._channels: dict[str, list[WebSocket]] = {}

    async def connect(self, channel_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._channels.setdefault(channel_id, []).append(websocket)

    def disconnect(self, channel_id: str, websocket: WebSocket) -> None:
        channel = self._channels.get(channel_id, [])
        if websocket in channel:
            channel.remove(websocket)
        if not channel:
            self._channels.pop(channel_id, None)

    async def broadcast(self, channel_id: str, event: str, payload: dict) -> None:
        """Send a JSON event to all clients on a channel, dropping dead connections."""
        message = {"event": event, "payload": payload}
        dead: list[WebSocket] = []

        for ws in list(self._channels.get(channel_id, [])):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)

        for ws in dead:
            self.disconnect(channel_id, ws)

    def active_connections(self, channel_id: str) -> int:
        return len(self._channels.get(channel_id, []))

    def all_channels(self) -> list[str]:
        return list(self._channels.keys())


# Module-level singleton used by routers
manager = ConnectionManager()
