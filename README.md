# Foresight

[Market intelligence, model providers, analytics and report guide](docs/intelligence.md)

When a launch underperforms, it can be difficult to tell whether people dislike the offer or simply missed an important detail. Teams need a consistent account of the original offer before they can compare changes to the price or the message.

**Checkpoint 7 · Local release.** Foresight creates a browser-scoped project with a question, objective, sources and an editable baseline. Compare up to six alternative offers in a single currency, save versions and revisit the calculations. This branch starts a new application in the Market Mirror repository. The previous application remains in Git history and on the original main branch. No account, API key, sample project or cloud model is required for this checkpoint.

See the [architecture and local walkthrough](docs/release.md) for the complete decision flow.

## Run locally

Use Python 3.12 x64, uv, Node.js 24 and npm. For Windows on ARM, install x64 Python with `uv python install cpython-3.12-windows-x86_64-none` and select it when creating the API environment. OCR and OpenCV need compatible native wheels.

In one terminal, start the API.

```sh
cd apps/api
uv sync --locked
uv run uvicorn foresight.main:app --host 127.0.0.1 --port 8173
```

In a second terminal, start the web app.

```sh
cd apps/web
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3173
```

Open [Foresight](http://127.0.0.1:3173) and keep using the same browser profile and hostname. Set `FORESIGHT_API` before building or starting Next.js if the API runs elsewhere. For a production build, run `npm run build` followed by `npm run start -- --hostname 127.0.0.1 --port 3173`.

### Data and ownership

- Set `DATABASE_URL` to a PostgreSQL connection URL before starting the API to use PostgreSQL. An empty development environment uses a local SQLite file in the API working directory. Tables are created at startup.
- An opaque HTTP-only cookie grants access to one workspace for 90 days. The server stores its hash, project data, normalized text and citations. Clearing cookies or switching hosts loses access. Use **Delete project** before clearing the browser. Data remains in the database until removed.
- For HTTPS set `SECURE_COOKIES=1`. This checkpoint is intended for local review. A public service will need durable account recovery, access policies, rate limits, file processing isolation, storage and retention controls.
- No original media is retained after extraction. Public page imports contact the requested website. File parsing and image text recognition run on the API host.

## Walkthrough

1. Describe your decision and objective. Create a project.
2. Paste a brief, provide a public page or choose a file, then click **Add source**. For labeled text, use the actual values next to labels like “Offer”, “Price” or “Audience”. Additional sources can be added to the same project.
3. Select a suggested excerpt to cite it. You can also highlight text in the source viewer and assign it to a field. Click a citation to return to the passage. If multiple values appear, inspect the excerpts and choose the applicable one.
4. Edit any value manually to mark it as an assumption. Missing values stay unknown. Save a draft or confirm the baseline once you have described the offer.
5. Reopen the project, inspect the citations or revise it. A stale tab cannot overwrite a newer revision. Removing a source also removes its linked facts.

## Compare offers

After confirming an offer, review the numeric inputs and set the currency and planned baseline sales for a common period. Numeric source fields can prefill the form. Check the units and currency yourself. Use **Copy baseline to variant 1** after filling in the baseline, then vary one input. Lock the baseline to avoid accidental changes. Add alternatives with **Duplicate baseline**. Multiple changes are labeled.

The API calculates revenue and contribution separately using decimal arithmetic. For a positive target it divides the baseline amount by the alternative's per-unit amount and rounds up to whole sales. The price floor at capacity rounds up to two decimals. Fixed costs are held equal. Missing costs leave contribution comparisons unavailable. Enter zero explicitly for zero cost. Capacity is optional. Unknown demand stays unknown.

**Save comparison** confirms the working inputs as a numbered, read-only version. Retrieve earlier versions from the comparison selector, even after reconfirming new evidence. Each version preserves the offer, objective, confirmed date, input amounts and computed rows. Historical versions retain this information even if a source is later removed. Delete the project to remove all its versions. Assumptions edited in the calculator never overwrite cited source facts.

## Supported evidence

| Input | Scope |
| --- | --- |
| Brief, TXT, MD, CSV | UTF-8 text, up to 40,000 normalized characters per source |
| Public URL | Static HTML or plain text up to 2 MiB. Sign-in pages, script-rendered content and sites that block readers may require a pasted excerpt. |
| PDF | Text layer from up to 25 unlocked pages. For scans, upload an image. |
| PNG, JPG, WebP | Local RapidOCR text extraction on images up to 20 megapixels |

Files are limited to 16 MiB and each project supports 12 sources. Suggestions use literal text patterns, so review them against the underlying evidence. A citation confirms that the excerpt exists. It does not establish that the original source is correct. The virtual market produces hypothetical choices. It does not forecast demand.

## Ask about a comparison

Start Ollama, run `ollama list` and choose an installed chat model with structured output support. Set `FORESIGHT_MODEL` in `apps/web/.env.local` to its exact model tag and restart Next.js. Ollama defaults to `http://127.0.0.1:11434`. Set the server variable `OLLAMA_BASE_URL` to change the inference host. Only use a trusted host. The app never downloads a model automatically.

Confirm your offer, enter the comparison inputs and ask a question with **Build view**. You can also choose a panel manually, pin one across questions, switch metrics or return to the full table. Edit the working copy to recalculate without another model request. The browser remembers the latest panel selection, pinned panel, metric and table preference per project and comparison version in local storage. A newly saved version has its own view preferences. Clear site storage to remove preferences.

The Next.js route checks project access and revision before and after inference. Ollama receives the question, selected metric, previous panel names and the panel catalog. Financial values and evidence stay out of the prompt unless you type them in your question. The model selects up to three distinct panels. Zod validates the selection and Foresight compiles those names into a bounded OpenUI Lang program. The React renderer reads the same calculation results as the table. It cannot invoke external tools. Invalid selections get one retry. Unavailable inference or an incompatible saved view leaves the comparison table accessible.

## Run a virtual market

Start Ollama with a local chat model that supports JSON schemas. Set the API process environment variable `FORESIGHT_MODEL` to the exact installed tag from `ollama list` before starting uvicorn. Set it separately in the web environment for OpenUI. The market worker uses loopback port 11434 by default, configurable using `FORESIGHT_OLLAMA_PORT`. Use **one API process per database**. It runs separate background workers for market simulations and research studies with durable job records. No Redis or paid inference service is required.

1. Confirm the facts and save a comparison. Select its version in **Virtual market**. Choose purchase interest alone or require each offer to match the baseline revenue or contribution within capacity.
2. Write the public description once, omitting prices, internal figures and any identifying details. Check the description against the frozen offer. Price and optional public terms vary between variants. Unit costs and capacity affect the financial checks.
3. Enter one to four hypothetical groups. Give each a behavioral brief, one to 100 profiles across the experiment and an assumed percentage. Weights must total 100. Pick one to three trials. The step count equals profiles times one plus profiles times offers times trials. Up to 1,000 steps are allowed. Local inference can retry once. External inference gets one attempt per step. Review the inputs, model and call limit before approval.
4. The worker generates profiles from the group brief and currency. It sends one profile, the shared text, assigned terms and one price per isolated decision. Every trial reuses the profiles and changes the random stream. A simulated customer may buy, defer, choose a competitor, decline or remain uncertain. The server resolves the chosen field to its exact passage. A purchase above the generated profile’s explicit maximum is rejected. Model explanations can still be wrong, so inspect the individual responses.
5. Read the valid counts and exclusions. Within each trial, only profiles with a response for every offer count. Weighted buy share is the sum of group buy rates times group weights. Capped units limit raw matched purchase choices to known capacity. Missing coverage, ties, disagreement, insufficient profiles or trials, and a lack of distinct feasible alternatives withhold a recommendation. A consistent lead is a hypothesis for a human test. The results describe sensitivity to the model and assumptions.
6. Reopen runs through the history selector. Replay recalculates from saved responses. Change weights or contribution costs under the sensitivity controls to test a different assumption without writing over the original. Start a new experiment to generate independent profiles.

A run freezes its version, reviewed facts and source references, audience assumptions, local model digest, prompt version and a fresh random seed. The database stores generated profiles and decisions until project deletion. Reloading or closing a tab leaves the worker running. Cancelling stops further requests and discards any answer still in flight. A call already dispatched counts against the budget. Interrupted jobs pause at service restart. Resume after restoring the same model and prompt version. Fully exhausted steps remain missing. A new approved run is needed for a fresh budget.

## Check a prediction against independent evidence

Open a completed virtual market run and use **Reality check**. Choose eligibility, a response target, a minimum difference in percentage points and an expiry window. Declare whether you will recruit a comparable population. Each freeze captures the offer, model, assumptions and mean simulated buy share before any new answers or count imports. Freeze another check to change the protocol. A historical cutoff is a self-reported boundary for imported periods. The system cannot verify what the model or organizer already knew.

**Blind survey.** Opening the survey creates a revocable link. Share it only with eligible participants. A localhost link works only on the host machine. External participation requires a reachable HTTPS deployment with the API proxied on the same origin and secure cookies enabled. The invitation token travels in the URL fragment and a request header. Keep links private. The form discloses eligibility before consent and shows one assigned description and price afterward. It hides the simulation, other offers and private economics.

Assignment randomly selects among the least-filled offers and stays fixed per browser cookie. One assignment consumes one place. A different browser or cleared cookie can produce a second assignment. This is suitable for a limited study with trusted participants. Use verified participant recruitment and rate limits for public research. The organizer can read submitted comments. Avoid collecting identifying details. Deleting the project deletes checks, assignments and responses.

**Scoring.** Refresh the check to retrieve responses. Only buy choices count as positive. Missing responses are reported separately. The target counts completed responses. Unfilled or abandoned places can leave a check inconclusive. Rate gaps are shown only for audiences the organizer declares comparable. The report compares mean absolute error with a simple forecast that assigns the simulated baseline rate to every offer. The lead rule uses the chosen minimum difference and non-overlapping 95% Wilson intervals as a conservative descriptive screen. It does not correct selection bias, verify representativeness or measure sales.

**Observed behavior.** Import a UTF-8 CSV with header `variant_id,exposures,events`. Use the numeric IDs from the table, one row per offer, one eligible exposure per person and at most one event per exposure. Record the source, completed date range and whether events are signups or purchases. Imports are append-only, capped at 32 KiB per file and 30 sets per check. These rates remain separate from stated willingness to buy. The downloadable text brief includes assumptions, outcomes, comparison limits and scoring rules. It omits the invitation token and individual comments.

## Research an offer and explore alternative scenarios

Open **Market lab** on a completed virtual market run. Select a starting trial and provide a public query and at least one evidence source. Keep the round count at one for research without further customer calls. Review external requests, model identity and the inference limit before approving. Research and simulation require the API’s configured local Ollama model.

| Source | Data requested | Interpretation |
| --- | --- | --- |
| Public URLs | Up to four user-selected pages | Static excerpts and literal price mentions. Review billing terms and currency. |
| Google News RSS | Query and optional two-letter country | Headline signals and publication dates. Coverage varies by region. |
| Apple App Store | Query and two-letter storefront country | Software listings and download prices. Subscriptions may differ. |
| World Bank | Two-letter country and indicator code | Latest available observations with their reporting years. Annual data may lag current conditions. |
| Brave Search | Query and optional country | Web results and excerpts. Set `BRAVE_SEARCH_API_KEY` on the API server only. Provider charges or quotas may apply. |

The public feeds and direct pages require no configured search key. Use public terms and URLs without credentials. A new approved study requests current sources. Saved studies preserve captured excerpts, timestamps and gaps. Provider restrictions, timeouts and missing results are shown as gaps. Price mentions are candidates. Review currency, product and period before using a price as a competitor assumption. Foresight retains its original citation and does no foreign exchange conversion.

### Agent workflow

Five roles share the local model. Market research interprets public signals, competition identifies alternatives and audience intelligence proposes a behavioral segment. Each of those roles requires a reference to a retrieved excerpt. Inspect the source because a valid reference does not guarantee the interpretation. Accepting a segment starts an editable experiment draft. You still supply profile counts and audience weights.

The critic reviews the findings, constraints and scenario results. Strategy uses that critique to propose another experiment and select OpenUI highlights. Both receive a snapshot of the latest reality check for this run when available, including aggregate survey counts and up to two recent imported outcome sets. Individual survey comments are excluded. The model receives bounded excerpts from up to eight sources and a subset of large price searches. The full stored results remain inspectable. No agent can change a public price or contact customers.

### Scenario mechanics

- Choose up to five rounds, including the saved first exposure. Customer order, profiles and random streams are matched across paths. Each later round re-exposes nonbuyers. A fulfilled buyer counts once. A customer blocked by known capacity stays waitlisted. Unknown capacity leaves buy choices uncapped.
- The control repeats the original offer. A hypothetical competitor can hold price, match a cheaper offer or undercut it by a chosen percentage. This rule applies separately to each offer. The competitor price is a scenario assumption.
- Peer exposure defaults to zero. A reproducible directed connection from each viewer to each other member of their group is drawn per round using the selected probability. The viewer sees only aggregate prior purchases among connected peers. Enabling both mechanisms evaluates control, competitor alone, peers alone and both. There are at most 1,000 follow-up decisions and five agent steps, each with one retry. A missing decision suppresses the corresponding share and path lead.
- Shares combine group purchase rates using the original hypothetical weights. A reversal compares the final leader with the control in the same round. These are conditional simulations. They do not establish real causal effects. Use independent evidence before acting.
- Optional price search uses each offer’s unit cost and capacity with user-supplied fixed costs, profit target, price bounds, increment and up to 20 sales volumes. It enumerates up to 32 grid prices per combination. Larger grids use the monotonic profit threshold and evaluate the bounding prices and endpoints. Inspect the evaluated prices and net amounts. Missing costs or capacity block that combination. Volumes are assumptions.
- Study history persists separately from the original simulation. Cancel stops subsequent model calls. A request already in flight can finish. Interrupted studies can resume with the same model and pipeline version. Deleting the project deletes its studies.

## Checks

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

Run the final browser checks separately when ready.

```sh
npx playwright install chromium
npm run test:e2e
```

Start both servers for the browser tests. Use a dedicated test database. Set `TEST_DATABASE_URL` to run API tests against an isolated PostgreSQL database. Set `PLAYWRIGHT_BINARY` to use an installed Chromium browser. The browser tests use fresh contexts, create temporary projects, and remove them when successful. Test examples live outside the application runtime.
