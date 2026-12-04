"""OpenTelemetry tracing and BYOK secret-scrubbing utilities."""

from __future__ import annotations

import logging
import re
from contextlib import contextmanager
from typing import Any, Iterator

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import ConsoleSpanExporter, SimpleSpanProcessor

from app.config import get_settings

_SECRET_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"AQ\.[0-9A-Za-z\-_]{20,}"),
    re.compile(r"gsk_[0-9A-Za-z]{20,}"),
    re.compile(r"sk-[0-9A-Za-z\-_]{16,}"),
    re.compile(r"ABSK[0-9A-Za-z\-_=]{16,}"),
    re.compile(r"(?i)bearer\s+[0-9A-Za-z\-_.]{12,}"),
    re.compile(r"(?i)(api[_-]?key|x-gemini-key|x-groq-key|x-openai-compat-key|authorization)\s*[:=]\s*\S+"),
]

_TRACER_INITIALIZED = False


def scrub_secrets(value: Any) -> str:
    """Redact API keys and auth tokens before logging or storing spans."""
    text = str(value) if value is not None else ""
    for pattern in _SECRET_PATTERNS:
        text = pattern.sub("[REDACTED]", text)
    return text


class SecretScrubbingFilter(logging.Filter):
    """Logging filter that scrubs BYOK keys from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = scrub_secrets(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(scrub_secrets(arg) for arg in record.args)
            elif isinstance(record.args, dict):
                record.args = {k: scrub_secrets(v) for k, v in record.args.items()}
        return True


def setup_telemetry() -> trace.Tracer:
    """Initialize OpenTelemetry tracer provider once per process."""
    global _TRACER_INITIALIZED
    settings = get_settings()
    if not _TRACER_INITIALIZED:
        resource = Resource.create({"service.name": settings.otel_service_name})
        provider = TracerProvider(resource=resource)
        if settings.otel_export_console:
            provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter()))
        trace.set_tracer_provider(provider)
        logging.getLogger().addFilter(SecretScrubbingFilter())
        _TRACER_INITIALIZED = True
    return trace.get_tracer("market_mirror.agents")


def get_tracer() -> trace.Tracer:
    """Return configured OpenTelemetry tracer."""
    return setup_telemetry()


def current_trace_id() -> str:
    """Return hex trace_id of active span, or empty string if none."""
    span = trace.get_current_span()
    ctx = span.get_span_context() if span else None
    if ctx and ctx.is_valid:
        return format(ctx.trace_id, "032x")
    return ""


@contextmanager
def traced_span(name: str, attributes: dict[str, Any] | None = None) -> Iterator[trace.Span]:
    """Start an OTel span with secret-scrubbed string attributes."""
    tracer = get_tracer()
    with tracer.start_as_current_span(name) as span:
        if attributes:
            for key, val in attributes.items():
                if isinstance(val, (bool, int, float)):
                    span.set_attribute(key, val)
                else:
                    span.set_attribute(key, scrub_secrets(val)[:500])
        yield span
