# Market Mirror architecture

All analyses go through FastAPI. The Vercel deployment serves the React UI and can serve real TradingView/Yahoo symbol search; it never calculates a verdict or simulates persona reactions.

```mermaid
flowchart LR
    UI[React on Vercel] -->|Wake-up probe, then POST /api/runs| API[FastAPI on Render]
    API --> O[Orchestrator]
    O --> R[Researcher: market data and sources]
    R --> P[Blind Persona Architect]
    P --> C[Customer Panel]
    P --> I[Investor Panel]
    C --> S[Skeptic: audit and targeted retry]
    I --> S
    S --> A[Deterministic Analyst]
    A --> T[Strategist: objections and revisions]
    T -->|Same personas| C
    T -->|Same personas| I
    A -->|Selected revision and original| Q[Confirmation pass]
    Q --> D[Decision brief, evidence trail, suggested pilot]
    R & P & C & I & S & T & Q --> L[Model router]
    L --> B[Bedrock primary]
    L -. fallback .-> G[Gemini]
    O --> DB[(SQLite: scores, reactions and trace)]
    DB --> D
    O -->|Actual SSE events| UI
    D -->|Comparison JSON and Markdown| UI
```

## Data contracts and evidence

- `POST /api/runs` starts a bounded job; `/api/runs/{id}/stream` delivers actual execution events, not timers standing in for agent progress. The UI waits for FastAPI to wake before creating a run.
- Baseline and revised options use the same persona pool. The paired bootstrap resamples shared synthetic responses. A baseline compared to itself, or a comparison with no shared responses, has no reported interval. The second-pass lift is measured independently of the first pass; combining first- and second-pass scores cannot rescue a failed repeat.
- Each evaluated revision stores its source strategy and, only when the Strategist cites an observed reaction ID, the corresponding synthetic objection verbatim. Only the selected revision is eligible for the repeat check against the original. Other revisions are labeled **Not repeated**. Invalid or absent objection IDs remain unlinked.
- Pilot plans are deterministic suggestions grounded in saved segment scores and reactions. The cohort, metrics, and stop threshold are proposed experimental choices; none represents a real pilot or a forecast.
- Agent Trace uses saved tool/agent outputs and SSE events. A step without an event is unrecorded; an omitted audit, unverified constraint, or absent repeat never appears as a passed check.

## Operational model

The Render blueprint starts one worker with a Bedrock primary and Gemini fallback. Three consecutive failed structured calls to a provider open its process-local circuit for 60 seconds. A single probe is allowed after cooldown. BYOK callers have their own per-run circuit state. Retries, fallback, concurrency limits, and budgets are separate from reliability checks. Optional embeddings can fall back to TF-IDF.

SQLite uses WAL; the free Render service's disk is ephemeral. Session IDs scope the history list and are not user authentication. Run URLs use unguessable IDs and should be treated as shareable links. See [deployment](../backend/docs/DEPLOYMENT.md) for the public smoke gate, CORS, and the health-only 10-minute monitor.
