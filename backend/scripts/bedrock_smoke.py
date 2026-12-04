"""Verify the configured Bedrock models directly, with no provider fallback."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from time import perf_counter
from typing import Literal

from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.providers.llm import LLMRouter
from app.providers.rate_limiter import classify_llm_error


class ProbeResponse(BaseModel):
    status: Literal["ok"]


class BedrockOnlyRouter(LLMRouter):
    def available_providers(self, preferred: str | None = None) -> list[str]:
        return ["bedrock"]


async def main() -> int:
    settings = get_settings()
    if not settings.aws_bearer_token_bedrock.strip():
        print("Bedrock smoke not run: AWS_BEARER_TOKEN_BEDROCK is not configured.", file=sys.stderr)
        return 2

    router = BedrockOnlyRouter()
    failed = False
    for tier in ("standard", "fast"):
        started = perf_counter()
        try:
            result = await router.generate_structured(
                system_prompt="Return exactly the requested status JSON.",
                user_prompt='Return {"status":"ok"}.',
                response_model=ProbeResponse,
                task_tier=tier,
                temperature=0,
            )
        except Exception as exc:
            failed = True
            print(json.dumps({"provider": "bedrock", "tier": tier, "status": "failed", "failure_class": classify_llm_error(exc)}))
        else:
            print(json.dumps({"provider": result.provider, "tier": tier, "model": result.model, "status": "passed",
                              "seconds": round(perf_counter() - started, 2), "tokens": result.tokens_used}))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
