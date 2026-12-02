# Market Mirror Backend — Deployment & Proxy Guide

## 1. Running Uvicorn Behind a Reverse Proxy (Render / Fly.io / Railway / Nginx)

Start the server with `--proxy-headers` and **`--workers 1`** (the per-IP rate limiter `_IP_RUN_TIMESTAMPS` and `_ACTIVE_TASKS` concurrency cap are stored in-process):

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --workers 1
```

## 2. How `X-Forwarded-For` and `TRUSTED_PROXY_HOPS` Work

Never trust the leftmost entry in `X-Forwarded-For`—any client can forge an arbitrary header like `X-Forwarded-For: 1.2.3.4` to bypass IP rate limits.

When `TRUST_PROXY_HEADERS=true`, `get_client_ip()` reads **`parts[-TRUSTED_PROXY_HOPS]`** from the **right** of the `X-Forwarded-For` list (falling back to `request.client.host` if fewer than `TRUSTED_PROXY_HOPS` entries exist):

| Platform | Typical `X-Forwarded-For` appended structure | Recommended `TRUSTED_PROXY_HOPS` |
|---|---|---|
| **Render** | `<client-supplied>, <real-client-ip>` (1 platform proxy appends real IP at right) | `1` |
| **Fly.io** | `<client-supplied>, <real-client-ip>` (Fly edge proxy appends real IP at right) | `1` |
| **Vercel / Cloudflare -> Origin Proxy** | `<client-supplied>, <real-client-ip>, <cdn-ip>` (2 trusted hops) | `2` |
| **Local dev (no proxy)** | Do not trust headers (`TRUST_PROXY_HEADERS=false`) | `1` (unused) |

## 3. Security & BYOK Keys

- User-supplied `X-Gemini-Key` and `X-Groq-Key` headers are held **in memory only** for the duration of the run, scrubbed by `telemetry.scrub_secrets`, and never written to SQLite or OpenTelemetry spans.
- Higher BYOK hourly limits apply **only** when usable keys for **both** Gemini and Groq are supplied.
- Serve behind HTTPS in production so BYOK headers are encrypted in transit.
