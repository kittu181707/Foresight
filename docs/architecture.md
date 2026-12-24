# Architecture and local walkthrough

A lower price can attract more buyers while leaving a business unable to cover costs. Foresight helps a team check the arithmetic first, identify the assumptions behind a proposed change and decide which question to put to real customers.

## Architecture

```mermaid
flowchart TD
    UI[Next.js decision workspace] --> API[FastAPI]
    UI --> Layout[OpenUI Lang layout route]
    Layout --> API
    API --> Models[OpenRouter, compatible API or Bedrock]
    API --> DB[(SQLite or PostgreSQL)]
    API --> Math[Decimal comparisons and price search]
    API --> Market[Matched market worker]
    API --> Lab[Research and scenario worker]
    Market --> Models
    Lab --> Models
    Lab --> Sources[Approved public data providers]
    API --> Checks[Frozen predictions and observed counts]
    Survey[Blind survey] --> Checks
    Analytics[GA4, PostHog or aggregate CSV] --> Checks
    Checks --> Gaps[Observed rates and conditional error analysis]
    Market --> Quality[Repeatability and profile sensitivity]
    Quality --> PDF[Browser PDF export]
    Gaps --> PDF
```

| Decision | Source of truth | How to challenge it |
| --- | --- | --- |
| Can the economics work? | Confirmed inputs and decimal calculations | Change unit cost, sales or capacity and inspect the threshold. |
| Who might switch? | Saved profile and isolated choices | Inspect both responses and the passages behind them. Repeat the trial. |
| What if a competitor responds? | The chosen pricing rule, customer states and prior peer exposures | Compare the control with each mechanism individually and together. |
| What supports the market claim? | Dated excerpts and provider links | Open the original listing or page. Check currency, billing period and geography. |
| Did customers agree? | A frozen protocol, independent survey answers and separately imported behavior | Check assignment counts, missing responses, uncertainty and sample selection. |

## Local walkthrough

Follow the [setup instructions](../README.md). Configure the provider on the API server using the [provider guide](providers.md). A new browser workspace starts empty. No test project, price, customer profile or answer is included at startup. The hosted workspace is [https://foresight-smoky.vercel.app](https://foresight-smoky.vercel.app).

The default path is company name, public profile, decision, optional prices, then a 100-persona matched run. After the run, the six-tab report opens on Company Intel. Review, approval and the pricing calculator stay in the advanced workspace.

1. Create a decision. Import a public URL or a text brief, inspect the passage and confirm the offer. Use an unfamiliar product to check that the result follows the supplied material.
2. Enter a currency, baseline sales, costs and capacities. Duplicate an offer, change a single price and save. Ask how many sales the new price needs. Compare OpenUI and the full table.
3. Choose a saved version and define a hypothetical audience. Review the maximum calls, run and inspect one shopper's decisions. Increase the alternative’s cost under sensitivity analysis until capacity becomes binding. The original trial stays available.
4. Freeze the prediction before testing it. Use separate browser profiles for the organizer and participants. On localhost, a second device cannot use the invitation. In a demo, label automated responses as test data and keep them separate from genuine feedback.
5. In Market lab, select public sources and an existing trial. Review and approve a second round with a competitor and peer exposure. Check which sources actually responded. Inspect the control, scenario results and the prices evaluated by the search.
6. Return to Validation and export the decision brief. State what remains unknown and which independent observation would change the decision. Delete the temporary project when finished.

## Verification scope

The automated test suites use isolated examples and controlled model failures. They exercise arithmetic, ownership, interrupted jobs, blind response handling, citations, sensitivity and rendering. Browser checks use new browser contexts. The initial local review exercised public provider requests and browser downloads. It predates the expanded market analysis and redesigned workspace. Local inference can take minutes. A failed provider remains a visible gap. Do not treat a passing software test or a small synthetic trial as evidence of demand.

## Hosted deployment

The Vercel project `foresight` serves Next.js from `apps/web`. Set `FORESIGHT_API` to the HTTPS origin of the Render service before building and at runtime. Deploy from that directory with `vercel deploy --prod` after checking the project link. The older MarketMirror project uses a different build configuration.

The Render service runs one worker from `apps/api` with `.venv/bin/python serve.py`. Build with `uv sync --frozen --no-dev --python 3.12`. Configure a Render secret file named `foresight.json` with JSON string fields `DATABASE_URL` and one model credential: `OPENROUTER_API_KEY`, compatible endpoint fields `FORESIGHT_CHAT_URL` and `FORESIGHT_CHAT_KEY`, or AWS credentials. Set `FORESIGHT_PROVIDER=bedrock` only after Bedrock invocation works. Keep this file outside the repository. Rotate credentials by updating the secret file and redeploying the API.

A secure workspace cookie separates browser profiles. Anyone can open the workspace and run studies directly. Public survey links use separate invitation tokens. The free API can sleep and the free PostgreSQL database expires. Back up or migrate data before the expiry shown in Render.
