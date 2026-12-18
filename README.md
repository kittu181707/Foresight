# Foresight

When a launch underperforms, it can be difficult to tell whether people dislike the offer or simply missed an important detail. Teams need a consistent account of the original offer before they can compare changes to the price or the message.

**Checkpoint 2 · Baselines and comparisons.** Foresight creates a browser-scoped project with a question, objective, sources and an editable baseline. Compare up to six alternative offers in a single currency, save versions and revisit the calculations. This branch starts a new application in the Market Mirror repository. The previous application remains in Git history and on the original main branch. No account, API key, sample project or cloud model is required for this checkpoint.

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

Files are limited to 16 MiB and each project supports 12 sources. Suggestions use literal text patterns, so review them against the underlying evidence. A citation confirms that the excerpt exists. It does not establish that the original source is correct. No simulation, model-generated layout, or market forecast runs at this checkpoint.

## Checks

```sh
cd apps/api
uv run ruff check foresight tests
uv run pytest -q
cd ../web
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

Start both servers for the browser tests. Use a dedicated test database. Set `TEST_DATABASE_URL` to run API tests against an isolated PostgreSQL database. Set `PLAYWRIGHT_BINARY` to use an installed Chromium browser. The browser tests use fresh contexts, create temporary projects, and remove them when successful. Test examples live outside the application runtime.
