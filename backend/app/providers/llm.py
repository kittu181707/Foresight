"""Unified LLM Router supporting Gemini + Groq, BYOK keys, and automatic fallback."""

from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass, field
from typing import Any, TypeVar

from google import genai
from google.genai import types as genai_types
from groq import AsyncGroq
from pydantic import BaseModel

from app.config import get_settings
from app.providers.budget import BudgetExceeded, BudgetManager
from app.providers.rate_limiter import (
    AsyncTokenBucket,
    extract_retry_after_seconds,
    is_rate_limit_error,
    retry_with_backoff,
)
from app.telemetry import traced_span

T = TypeVar("T", bound=BaseModel)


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
        self._limiters = {
            "gemini": AsyncTokenBucket(settings.gemini_rpm_limit),
            "groq": AsyncTokenBucket(settings.groq_rpm_limit),
        }
        self.provider_calls: dict[str, int] = {"gemini": 0, "groq": 0}
        self.rate_limit_hits: int = 0
        self.failover_count: int = 0

    def _resolve_key(self, provider: str) -> str:
        settings = get_settings()
        if provider == "gemini":
            return (self._keys.gemini_api_key or settings.gemini_api_key).strip()
        if provider == "groq":
            return (self._keys.groq_api_key or settings.groq_api_key).strip()
        return ""

    def available_providers(self, preferred: str | None = None) -> list[str]:
        """Return ordered providers that currently have an API key."""
        settings = get_settings()
        order: list[str] = []
        for candidate in [preferred, settings.primary_provider, settings.fallback_provider, "gemini", "groq"]:
            if candidate and candidate not in order and self._resolve_key(candidate):
                order.append(candidate)
        return order

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        preferred_provider: str | None = None,
        task_tier: str = "standard",
        use_google_search: bool = False,
        temperature: float = 0.4,
    ) -> LLMCallResult:
        """Generate a validated Pydantic object with automatic provider fallback."""
        providers = self.available_providers(preferred_provider)
        if not providers:
            raise RuntimeError(
                "No AI API key configured. Provide GEMINI_API_KEY / GROQ_API_KEY in .env or via BYOK headers."
            )

        if not self.budget.has_budget(min_calls=1, min_seconds=1.0):
            self.budget.partial = True
            raise BudgetExceeded(
                f"Budget exhausted (calls={self.budget.calls_used}/{self.budget.max_calls}, "
                f"remaining_sec={self.budget.remaining_seconds:.1f}s)."
            )

        async def _invoke_provider(provider: str) -> LLMCallResult:
            if not self.budget.has_budget(min_calls=1, min_seconds=0.5):
                self.budget.partial = True
                raise BudgetExceeded("Time or call budget exhausted mid-routing.")
            model = self.budget.select_model(provider, task_tier=task_tier)
            call_cap = min(25.0, max(0.1, self.budget.remaining_seconds))
            deadline = time.monotonic() + call_cap
            with traced_span(
                f"llm.{provider}.generate_structured",
                {"llm.provider": provider, "llm.model": model, "llm.schema": response_model.__name__},
            ):
                await self._limiters[provider].acquire(max_wait_sec=self.budget.remaining_seconds)
                rem_after_limiter = max(0.05, deadline - time.monotonic())
                if provider == "gemini":
                    result = await retry_with_backoff(
                        lambda: self._call_gemini(
                            api_key=self._resolve_key("gemini"),
                            model=model,
                            system_prompt=system_prompt,
                            user_prompt=user_prompt,
                            response_model=response_model,
                            use_google_search=use_google_search,
                            temperature=temperature,
                        ),
                        timeout_sec=rem_after_limiter,
                        deadline=deadline,
                    )
                else:
                    result = await retry_with_backoff(
                        lambda: self._call_groq(
                            api_key=self._resolve_key("groq"),
                            model=model,
                            system_prompt=system_prompt,
                            user_prompt=user_prompt,
                            response_model=response_model,
                            temperature=temperature,
                        ),
                        timeout_sec=rem_after_limiter,
                        deadline=deadline,
                    )
                self.provider_calls[provider] = self.provider_calls.get(provider, 0) + 1
                self.budget.record(result.tokens_used)
                return result

        last_error: Exception | None = None
        first_rate_limit: tuple[str, float | None] | None = None

        for idx, provider in enumerate(providers):
            try:
                return await _invoke_provider(provider)
            except BudgetExceeded:
                self.budget.partial = True
                raise
            except Exception as exc:
                last_error = exc
                if is_rate_limit_error(exc):
                    self.rate_limit_hits += 1
                    if idx == 0:
                        first_rate_limit = (provider, extract_retry_after_seconds(exc, cap_seconds=10.0))
                if idx + 1 < len(providers):
                    self.failover_count += 1
                if not self.budget.has_budget(min_calls=1, min_seconds=0.5):
                    self.budget.partial = True
                    raise BudgetExceeded("Budget exhausted during provider failover.") from exc
                continue

        # Only retry the first rate-limited provider AFTER fallback provider(s) also failed
        if first_rate_limit is not None and self.budget.has_budget(min_calls=1, min_seconds=2.0):
            first_provider, retry_after = first_rate_limit
            wait_sec = min(retry_after if retry_after is not None else 1.5, 10.0, max(0.1, self.budget.remaining_seconds - 1.0))
            if wait_sec > 0:
                await asyncio.sleep(wait_sec)
            if self.budget.has_budget(min_calls=1, min_seconds=1.0):
                try:
                    return await _invoke_provider(first_provider)
                except BudgetExceeded:
                    self.budget.partial = True
                    raise
                except Exception as exc:
                    last_error = exc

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
        use_google_search: bool,
        temperature: float,
    ) -> LLMCallResult:
        def _sync_call() -> LLMCallResult:
            client = genai.Client(api_key=api_key)
            tools = [genai_types.Tool(google_search=genai_types.GoogleSearch())] if use_google_search else None
            config_kwargs: dict[str, Any] = {
                "system_instruction": system_prompt,
                "temperature": temperature,
            }
            if tools:
                config_kwargs["tools"] = tools
                # When google_search tool is attached, ask for JSON in prompt and parse cleanly
                prompt_text = (
                    f"{user_prompt}\n\n"
                    f"Return ONLY valid JSON matching this schema:\n"
                    f"{json.dumps(response_model.model_json_schema())}"
                )
            else:
                config_kwargs["response_mime_type"] = "application/json"
                config_kwargs["response_schema"] = response_model
                prompt_text = user_prompt

            resp = client.models.generate_content(
                model=model,
                contents=prompt_text,
                config=genai_types.GenerateContentConfig(**config_kwargs),
            )
            raw_text = _extract_json_text(resp.text or "")
            parsed = response_model.model_validate_json(raw_text)
            usage = getattr(resp, "usage_metadata", None)
            total_tokens = int(getattr(usage, "total_token_count", 0) or 0)
            return LLMCallResult(data=parsed, provider="gemini", model=model, tokens_used=total_tokens)

        return await asyncio.to_thread(_sync_call)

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
        client = AsyncGroq(api_key=api_key)
        schema_str = json.dumps(response_model.model_json_schema())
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
        if not api_key or not texts:
            return None
        settings = get_settings()
        try:
            await self._limiters["gemini"].acquire()

            def _sync_embed() -> list[list[float]]:
                client = genai.Client(api_key=api_key)
                resp = client.models.embed_content(
                    model=settings.gemini_embed_model,
                    contents=texts,
                )
                return [list(emb.values) for emb in resp.embeddings]

            vectors = await retry_with_backoff(
                lambda: asyncio.to_thread(_sync_embed),
                max_retries=2,
                timeout_sec=25.0,
            )
            return vectors
        except Exception:
            return None


def _extract_json_text(text: str) -> str:
    """Strip optional markdown code fences or surrounding prose around a JSON object."""
    cleaned = text.strip()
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
