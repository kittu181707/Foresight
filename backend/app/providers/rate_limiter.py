"""Async token-bucket rate limiter and status-code/type-based retry & failover classifier."""

from __future__ import annotations

import asyncio
import json
import math
import random
import re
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
    """Token bucket shared by tasks on one event loop."""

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


def _error_payload(exc: Exception) -> dict:
    body = getattr(exc, "body", None) or getattr(exc, "response_json", None) or getattr(exc, "details", None)
    if not isinstance(body, dict):
        response = getattr(exc, "response", None)
        if isinstance(response, httpx.Response):
            try:
                body = response.json()
            except (ValueError, httpx.ResponseNotRead):
                pass
    error = body.get("error", body) if isinstance(body, dict) else {}
    return error if isinstance(error, dict) else {}


def _error_details(exc: Exception) -> list[dict]:
    details = _error_payload(exc).get("details")
    return [detail for detail in details if isinstance(detail, dict)] if isinstance(details, list) else []


def is_rate_limit_error(exc: Exception) -> bool:
    """Recognize rate limits from status and structured codes, never from exception prose."""
    status = extract_status_code(exc)
    if status is not None and status >= 500:
        return False
    if isinstance(exc, GroqRateLimitError) or status == 429:
        return True
    if type(exc).__name__ in ("RateLimitError", "ResourceExhausted", "TooManyRequestsError", "QuotaExceeded", "QuotaExhausted"):
        return True
    error = _error_payload(exc)
    quota_codes = {"RESOURCE_EXHAUSTED", "QUOTA_EXHAUSTED", "QUOTA_EXCEEDED", "INSUFFICIENT_QUOTA", "RATE_LIMIT_EXCEEDED"}
    codes = [getattr(exc, "status", None), getattr(exc, "code", None), *(error.get(key) for key in ("code", "status", "type"))]
    return any(isinstance(code, str) and code.upper().replace("-", "_") in quota_codes for code in codes)


def _quota_period(exc: Exception) -> str | None:
    periods = set()
    for detail in _error_details(exc):
        violations = detail.get("violations")
        if not isinstance(violations, list):
            continue
        for violation in violations:
            if not isinstance(violation, dict):
                continue
            for name in ("quotaId", "quotaMetric", "quota_id", "quota_metric"):
                metric = re.sub(r"[^a-z]", "", str(violation.get(name, "")).lower())
                if "perday" in metric or "daily" in metric:
                    periods.add("daily_quota")
                elif "perminute" in metric or "permin" in metric:
                    periods.add("minute_rate_limit")
    if "daily_quota" in periods:
        return "daily_quota"
    return "minute_rate_limit" if "minute_rate_limit" in periods else None


def _retry_delay(exc: Exception) -> float | None:
    """Decode Google RetryInfo's protobuf duration, such as '12.250s'."""
    for detail in _error_details(exc):
        raw = detail.get("retryDelay", detail.get("retry_delay"))
        try:
            if isinstance(raw, dict):
                seconds = float(raw.get("seconds", 0)) + float(raw.get("nanos", 0)) / 1e9
            else:
                seconds = float(str(raw).removesuffix("s"))
            if math.isfinite(seconds) and seconds >= 0:
                return seconds
        except (ValueError, TypeError):
            continue
    return None


def classify_llm_error(exc: Exception) -> str:
    """Classify an LLM failure into standardized telemetry categories."""
    status = extract_status_code(exc)
    if status in (500, 503):
        return "overload"
    if is_rate_limit_error(exc):
        return (_quota_period(exc) if status == 429 else None) or "rate_limit"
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
    retry_minute_limits: bool = False,
) -> T:
    """Retry transient errors within an enforced overall deadline (attempts + backoff sleeps included)."""
    eff_deadline = deadline
    if eff_deadline is None and total_timeout_sec is not None:
        eff_deadline = time.monotonic() + total_timeout_sec

    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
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
            kind = classify_llm_error(exc)
            if is_permanent_error(exc) or attempt == max_retries:
                break
            if kind in ("daily_quota", "rate_limit") or (kind == "minute_rate_limit" and not retry_minute_limits):
                break
            if kind == "minute_rate_limit":
                advertised = _retry_delay(exc)
                delay = (advertised if advertised is not None else 2**attempt) + random.uniform(0.05, 0.5)
            elif kind == "overload":
                delay = 2**attempt
            else:
                delay = base_delay * (2**attempt) + random.uniform(0.0, base_delay * 0.5)
            if eff_deadline is not None and time.monotonic() + delay >= eff_deadline:
                break  # Don't retry earlier than the provider instructed, or overrun the budget.
            await asyncio.sleep(delay)
    assert last_exc is not None
    raise last_exc
