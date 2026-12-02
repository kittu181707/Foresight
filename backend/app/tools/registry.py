"""Tool registry that executes agent tools with OpenTelemetry spans and audit logging."""

from __future__ import annotations

import time
import uuid
from typing import Any, Awaitable, Callable

from app.schemas import AgentStepRecord
from app.telemetry import current_trace_id, scrub_secrets, traced_span

ToolFunc = Callable[..., Awaitable[Any]] | Callable[..., Any]


class ToolRegistry:
    """Central registry for logged, traced tool execution."""

    def __init__(self) -> None:
        self._tools: dict[str, ToolFunc] = {}

    def register(self, name: str, fn: ToolFunc) -> None:
        self._tools[name] = fn

    def list_tools(self) -> list[str]:
        return sorted(self._tools.keys())

    async def call(
        self,
        *,
        run_id: str,
        round_num: int,
        agent_name: str,
        tool_name: str,
        kwargs: dict[str, Any],
        emit_event: Callable[[str, dict[str, Any]], Awaitable[None]] | None = None,
        persist_step: Callable[[AgentStepRecord], Awaitable[None]] | None = None,
    ) -> Any:
        if tool_name not in self._tools:
            raise KeyError(f"Unknown tool: {tool_name}")

        fn = self._tools[tool_name]
        input_summary = scrub_secrets(str(kwargs))[:280]
        if emit_event:
            await emit_event(
                "tool_call",
                {
                    "agent": agent_name,
                    "tool": tool_name,
                    "round": round_num,
                    "input": input_summary,
                },
            )

        t0 = time.perf_counter()
        with traced_span(
            f"tool.{tool_name}",
            {"run.id": run_id, "agent.name": agent_name, "tool.name": tool_name},
        ):
            res = fn(**kwargs)
            if hasattr(res, "__await__"):
                res = await res
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            trace_id = current_trace_id()

        output_summary = scrub_secrets(_summarize_output(res))[:320]
        step = AgentStepRecord(
            id=str(uuid.uuid4()),
            run_id=run_id,
            round_num=round_num,
            agent_name=agent_name,
            tool_name=tool_name,
            input_summary=input_summary,
            output_summary=output_summary,
            latency_ms=latency_ms,
            trace_id=trace_id,
        )
        if persist_step:
            await persist_step(step)
        if emit_event:
            await emit_event(
                "tool_result",
                {
                    "agent": agent_name,
                    "tool": tool_name,
                    "round": round_num,
                    "latency_ms": latency_ms,
                    "output": output_summary,
                    "trace_id": trace_id,
                },
            )
        return res


def _summarize_output(res: Any) -> str:
    if isinstance(res, list):
        return f"list(len={len(res)})"
    if hasattr(res, "model_dump"):
        data = res.model_dump()
        keys = list(data.keys())[:6]
        return f"{type(res).__name__}(keys={keys})"
    return str(res)
