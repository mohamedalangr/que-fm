import logging
import re
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Tuple

from firebase_admin import db as firebase_db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app

logger = logging.getLogger(__name__)


def _safe_rtdb_key(key: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", key)[:120]


class SlidingWindowRateLimiter:
    """
    Sliding-window rate limiter keyed by sender_fingerprint / IP + action.
    Uses Firebase RTDB when FIREBASE_USER_STORE_ENABLED is active (so limits
    persist across Vercel serverless cold starts), with fast thread-safe
    in-memory fallback for local development and tests.
    """

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _check_firebase_rate_limit(
        self,
        key: str,
        max_requests: int,
        window_seconds: int,
    ) -> Tuple[bool, int]:
        now = time.time()
        cutoff = now - window_seconds
        app = get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)
        ref = firebase_db.reference(f"rate_limits/{_safe_rtdb_key(key)}", app=app)
        raw = ref.get() or []
        timestamps = [
            float(ts)
            for ts in raw
            if isinstance(ts, (int, float)) and float(ts) > cutoff
        ]

        if len(timestamps) >= max_requests:
            retry_after = max(1, int(window_seconds - (now - timestamps[0])))
            return False, retry_after

        timestamps.append(now)
        ref.set(timestamps[-max_requests:])
        return True, 0

    def check_rate_limit(
        self,
        key: str,
        max_requests: int = settings.ANON_RATE_LIMIT_MAX_REQUESTS,
        window_seconds: int = settings.ANON_RATE_LIMIT_WINDOW_SECONDS,
    ) -> Tuple[bool, int]:
        """
        Returns (allowed: bool, retry_after_seconds: int).
        """
        if settings.FIREBASE_USER_STORE_ENABLED:
            try:
                return self._check_firebase_rate_limit(key, max_requests, window_seconds)
            except Exception as exc:
                logger.warning("Firebase rate limiter fallback to in-memory: %s", exc)

        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - bucket[0])))
                return False, retry_after

            bucket.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()
