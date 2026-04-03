from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.ws_manager import manager

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/{channel_id}")
async def websocket_endpoint(channel_id: str, websocket: WebSocket):
    await manager.connect(channel_id, websocket)
    try:
        while True:
            # Keep connection alive; we only send server→client events
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(channel_id, websocket)
