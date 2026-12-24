# Foresight

Foresight helps teams compare business decisions before a launch. Review sources, change an offer, and see how much demand it would take to cover costs. Then simulate customer choices and check the prediction against independent feedback or observed outcomes.

Simulated choices represent hypotheses. Foresight keeps them separate from survey answers, purchases and signups.

[Open the hosted Foresight workspace](https://foresight-smoky.vercel.app). Select **Enter demo code**, enter the private invitation code and choose **Save for this tab**. Use the same browser profile to return to your projects. The API may take a minute to wake after inactivity.

## Repository

| Directory | Contents |
| --- | --- |
| [apps/api](apps/api) | FastAPI, evidence processing, simulation, analytics and API tests |
| [apps/web](apps/web) | Next.js workspace, OpenUI panels, blind surveys and web tests |
| [docs](docs) | User guides, architecture and configuration |

## Run locally

Use Python 3.12 x64, uv, Node.js 24 and npm. For Windows on ARM, install x64 Python with `uv python install cpython-3.12-windows-x86_64-none` and select it when creating the API environment. OCR and OpenCV need compatible native wheels.

Foresight defaults to OpenRouter for simulation, research, embeddings and OpenUI. Set `OPENROUTER_API_KEY` in the API process environment before starting it. Keep the key out of browser code and Git. Cloud requests can incur charges. For optional local inference or another provider, see the [provider guide](docs/providers.md).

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
- For HTTPS set `SECURE_COOKIES=1`. The default setup is intended for local review. A public service will need durable account recovery, access policies, rate limits, file processing isolation, storage and retention controls.
- No original media is retained after extraction. Public page imports contact the requested website. File parsing and image text recognition run on the API host.

## Guides

- [Set up research, models and analytics](docs/intelligence.md)
- [Compare offers, simulate a market and validate a decision](docs/workflow.md)
- [Explore the architecture and local walkthrough](docs/architecture.md)
- [Read the project overview](docs/submission.md)

## Checks

Run checks locally or start the manual CI workflow in GitHub Actions. Browser checks are optional.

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
