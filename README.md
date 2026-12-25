<div align="center">
  <img src="docs/assets/foresight-mark.svg" alt="Foresight mark" width="76" />

  # Foresight

  **Explore a business decision before taking it to market.**

  A research workspace for comparing offers with matched synthetic audiences, inspecting the evidence behind reactions, and planning a real customer test.

  [Live workspace](https://foresight-smoky.vercel.app) · [How it works](docs/workflow.md) · [Architecture](docs/architecture.md)

  **Slay Hacks** · **Adaption** · **OpenUI Lang** · **FastAPI** · **Next.js**
</div>

---

## The problem

A team considering a price increase, a new plan or a product change needs to know who might respond differently and whether the economics can work. Research notes, spreadsheets and customer feedback often live in separate places. A plausible AI answer alone cannot tell the team whether a decision is worth testing.

## The solution

Foresight brings the decision, evidence and experiment into one workspace.

1. **Research the offer.** Start with a company or a brief, inspect source excerpts and confirm the baseline. Missing facts stay unknown.
2. **Compare the alternatives.** Describe the change and optionally enter prices, costs and capacity. Deterministic calculations show the financial thresholds.
3. **Run a matched market.** The same synthetic profiles consider each offer separately. Repeat trials and inspect individual choices and objections.
4. **Explore the result.** Review segment behavior, market indicators, diagnostic reports and a strategic playbook. Use OpenUI Lang to assemble supported views of the calculated results.
5. **Challenge the recommendation.** Test hypothetical competitor and peer responses, revise a losing offer, or freeze the prediction for a blind survey or observed-outcome comparison.

Synthetic choices are hypotheses. They do not establish real demand, conversion or causality.

---

## Live application and walkthrough

**[Open Foresight](https://foresight-smoky.vercel.app)**

<div align="center">
  <a href="https://foresight-smoky.vercel.app">
    <img src="docs/assets/home.webp" alt="Foresight dashboard with company research and workflow controls" width="900" />
  </a>
  <br />
  <em>Start a company research project from the dashboard.</em>
</div>

### A decision in five steps

1. Enter a company name and select **Build profile**.
2. Inspect the public profile and describe the proposed change. Add prices when the decision depends on them.
3. Review the audience assumptions and model workload, then run the simulation.
4. Explore **Company Intel**, **Market Landscape**, **Focus Group**, **Simulation Results**, **Deep Analysis** and **Strategic Playbook**.
5. If the playbook suggests a pivot, re-simulate revised terms with the same audience. Use the validation workflow to compare a frozen prediction with independent responses or observed counts.

<div align="center">
  <img src="docs/assets/pulse.webp" alt="Simulation results for a hypothetical Spotify offer showing synthetic sentiment and archetype breakdowns" width="900" />
  <br />
  <em>Example report from a 50-profile hypothetical Spotify study. The figures describe simulated reactions.</em>
</div>

The hosted API may take a little time to wake after inactivity. Projects are associated with the browser workspace.

---

## What makes the workflow distinctive

| Judging criterion | What to look for |
| --- | --- |
| **Innovation & Creativity** | Matched offers, financial feasibility and independent validation share one decision record. Competitor and peer scenarios expose assumptions that could change the recommendation. |
| **Technical Execution & Complexity** | Isolated model decisions, bounded workloads, deterministic metrics, source-linked evidence and persisted studies connect the AI workflow to reproducible calculations. |
| **Design & User Experience** | The company-first flow opens a six-tab report. Individual responses, manual tables and question-driven OpenUI views let users move between summary and detail. |
| **Presentation & Impact** | Follow one proposal from a source-backed baseline to a decision and a specific real-world test. Inspect the assumptions before acting. |

## System architecture

```mermaid
flowchart TD
    U[Product team] --> W[Next.js workspace]
    W --> A[FastAPI]
    A --> S[Public evidence and reviewed inputs]
    A --> J[Persisted simulation worker]
    J --> M[Adaption or configured model provider]
    J --> C[Matched choices and deterministic analytics]
    C --> R[Diagnostics and strategic playbook]
    A --> D[(SQLite or PostgreSQL)]
    C --> D
    R --> W
    W --> O[OpenUI Lang views]
    O --> C
    V[Blind survey or observed counts] --> A
```

### Model roles and calculation layers

| Component | Responsibility |
| --- | --- |
| Research and discovery | Propose a company profile from available public excerpts for user review. |
| Audience design | Propose behavioral groups and generate synthetic profiles independently of the tested change. |
| Market worker | Collect isolated choices for matched offers and repeated trials within the approved workload. |
| Analytics | Compute indicators from recorded choices, check coverage and group objections using embeddings or wording overlap when available. |
| Diagnostic and advisor | Interpret the computed results, surface trade-offs and propose a next step or revised terms. |
| OpenUI views | Select supported visual panels for a question and render the same calculation results available in tables. |
| Reality check | Freeze the prediction and compare it with blind survey responses or separately imported observed events. |

### Key design decisions

- **Keep evidence visible.** Public excerpts can support a claim, but users must confirm relevance, dates and units. National statistics do not establish a company's customer mix.
- **Match the audience.** Each offer is evaluated with the same profiles, so changes can be inspected at the individual level. Repeated choices are correlated.
- **Calculate before interpreting.** Metrics and financial thresholds come from recorded inputs and choices. Model-generated explanations can still be wrong.
- **Make uncertainty actionable.** Missing data, ties or inconsistent trials can withhold a recommendation. A simulated lead is a reason to test with people.
- **Keep the original prediction.** Revisions and validation checks preserve earlier studies so the team can inspect what changed.

---

## Example decision

Consider a hypothetical Spotify feature that generates a commute-length playlist for an extra monthly fee while keeping ads. In an example 50-profile run, 29 reactions were negative, 17 neutral and 4 mixed. The simulated playbook recommended abandoning that offer. A separate free variant also returned Abandon.

The two runs used separately generated audiences, so their difference cannot isolate the effect of price. A useful next step would be to test matched terms with real listeners. This example illustrates the workflow and makes no claim about Spotify customers.

## Validation and limitations

Foresight can freeze a forecast before collecting blind survey answers or importing aggregate exposures and events. It reports missing responses and keeps stated intent separate from observed behavior. Compare errors against a simple baseline and review whether the recruited audience is comparable.

Profiles are fictional and segment weights are assumptions. A source quote does not guarantee a claim is correct. No head-to-head accuracy or speed advantage over another product is established. See [benchmarking guidance](docs/benchmarking.md) for the evidence needed to make such claims.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript, Inter, Lucide |
| Adaptive visualization | OpenUI Lang and its React renderer |
| Backend | Python, FastAPI, Uvicorn |
| Data | SQLAlchemy, SQLite or PostgreSQL |
| AI | Adaption through a compatible endpoint, OpenRouter or Amazon Bedrock |
| Analytics | Python, NumPy, decimal arithmetic, optional embeddings |
| Evidence | Public sources, document extraction and optional research providers |
| Hosting | Vercel frontend and Render API for the hosted workspace |

## Why Adaption?

The hosted workflow uses Adaption for model responses across profile generation, matched choices and analysis. Foresight separates provider responses from the calculations, so the worker can track requests and the interface can expose incomplete results. Adaption chat does not provide an embeddings endpoint here, so objection grouping uses wording overlap on that path. Other configured providers can supply embeddings.

## Run locally

Use Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 24 and npm. Configure a model provider on the API server using the [provider guide](docs/providers.md).

Start the API in one terminal.

```sh
cd apps/api
uv sync --locked
uv run uvicorn foresight.main:app --host 127.0.0.1 --port 8173
```

Start the web app in another terminal.

```sh
cd apps/web
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3173
```

Open [http://127.0.0.1:3173](http://127.0.0.1:3173). Set `FORESIGHT_API` if the API runs at a different address. A new workspace starts empty.

### Repository guide

| Path | Contents |
| --- | --- |
| [apps/web](apps/web) | Workspace, reports, comparison views and OpenUI rendering |
| [apps/api](apps/api) | Research, model jobs, analytics, persistence and validation |
| [docs](docs) | Architecture, workflow, provider configuration and benchmarking |

### Checks

```sh
cd apps/api
uv run ruff check foresight tests
uv run ruff format --check foresight tests
uv run pytest -q
cd ../web
npm run typecheck
npm test
npm run build
```

## Future work

- Run prospectively frozen studies against independent customer outcomes across multiple campaigns.
- Improve recruitment and duplicate detection for larger public surveys.
- Evaluate model and provider performance on matched workloads with complete cost records.

---

<div align="center">
  **Foresight** · Research the decision. Test the assumptions.

  [Live workspace](https://foresight-smoky.vercel.app) · [Workflow guide](docs/workflow.md) · [License](LICENSE)
</div>
