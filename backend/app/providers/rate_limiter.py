"""Async token-bucket rate limiter and transient-only exponential-backoff helper."""

from __future__ import annotations

import asyncio
import json
import time
from typing import Awaitable, Callable, TypeVar

from pydantic import ValidationError

T = TypeVar("T")


class NonRetryableLLMError(RuntimeError):
    """Raised on schema, validation, or auth errors that should fall back instead of retrying."""


class AsyncTokenBucket:
    """Thread/async-safe token-bucket rate limiter per provider."""

    def __init__(self, rate_per_minute: int, capacity: int | None = None) -> None:
        self.rate_per_sec = max(rate_per_minute, 1) / 60.0
        self.capacity = float(capacity or max(1, min(rate_per_minute, 5)))
        self.tokens = self.capacity
        self.updated_at = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self, tokens: float = 1.0) -> float:
        """Wait until `tokens` are available and return wait duration in seconds."""
        waited = 0.0
        while True:
            async with self._lock:
                now = time.monotonic()
                elapsed = now - self.updated_at
                self.tokens = min(self.capacity, self.tokens + elapsed * self.rate_per_sec)
                self.updated_at = now
                if self.tokens >= tokens:
                    self.tokens -= tokens
                    return waited
                deficit = tokens - self.tokens
                sleep_time = max(0.05, deficit / self.rate_per_sec)
            await asyncio.sleep(sleep_time)
            waited += sleep_time


def is_permanent_error(exc: Exception) -> bool:
    """Identify schema/validation/auth errors that must NOT be retried with the same prompt."""
    if isinstance(exc, (ValidationError, json.JSONDecodeError, ValueError, NonRetryableLLMError)):
        return True
    msg = str(exc).lower()
    return any(tok in msg for tok in ("401", "403", "invalid api key", "api_key_invalid", "permission_denied"))


async def retry_with_backoff(
    coro_factory: Callable[[], Awaitable[T]],
    *,
    max_retries: int = 3,
    base_delay: float = 0.6,
    timeout_sec: float = 25.0,
) -> T:
    """Execute an async call with timeout and exponential backoff for transient errors only."""
    last_exc: Exception | None = None
    for attempt in range(max_retries):
        try:
            return await asyncio.wait_for(coro_factory(), timeout=timeout_sec)
        except Exception as exc:
            last_exc = exc
            if is_permanent_error(exc) or attempt == max_retries - 1:
                break
            delay = base_delay * (2**attempt)
            await asyncio.sleep(delay)
    assert last_exc is not None
    raise last_exc
