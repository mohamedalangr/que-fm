import asyncio
import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse

from app.core.events import event_bus
from app.core.security import decode_access_token

router = APIRouter(prefix="/events", tags=["Real-Time SSE"])


@router.get("/stream")
async def stream_user_events(
    request: Request,
    token: Optional[str] = Query(default=None, description="JWT access token for SSE EventSource"),
):
    """
    Real-time Server-Sent Events (SSE) stream for live Inbox questions, VIP Super Asks, and likes.
    """
    raw_token = token
    if not raw_token:
        auth_header = request.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token required for live stream.",
        )

    payload = decode_access_token(raw_token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        )

    user_id = str(payload["sub"])
    queue = event_bus.subscribe(user_id)

    async def event_generator():
        try:
            yield f"event: connected\ndata: {json.dumps({'status': 'live'})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            event_bus.unsubscribe(user_id, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
