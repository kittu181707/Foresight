# Market Mirror — Backend

FastAPI + async multi-agent closed-loop engine for simulating **Main Street (Customers)** and **Wall Street (Investors)** reactions to pricing and strategy decisions.

> **Disclaimer:** Outputs are synthetic behavioral simulations, not survey measurements or investment advice.

## Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

## Running Tests (Offline / Zero Token Burn)

```bash
pytest tests/ -v
```

## Running the Live Smoke Test (`ANT` / Anthropic)

For Gemini, set `GEMINI_DEV_API_KEY` from a **different Google Cloud project** than production. `GROQ_API_KEY` enables optional fallback and is the only key required with `--provider groq`. The script forces development mode. It runs a live dual-lens simulation for the hypothetical `ANT` case and saves reports under `evals/results/` (gitignored) and `evals/reports/`:

```bash
# Windows PowerShell
.\.venv\Scripts\python.exe scripts/smoke_live.py

# macOS / Linux
python scripts/smoke_live.py
```

The script exits non-zero if the simulation fails and prints wall-clock time, provider call/token usage, 429/failover counts, variant coverage, Skeptic audit outcomes, confirmation status, paired delta + 95% CI, constraint status, and final verdict. For a no-network request breakdown, see [Gemini pacing and quotas](docs/DEPLOYMENT.md#gemini-pacing-and-quotas).

## Documentation & Deployment

- [SSE Events Contract](docs/SSE_EVENTS.md)
- [Scoring & Validation Methodology](docs/METHODOLOGY.md)
- [Deployment & Proxy Header Guide](docs/DEPLOYMENT.md)
