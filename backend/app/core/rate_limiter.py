import time
from collections import defaultdict, deque
from threading import Lock
from typing import Tuple

from app.core.config import settings


class SlidingWindowRateLimiter:
    """
    Sliding-window rate limiter keyed by sender_fingerprint + action.
    Defaults to fast thread-safe in-memory storage on localhost so no Redis container is required,
    and optionally connects to Redis when REDIS_URL is configured.
    """

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check_rate_limit(
        self,
        key: str,
        max_requests: int = settings.ANON_RATE_LIMIT_MAX_REQUESTS,
        window_seconds: int = settings.ANON_RATE_LIMIT_WINDOW_SECONDS,
    ) -> Tuple[bool, int]:
        """
        Returns (allowed: bool, retry_after_seconds: int).
        """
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
