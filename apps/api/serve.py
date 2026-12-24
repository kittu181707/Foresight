"""Run a single queue worker with Render secret files."""

import json
import os
from pathlib import Path

import uvicorn


def start():
    config = json.loads(Path("/etc/secrets/foresight.json").read_text(encoding="utf-8-sig"))
    if not config.get("DATABASE_URL"):
        raise RuntimeError("Missing server setting: DATABASE_URL")
    os.environ["DATABASE_URL"] = config["DATABASE_URL"]
    for name in (
        "OPENROUTER_API_KEY",
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "AWS_SESSION_TOKEN",
        "AWS_REGION",
        "FORESIGHT_PROVIDER",
        "FORESIGHT_CHAT_URL",
        "FORESIGHT_CHAT_KEY",
        "FORESIGHT_CHAT_MODEL",
        "FORESIGHT_EMBED_URL",
        "FORESIGHT_EMBED_MODEL",
        "FORESIGHT_MARKET_MODEL",
        "FORESIGHT_ANALYSIS_MODEL",
        "FORESIGHT_CONCURRENCY",
        "FORESIGHT_REQUESTS_PER_MINUTE",
        "FORESIGHT_BATCH_PROFILES",
        "FORESIGHT_MAX_CALLS",
    ):
        if config.get(name):
            os.environ[name] = config[name]
    if not (
        os.environ.get("OPENROUTER_API_KEY")
        or (os.environ.get("AWS_ACCESS_KEY_ID") and os.environ.get("AWS_SECRET_ACCESS_KEY"))
        or (os.environ.get("FORESIGHT_CHAT_KEY") and os.environ.get("FORESIGHT_CHAT_URL"))
    ):
        raise RuntimeError(
            "Missing server setting: OPENROUTER_API_KEY, AWS credentials or FORESIGHT_CHAT_KEY"
        )
    if config.get("FORESIGHT_ACCESS_CODE"):
        os.environ["FORESIGHT_ACCESS_CODE"] = config["FORESIGHT_ACCESS_CODE"]
    os.environ["SECURE_COOKIES"] = "1"
    os.environ.setdefault(
        "FORESIGHT_PROVIDER",
        "openrouter"
        if os.environ.get("OPENROUTER_API_KEY")
        else "compatible"
        if os.environ.get("FORESIGHT_CHAT_KEY")
        else "bedrock",
    )
    uvicorn.run(
        "foresight.main:app",
        host="0.0.0.0",
        port=int(os.environ["PORT"]),
        workers=1,
        access_log=False,
    )


if __name__ == "__main__":
    start()
