"""Dynamic Budget Manager for tracking LLM calls, tokens, and hard time cutoffs."""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from app.config import get_settings


class BudgetExceeded(RuntimeError):
    """Raised when call, token, or wall-clock time budget is exhausted."""


@dataclass
class BudgetManager:
    """Tracks run call/token/time budget and steps down models under pressure."""

    max_calls: int = 48
    max_tokens: int = 220_000
    max_duration_sec: float = 210.0
    calls_used: int = 0
    tokens_used: int = 0
    started_at: float = field(default_factory=time.monotonic)
    downgraded_events: list[str] = field(default_factory=list)
    models_used: list[str] = field(default_factory=list)
    partial: bool = False

    @property
    def elapsed_sec(self) -> float:
        return time.monotonic() - self.started_at

    @property
    def remaining_calls(self) -> int:
        return max(0, self.max_calls - self.calls_used)

    @property
    def remaining_seconds(self) -> float:
        return max(0.0, self.max_duration_sec - self.elapsed_sec)

    @property
    def pressure_ratio(self) -> float:
        """Highest utilization ratio across calls, tokens, and elapsed time."""
        call_ratio = self.calls_used / max(self.max_calls, 1)
        token_ratio = self.tokens_used / max(self.max_tokens, 1)
        time_ratio = self.elapsed_sec / max(self.max_duration_sec, 1.0)
        return max(call_ratio, token_ratio, time_ratio)

    def has_budget(self, min_calls: int = 1, min_seconds: float = 5.0) -> bool:
        return (
            self.remaining_calls >= min_calls
            and self.tokens_used < self.max_tokens
            and self.remaining_seconds >= min_seconds
        )

    def select_model(self, provider: str, task_tier: str = "standard") -> str:
        """Choose primary or fast/light model depending on task and budget pressure."""
        settings = get_settings()
        under_pressure = self.pressure_ratio >= 0.65

        if provider == "bedrock":
            if task_tier == "fast" or under_pressure:
                if under_pressure and task_tier != "fast":
                    self.downgraded_events.append(f"Stepped down Bedrock -> {settings.bedrock_fast_model}")
                return settings.bedrock_fast_model
            return settings.bedrock_primary_model

        if provider == "gemini":
            if task_tier == "fast" or under_pressure:
                if under_pressure and task_tier != "fast":
                    self.downgraded_events.append(f"Stepped down Gemini -> {settings.gemini_fast_model}")
                return settings.gemini_fast_model
            return settings.gemini_primary_model

        if provider == "groq":
            if task_tier == "fast" or under_pressure:
                if under_pressure and task_tier != "fast":
                    self.downgraded_events.append(f"Stepped down Groq -> {settings.groq_fast_model}")
                return settings.groq_fast_model
            return settings.groq_primary_model

        if provider == "compat":
            if task_tier == "fast" or under_pressure:
                if under_pressure and task_tier != "fast":
                    self.downgraded_events.append(f"Stepped down Compat -> {settings.openai_compat_fast_model}")
                return settings.openai_compat_fast_model
            return settings.openai_compat_primary_model

        return settings.gemini_fast_model

    def record(self, tokens: int = 0, model: str | None = None) -> None:
        self.calls_used += 1
        self.tokens_used += max(0, int(tokens))
        if model and model not in self.models_used:
            self.models_used.append(model)

    def summary(self) -> dict[str, object]:
        return {
            "calls_used": self.calls_used,
            "max_calls": self.max_calls,
            "tokens_used": self.tokens_used,
            "max_tokens": self.max_tokens,
            "elapsed_sec": round(self.elapsed_sec, 2),
            "remaining_sec": round(self.remaining_seconds, 2),
            "pressure_ratio": round(self.pressure_ratio, 3),
            "partial": self.partial,
            "downgrades": self.downgraded_events[-5:],
            "models_used": list(self.models_used),
        }
