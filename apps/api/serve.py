"""Run a single queue worker with Render secret files."""

import json
import os
from pathlib import Path

import uvicorn


def start():
    config = json.loads(Path("/etc/secrets/foresight.json").read_text(encoding="utf-8-sig"))
    for name in ("DATABASE_URL", "OPENROUTER_API_KEY"):
        if not config.get(name):
            raise RuntimeError(f"Missing server setting: {name}")
        os.environ[name] = config[name]
    if config.get("FORESIGHT_ACCESS_CODE"):
        os.environ["FORESIGHT_ACCESS_CODE"] = config["FORESIGHT_ACCESS_CODE"]
    os.environ.update(SECURE_COOKIES="1", FORESIGHT_PROVIDER="openrouter")
    uvicorn.run(
        "foresight.main:app",
        host="0.0.0.0",
        port=int(os.environ["PORT"]),
        workers=1,
        access_log=False,
    )


if __name__ == "__main__":
    start()
