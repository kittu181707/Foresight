"""Async token-bucket rate limiter and status-code/type-based retry & failover classifier."""

from __future__ import annotations

import asyncio
import json
import random
import time
from typing import Awaitable, Callable, TypeVar

import httpx
from groq import AuthenticationError as GroqAuthError
from groq import BadRequestError as GroqBadRequestError
from groq import PermissionDeniedError as GroqPermissionError
from groq import RateLimitError as GroqRateLimitError
from pydantic import ValidationError

from app.providers.budget import BudgetExceeded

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

    async def acquire(self, tokens: float = 1.0, max_wait_sec: float | None = None) -> float:
        """Wait until `tokens` are available (bounded by `max_wait_sec`) and return wait duration."""
        waited = 0.0
        deadline = (time.monotonic() + max_wait_sec) if max_wait_sec is not None else None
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
                if deadline is not None:
                    remaining = deadline - now
                    if remaining <= 0.01:
                        raise BudgetExceeded("Rate-limiter wait would exceed remaining time budget.")
                    if sleep_time > remaining:
                        raise BudgetExceeded(
                            f"Rate-limiter wait ({sleep_time:.2f}s) exceeds remaining budget ({remaining:.2f}s)."
                        )
            await asyncio.sleep(sleep_time)
            waited += sleep_time


def extract_status_code(exc: Exception) -> int | None:
    """Extract numeric HTTP status code from exception attributes or attached response."""
    for attr in ("status_code", "code"):
        val = getattr(exc, attr, None)
        if isinstance(val, int):
            return val
    resp = getattr(exc, "response", None)
    if resp is not None:
        sc = getattr(resp, "status_code", None)
        if isinstance(sc, int):
            return sc
    return None


def extract_retry_after_seconds(exc: Exception, cap_seconds: float = 10.0) -> float | None:
    """Extract Retry-After seconds from response headers if present, capped at `cap_seconds`."""
    resp = getattr(exc, "response", None)
    headers = getattr(resp, "headers", None) if resp is not None else getattr(exc, "headers", None)
    if not headers:
        return None
    raw = headers.get("retry-after") or headers.get("Retry-After")
    if raw is None:
        return None
    try:
        return min(cap_seconds, max(0.0, float(raw)))
    except (TypeError, ValueError):
        return None


def is_rate_limit_error(exc: Exception) -> bool:
    """Detect 429 / quota errors via exception type or status_code (never message substrings)."""
    if isinstance(exc, GroqRateLimitError):
        return True
    if extract_status_code(exc) == 429:
        return True
    return type(exc).__name__ in ("RateLimitError", "ResourceExhausted", "TooManyRequestsError")


def classify_llm_error(exc: Exception) -> str:
    """Classify an LLM failure into standardized telemetry categories."""
    if is_rate_limit_error(exc):
        return "rate_limit"
    status = extract_status_code(exc)
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError, httpx.TimeoutException)) or status in (408, 504):
        return "timeout"
    msg_low = str(exc).lower()
    if status == 404 or "not_found" in msg_low or "no longer available" in msg_low or "model_not_found" in msg_low:
        return "invalid_model"
    if isinstance(exc, (ValidationError, json.JSONDecodeError)) or "json" in msg_low or "additionalproperties" in msg_low:
        return "json_parse"
    if any(tok in msg_low for tok in ("safety", "prohibited", "blocked", "recitation")):
        return "safety"
    return "other"


def is_permanent_error(exc: Exception) -> bool:
    """Detect schema/validation/auth/4xx errors that must NOT be retried with the same prompt."""
    if isinstance(
        exc,
        (
            ValidationError,
            json.JSONDecodeError,
            ValueError,
            NonRetryableLLMError,
            BudgetExceeded,
            GroqAuthError,
            GroqPermissionError,
            GroqBadRequestError,
        ),
    ):
        return True
    status = extract_status_code(exc)
    if status in (400, 401, 403, 404, 422):
        return True
    if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (400, 401, 403, 404, 422):
        return True
    return False


async def retry_with_backoff(
    coro_factory: Callable[[], Awaitable[T]],
    *,
    max_retries: int = 3,
    base_delay: float = 0.6,
    timeout_sec: float = 25.0,
    total_timeout_sec: float | None = None,
    deadline: float | None = None,
) -> T:
    """Retry transient errors within an enforced overall deadline (attempts + backoff sleeps included)."""
    eff_deadline = deadline
    if eff_deadline is None and total_timeout_sec is not None:
        eff_deadline = time.monotonic() + total_timeout_sec

    last_exc: Exception | None = None
    for attempt in range(max_retries):
        attempt_timeout = timeout_sec
        if eff_deadline is not None:
            rem = eff_deadline - time.monotonic()
            if rem <= 0.01:
                raise asyncio.TimeoutError("Overall retry deadline exceeded.")
            attempt_timeout = min(timeout_sec, rem)

        try:
            return await asyncio.wait_for(coro_factory(), timeout=attempt_timeout)
        except Exception as exc:
            last_exc = exc
            if is_permanent_error(exc) or is_rate_limit_error(exc) or attempt == max_retries - 1:
                break
            delay = base_delay * (2**attempt) + random.uniform(0.0, base_delay * 0.5)
            if eff_deadline is not None:
                rem_after = eff_deadline - time.monotonic()
                if rem_after <= 0.05:
                    break
                delay = min(delay, rem_after - 0.02)
                if delay <= 0.0:
                    break
            await asyncio.sleep(delay)
    assert last_exc is not None
    raise last_exc
