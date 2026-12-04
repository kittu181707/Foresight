"""Unified LLM Router supporting Gemini + Groq, BYOK keys, and automatic fallback."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, TypeVar

from google import genai
from google.genai import types as genai_types
from groq import AsyncGroq
from pydantic import BaseModel

from app.config import get_settings
from app.providers.budget import BudgetExceeded, BudgetManager
from app.providers.circuit_breaker import ProviderCircuit
from app.providers.rate_limiter import (
    AsyncTokenBucket,
    NonRetryableLLMError,
    classify_llm_error,
    is_rate_limit_error,
    retry_with_backoff,
)
from app.telemetry import scrub_secrets, traced_span

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)
_SERVER_CIRCUITS = {provider: ProviderCircuit() for provider in ("gemini", "groq")}
QUOTA_MESSAGE = "Daily free quota reached. Add your own key under Backend & Keys or try again tomorrow."


@lru_cache(maxsize=16)
def _gemini_gate(_loop: asyncio.AbstractEventLoop, rpm: int, in_flight: int) -> tuple[AsyncTokenBucket, asyncio.Semaphore]:
    """Share a one-token bucket and concurrency limit across all runs in this worker."""
    return AsyncTokenBucket(rate_per_minute=rpm, capacity=1), asyncio.Semaphore(in_flight)


class DailyQuotaReached(NonRetryableLLMError):
    def __init__(self) -> None:
        super().__init__(QUOTA_MESSAGE)


class _ProviderCoolingDown(NonRetryableLLMError):
    def __init__(self, provider: str, daily_quota: bool) -> None:
        super().__init__(f"{provider} is temporarily cooling down after provider failures.")
        self.daily_quota = daily_quota


@dataclass
class BYOKKeys:
    """Request-scoped API keys; never written to SQLite or logs."""

    gemini_api_key: str = ""
    groq_api_key: str = ""


@dataclass
class LLMCallResult:
    """Normalized structured response plus usage metadata."""

    data: Any
    provider: str
    model: str
    tokens_used: int


class LLMRouter:
    """Routes structured LLM calls across Gemini & Groq with rate limits and fallback."""

    def __init__(self, keys: BYOKKeys | None = None, budget: BudgetManager | None = None) -> None:
        settings = get_settings()
        self._keys = keys or BYOKKeys()
        self.budget = budget or BudgetManager()
        self._groq_limiter = AsyncTokenBucket(settings.groq_rpm_limit)
        # A caller's invalid BYOK credentials must not open the shared server circuit.
        self._circuits = {
            "gemini": ProviderCircuit() if self._keys.gemini_api_key else _SERVER_CIRCUITS["gemini"],
            "groq": ProviderCircuit() if self._keys.groq_api_key else _SERVER_CIRCUITS["groq"],
        }
        self._quota_exhausted = False
        self.provider_calls: dict[str, int] = {"gemini": 0, "groq": 0}
        self.rate_limit_hits: int = 0
        self.failover_count: int = 0
        self.call_logs: list[dict[str, Any]] = []
        self.stage = "unattributed"
        self.request_attempts_by_stage: dict[str, dict[str, int]] = {}

    def _record_request(self, stage: str, provider: str) -> None:
        counts = self.request_attempts_by_stage.setdefault(stage, {})
        counts[provider] = counts.get(provider, 0) + 1

    def _record_call_log(
        self,
        *,
        provider: str,
        model: str,
        schema_name: str,
        latency_ms: float,
        outcome: str,
        failure_class: str | None = None,
        error_summary: str = "",
    ) -> None:
        safe_summary = scrub_secrets(error_summary)[:180] if error_summary else ""
        entry = {
            "provider": provider,
            "model": model,
            "schema": schema_name,
            "latency_ms": round(latency_ms, 2),
            "outcome": outcome,
            "failure_class": failure_class,
            "error_summary": safe_summary,
        }
        self.call_logs.append(entry)
        if outcome == "success":
            logger.info(
                "llm_call provider=%s model=%s schema=%s latency_ms=%.1f outcome=success",
                provider, model, schema_name, latency_ms,
            )
        else:
            logger.warning(
                "llm_call provider=%s model=%s schema=%s latency_ms=%.1f outcome=failed failure_class=%s err=%s",
                provider, model, schema_name, latency_ms, failure_class, safe_summary,
            )

    def _resolve_key(self, provider: str) -> str:
        settings = get_settings()
        if provider == "gemini":
            server_key = settings.gemini_api_key if settings.app_environment == "production" else settings.gemini_dev_api_key
            return (self._keys.gemini_api_key or server_key).strip()
        if provider == "groq":
            return (self._keys.groq_api_key or settings.groq_api_key).strip()
        return ""

    def available_providers(self, preferred: str | None = None) -> list[str]:
        """Gemini is always first; an older caller's preference cannot override routing."""
        return [provider for provider in ("gemini", "groq") if self._resolve_key(provider)]

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        preferred_provider: str | None = None,
        task_tier: str = "standard",
        temperature: float = 0.4,
    ) -> LLMCallResult:
        """Generate a validated Pydantic object with automatic provider fallback."""
        if self._quota_exhausted:
            raise DailyQuotaReached()
        providers = self.available_providers(preferred_provider)
        if not providers:
            raise RuntimeError(
                "No model key configured. Add a provider key in Backend & Keys."
            )

        if not self.budget.has_budget(min_calls=1, min_seconds=1.0):
            self.budget.partial = True
            raise BudgetExceeded(
                f"Budget exhausted (calls={self.budget.calls_used}/{self.budget.max_calls}, "
                f"remaining_sec={self.budget.remaining_seconds:.1f}s)."
            )
        stage = self.stage

        async def _invoke_provider(provider: str) -> LLMCallResult:
            if self._quota_exhausted:
                raise DailyQuotaReached()
            if not self.budget.has_budget(min_calls=1, min_seconds=0.5):
                self.budget.partial = True
                raise BudgetExceeded("Time or call budget exhausted mid-routing.")
            circuit = self._circuits[provider]
            generation = circuit.acquire()
            if generation is None:
                raise _ProviderCoolingDown(provider, circuit.daily_quota)
            model = self.budget.select_model(provider, task_tier=task_tier)
            call_cap = min(75.0 if provider == "gemini" else 25.0, self.budget.remaining_seconds)
            deadline = time.monotonic() + call_cap
            t_attempt = time.perf_counter()
            kwargs = dict(
                api_key=self._resolve_key(provider),
                model=model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                response_model=response_model,
                temperature=temperature,
            )

            def check_circuit() -> None:
                if self._quota_exhausted:
                    raise DailyQuotaReached()
                if generation != circuit.generation:
                    raise _ProviderCoolingDown(provider, circuit.daily_quota)

            async def attempt() -> LLMCallResult:
                check_circuit()
                try:
                    if provider == "gemini":
                        settings = get_settings()
                        limiter, slots = _gemini_gate(
                            asyncio.get_running_loop(), settings.gemini_rpm_limit, settings.gemini_max_in_flight,
                        )
                        async with slots:
                            check_circuit()
                            await limiter.acquire(max_wait_sec=self.budget.remaining_seconds)
                            check_circuit()
                            self._record_request(stage, provider)
                            return await self._call_gemini(**kwargs)
                    await self._groq_limiter.acquire(max_wait_sec=self.budget.remaining_seconds)
                    check_circuit()
                    self._record_request(stage, provider)
                    return await self._call_groq(**kwargs)
                except Exception as exc:
                    if is_rate_limit_error(exc):
                        self.rate_limit_hits += 1
                    raise

            with traced_span(
                f"llm.{provider}.generate_structured",
                {"llm.provider": provider, "llm.model": model, "llm.schema": response_model.__name__},
            ) as span:
                try:
                    result = await retry_with_backoff(
                        attempt, timeout_sec=call_cap, deadline=deadline, retry_minute_limits=provider == "gemini",
                    )
                    elapsed_ms = (time.perf_counter() - t_attempt) * 1000.0
                    span.set_attribute("llm.outcome", "success")
                    span.set_attribute("llm.latency_ms", round(elapsed_ms, 2))
                    self._record_call_log(
                        provider=provider,
                        model=result.model,
                        schema_name=response_model.__name__,
                        latency_ms=elapsed_ms,
                        outcome="success",
                    )
                    self.provider_calls[provider] = self.provider_calls.get(provider, 0) + 1
                    self.budget.record(result.tokens_used, model=result.model)
                    circuit.succeeded(generation)
                    return result
                except (BudgetExceeded, DailyQuotaReached, _ProviderCoolingDown, asyncio.CancelledError):
                    circuit.release(generation)
                    raise
                except Exception as exc:
                    elapsed_ms = (time.perf_counter() - t_attempt) * 1000.0
                    f_class = classify_llm_error(exc)
                    circuit.failed(generation, daily_quota=f_class == "daily_quota")
                    span.set_attribute("llm.outcome", "failed")
                    span.set_attribute("llm.failure_class", f_class)
                    span.set_attribute("llm.latency_ms", round(elapsed_ms, 2))
                    self._record_call_log(
                        provider=provider,
                        model=model,
                        schema_name=response_model.__name__,
                        latency_ms=elapsed_ms,
                        outcome="failed",
                        failure_class=f_class,
                        error_summary=f"{type(exc).__name__}: {exc}",
                    )
                    raise

        last_error: Exception | None = None
        daily_exhausted = 0

        for idx, provider in enumerate(providers):
            try:
                return await _invoke_provider(provider)
            except DailyQuotaReached:
                raise
            except BudgetExceeded:
                self.budget.partial = True
                raise
            except Exception as exc:
                last_error = exc
                if classify_llm_error(exc) == "daily_quota" or (isinstance(exc, _ProviderCoolingDown) and exc.daily_quota):
                    daily_exhausted += 1
                if idx + 1 < len(providers):
                    self.failover_count += 1
                if idx + 1 < len(providers) and not self.budget.has_budget(min_calls=1, min_seconds=0.5):
                    self.budget.partial = True
                    raise BudgetExceeded("Budget exhausted during provider failover.") from exc
                continue

        if daily_exhausted == len(providers):
            self._quota_exhausted = True
            raise DailyQuotaReached() from None

        assert last_error is not None
        raise last_error

    async def _call_gemini(
        self,
        *,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        temperature: float,
    ) -> LLMCallResult:
        async with genai.Client(api_key=api_key, http_options={"timeout": 20000, "retry_options": {"attempts": 1}}).aio as client:
            resp = await client.models.generate_content(
                model=model,
                contents=user_prompt,
                config=genai_types.GenerateContentConfig(
                    system_instruction=system_prompt, temperature=temperature,
                    response_mime_type="application/json", response_schema=response_model,
                ),
            )

        raw_text = _extract_json_text(resp.text or "")
        parsed = response_model.model_validate_json(raw_text)
        usage = getattr(resp, "usage_metadata", None)
        total_tokens = int(getattr(usage, "total_token_count", 0) or 0)
        return LLMCallResult(data=parsed, provider="gemini", model=model, tokens_used=total_tokens)

    async def _call_groq(
        self,
        *,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        temperature: float,
    ) -> LLMCallResult:
        client = AsyncGroq(api_key=api_key, max_retries=0)
        schema_str = json.dumps(response_model.model_json_schema(), separators=(",", ":"))
        full_system = (
            f"{system_prompt}\n\n"
            f"You MUST respond with valid JSON ONLY (no markdown fences) matching this JSON schema:\n{schema_str}"
        )
        completion = await client.chat.completions.create(
            model=model,
            temperature=temperature,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": full_system},
                {"role": "user", "content": user_prompt},
            ],
        )
        content = completion.choices[0].message.content or "{}"
        parsed = response_model.model_validate_json(_extract_json_text(content))
        usage = getattr(completion, "usage", None)
        total_tokens = int(getattr(usage, "total_tokens", 0) or 0)
        return LLMCallResult(data=parsed, provider="groq", model=model, tokens_used=total_tokens)

    async def embed_texts(self, texts: list[str]) -> list[list[float]] | None:
        """Compute text embeddings using Gemini when available, else return None for TF-IDF fallback."""
        api_key = self._resolve_key("gemini")
        if not api_key or not texts or self._quota_exhausted or not self._circuits["gemini"].ready():
            return None
        settings = get_settings()
        limiter, slots = _gemini_gate(
            asyncio.get_running_loop(), settings.gemini_rpm_limit, settings.gemini_max_in_flight,
        )
        stage = self.stage
        deadline = time.monotonic() + min(25.0, self.budget.remaining_seconds)

        async def embed() -> list[list[float]]:
            async with slots:
                await limiter.acquire(max_wait_sec=max(0, deadline - time.monotonic()))
                if self._quota_exhausted or not self._circuits["gemini"].ready():
                    raise NonRetryableLLMError("Gemini embeddings unavailable during provider cooldown.")
                self._record_request(stage, "gemini_embedding")
                try:
                    async with genai.Client(api_key=api_key, http_options={"timeout": 20000, "retry_options": {"attempts": 1}}).aio as client:
                        resp = await client.models.embed_content(model=settings.gemini_embed_model, contents=texts)
                except Exception as exc:
                    if is_rate_limit_error(exc):
                        self.rate_limit_hits += 1
                    raise
                return [list(emb.values) for emb in resp.embeddings]

        try:
            return await retry_with_backoff(embed, deadline=deadline, retry_minute_limits=True)
        except Exception:
            return None


def _extract_json_text(text: str) -> str:
    """Strip optional <think> blocks, markdown code fences, or surrounding prose around JSON."""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE).strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    if not cleaned.startswith("{"):
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    return cleaned
