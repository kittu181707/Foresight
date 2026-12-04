# Market Mirror Backend — Deployment & Proxy Guide

## 1. Render and Vercel cutover

1. In Render, create a Blueprint from the tested release branch using [`render.yaml`](../../render.yaml). Supply `GEMINI_API_KEY` as a secret. `GROQ_API_KEY` is optional. Use free-tier accounts without billing enabled. `PRIMARY_PROVIDER=gemini` and `FALLBACK_PROVIDER=groq`; no third provider is enabled. `CORS_ORIGINS` must contain the exact production Vercel origin. Add a preview origin explicitly if needed.
2. Verify the new service's `GET /api/health` returns `{ "status": "ok", "service": "market-mirror", ... }`. This checks process liveness, not model credentials. With a verified free-tier key, run `python scripts/smoke_live.py --provider gemini` from `backend/` and inspect the provider in its report. Run a hosted smoke separately before claiming deployment readiness.
3. Set `VITE_API_BASE_URL` in Vercel Production to the Render service's **HTTPS origin**, with no `/api` suffix. Redeploy the frontend so Vite includes the value in the build. Confirm the public browser creates a `POST /api/runs`, receives SSE from Render, then opens Comparison, Evidence Trail, Agent Trace, and the Pilot Plan. Download Markdown and verify it agrees with the recorded verdict. Do not cut over the frontend before the backend works.
4. Add an HTTP GET job in [cron-job.org](https://cron-job.org/) for **`https://<your-render-service>.onrender.com/api/health`** every **10 minutes** (UTC minute `0,10,20,30,40,50`, all hours/days). No credentials or POST payload are needed. Confirm a real HTTP `200` in the job history. The monitor is an external account setting, not provisioned by `render.yaml`; it pings liveness only and never launches a simulation.

### Running Uvicorn behind the proxy

Start the server with `--proxy-headers` and **`--workers 1`** (the per-IP rate limiter `_IP_RUN_TIMESTAMPS` and `_ACTIVE_TASKS` concurrency cap are stored in-process):

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --workers 1
```

### Render Free-Tier & SQLite Persistence Notes
- **Cold Start:** On Render's free web-service tier, inactive services spin down after ~15 minutes of idleness and take ~30–50 seconds to wake on the next request.
- **Ephemeral Disk:** Render free-tier containers use an ephemeral filesystem—runtime SQLite runs stored on local disk are cleared on container restarts or redeploys unless backed by a persistent volume. On initialization, [`app/db.py`](../app/db.py) enables `PRAGMA journal_mode=WAL;` and starts with a clean empty database.
- **Uptime Health Probe:** `GET` and `HEAD` `/api/health` return `200 OK` without touching external APIs. The UI shows **Waking up the analysis server** during the bounded readiness wait even if the optional keep-warm monitor is absent.
- **Strict CORS:** Set `CORS_ORIGINS` to explicit origins (e.g., `https://market-mirror-ai.vercel.app,http://localhost:5173`). Wildcard `*` is stripped by default.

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
