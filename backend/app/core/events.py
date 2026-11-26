import asyncio
import json
from collections import defaultdict
from typing import Any


class LiveEventBus:
    """In-memory per-user Server-Sent Events (SSE) pub/sub bus for live inbox & notifications."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[str]]] = defaultdict(set)

    def subscribe(self, user_id: str) -> asyncio.Queue[str]:
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=32)
        self._subscribers[user_id].add(queue)
        return queue

    def unsubscribe(self, user_id: str, queue: asyncio.Queue[str]) -> None:
        if user_id in self._subscribers:
            self._subscribers[user_id].discard(queue)
            if not self._subscribers[user_id]:
                self._subscribers.pop(user_id, None)

    def publish(self, user_id: str, event_type: str, payload: dict[str, Any]) -> None:
        queues = self._subscribers.get(user_id)
        if not queues:
            return
        msg = f"event: {event_type}\ndata: {json.dumps(payload)}\n\n"
        for q in list(queues):
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:
                pass


event_bus = LiveEventBus()
