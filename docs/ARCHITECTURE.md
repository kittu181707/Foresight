# Market Mirror architecture

The Vercel frontend uses FastAPI for every analysis. Symbol suggestions are a separate read-only lookup and never generate a report.

```mermaid
flowchart TB
    UI[React on Vercel] -->|Wake-up probe, POST, SSE| API[FastAPI on Render]
    API --> OR[Orchestrator]
    subgraph Agents[Agent layer]
        R[Researcher] --> P[Blind Persona Architect]
        P --> C[Customer Panel]
        P --> I[Investor Panel]
        C --> S[Skeptic]
        I --> S
        S --> A[Deterministic Analyst]
        A --> T[Strategist]
        T -->|Revised strategy, same personas| C
        T -->|Revised strategy, same personas| I
        A --> Q[Confirmation Pass]
    end
    subgraph Tools[Tool layer]
        M[Market prices and company data: yfinance]
        N[News and public context: DuckDuckGo]
        D[Scores, themes and paired bootstrap: Python]
    end
    subgraph Models[Model layer]
        G[Gemini primary]
        QG[Groq optional fallback]
        G -->|Only if Gemini fails or is unavailable| QG
    end
    OR --> R
    R --> M
    R --> N
    A --> D
    R & P & C & I & S & T & Q --> G
    OR --> DB[(SQLite: reactions, reports, trace)]
    DB --> API
```

- **Agents:** The Strategist proposes testable revisions under the user's guardrail, the Skeptic audits panel reactions and may request targeted retries, and the confirmation pass retests the selected revision and the original on the same personas. The Analyst computes the scores rather than asking a model to calculate them.
- **Tools:** The Researcher retrieves prices, company metrics, and public context. News failures fall back to available financial data and supplied context, with a recorded warning. The Analyst falls back to TF-IDF if embeddings are unavailable.
- **Models:** Each structured call starts with Gemini if its key and circuit are available. Groq is tried only as a fallback or when Gemini is not configured. A provider is never used without a key. GitHub Models was tested and excluded because it did not return a completion; [GitHub has retired the service](https://docs.github.com/en/github-models/prototyping-with-ai-models#rate-limits).

## Evidence and failures

The paired interval resamples shared **synthetic** responses, not real markets. A baseline compared to itself or a comparison without shared reactions gets no interval. Only the selected revision is eligible for a repeat check. Each revision's Evidence Trail links to an observed reaction only if the Strategist cites a valid ID. Agent Trace shows recorded tool and agent events. Pilot plans are labeled hypotheses; their thresholds are proposed test rules, not findings.

Three consecutive failed structured calls open a provider's process-local circuit for 60 seconds. One probe is allowed after cooldown. If all configured providers report quota or are cooling down because of quota, the run fails and opens **Backend & Keys**, without retrying quota failures. SQLite, the active run cap, and circuit state are single-worker; the free Render disk is ephemeral. See the [deployment guide](../backend/docs/DEPLOYMENT.md) for cutover and health monitoring.
