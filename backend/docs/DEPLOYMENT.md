# Market Mirror Backend — Deployment & Proxy Guide

## 1. Render and Vercel cutover

1. In Render, create a Blueprint from the tested release branch using [`render.yaml`](../../render.yaml). Ensure `APP_ENVIRONMENT=production` and set `GEMINI_API_KEY` as a Render-only secret; `GROQ_API_KEY` is optional. Use free-tier accounts without billing enabled. `PRIMARY_PROVIDER=gemini` and `FALLBACK_PROVIDER=groq`; no third provider is enabled. `CORS_ORIGINS` must contain the exact production Vercel origin. Add a preview origin explicitly if needed.
2. Verify `GET /api/health` returns `{ "status": "ok", "service": "market-mirror", ... }`. This tests liveness without using the production key. For development runs, use `GEMINI_DEV_API_KEY` from a **separate Google Cloud project**, never a second key from the same project. Run `python scripts/smoke_live.py --provider gemini` from `backend/` with the development key. Automated tests use no live key.
3. Set `VITE_API_BASE_URL` in Vercel Production to the Render service's **HTTPS origin**, with no `/api` suffix. Redeploy the frontend so Vite includes the value in the build. For hosted model verification, supply the development-project Gemini key through **Backend & Keys**. Confirm the browser creates `POST /api/runs`, receives SSE from Render, then opens Comparison, Evidence Trail, Agent Trace, and the Pilot Plan. Download Markdown and verify it agrees with the recorded verdict.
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

### Gemini pacing and quotas

- **Google free-tier RPM, input TPM and RPD:** Google's [rate-limit docs](https://ai.google.dev/gemini-api/docs/rate-limits#current-rate-limits) do not publish a universal interactive quota for [`gemini-3.5-flash-lite`](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite). Check all three active numbers for the specific project in [Google AI Studio](https://aistudio.google.com/rate-limit). Quotas are shared per project, not per key; the daily counter resets at midnight Pacific time.
- **App defaults:** `GEMINI_RPM_LIMIT=8` (down from 12), a **one-token burst** (one request start every **7.5 seconds**), and `GEMINI_MAX_IN_FLIGHT=3`. Pacing and concurrency are shared by every Gemini request in a single worker, including retries and optional embeddings. Set the RPM cap below the active AI Studio value for your project; lower it if the project has fewer than nine RPM. At 8 RPM, 18 Gemini starts span at least 127.5 seconds, before allowing for extra calls or gaps between stages.
- **Retries:** Per-minute 429s use Google's `RetryInfo.retryDelay` plus 50–500 ms jitter, for at most three retries. Without `RetryInfo`, they use 1/2/4-second backoff plus jitter. HTTP 500/503 retries wait 1, 2 and 4 seconds. Both obey the run deadline; the app never shortens Google's advertised wait. A 429 without a period is not assumed to be daily or retried as a minute-limit error. Only explicit per-day violations can produce the daily-quota message after configured fallback options are exhausted.
- **Calls in a full offline run:** Researcher **1**; Persona Architect **1**; Round 0 evaluation **3**; Strategist **1**; Round 1 candidate evaluations **6**; confirmation **6**. Total: **18 structured request attempts** for the 16-persona, two-round test, with no HTTP requests or embedding calls. Live counts vary with cache hits, audit retries, constraints and selected variants. `budget_summary.request_attempts_by_stage` records provider attempts (including retries) separately from successful provider calls.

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
