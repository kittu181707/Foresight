# Foresight

Foresight is a company-first market simulation workspace. Enter a company, inspect the cited public profile, price a decision if willingness to pay matters, then run a matched 100-persona study. The report opens on six tabs: Company Intel, Market Landscape, Focus Group, Simulation Results, Deep Analysis and Strategic Playbook. A losing proposal can pivot and re-simulate on the same audience. Simulated choices stay separate from surveys and observed outcomes.

[Open the hosted Foresight workspace](https://foresight-smoky.vercel.app). Use the same browser profile to return to projects. The API may take a minute to wake after inactivity.

## What a judge can do in one sitting

1. Enter a company name and build the profile.
2. Read the collapsed baseline, describe the decision, and optionally enter current and proposed prices.
3. Run the default study: 100 personas, one matched trial, playbook on.
4. Land on Company Intel and move through the six tabs.
5. If the playbook returns Pivot, re-simulate the revised terms. Proceed stays locked until repeat trials agree.

Foresight does not invent prices, demographics, NPS or company facts. Missing Wikipedia, official-page or news evidence is shown as a gap. Adaption chat has no web grounding, so the hosted path uses Wikipedia, news and any official page you supply.

## Repository

| Path | Contents |
| --- | --- |
| [apps/api](apps/api) | FastAPI service: discovery, matched simulation, analytics, playbook rules and tests |
| [apps/web](apps/web) | Next.js workspace: launch path, live run, six-tab report and advanced tools |
| [docs](docs) | Architecture, workflow, providers and intelligence notes |

```
company name
  -> public profile (Wikipedia, official page, news)
  -> audience and current offer
  -> optional prices
  -> 100-persona matched simulation
  -> six-tab report
  -> pivot / iterate
```

## Run locally

Use Python 3.12 x64, uv, Node.js 24 and npm. For Windows on ARM, install x64 Python with `uv python install cpython-3.12-windows-x86_64-none` and select it when creating the API environment.

Copy provider settings onto the API host only. The hosted demo uses `FORESIGHT_PROVIDER=compatible`. Keep keys out of browser code and Git. See the [provider guide](docs/providers.md).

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

Open [Foresight](http://127.0.0.1:3173). Set `FORESIGHT_API` before building or starting Next.js if the API runs elsewhere. For a production build, run `npm run build` followed by `npm run start -- --hostname 127.0.0.1 --port 3173`.

### Data and ownership

- Set `DATABASE_URL` to PostgreSQL for a shared database. An empty development environment uses a local SQLite file in the API working directory.
- An opaque HTTP-only cookie grants access to one workspace for 90 days. Clearing cookies or switching hosts loses access.
- For HTTPS set `SECURE_COOKIES=1`.
- Public page imports contact the requested website. Original uploads are discarded after extraction.

## Guides

- [Architecture and hosted deployment](docs/architecture.md)
- [Decision workflow, including the company-first path](docs/workflow.md)
- [Research sources and model roles](docs/intelligence.md)
- [Provider configuration](docs/providers.md)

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

Browser checks are optional:

```sh
npx playwright install chromium
npm run test:e2e
```

Start both servers for the browser tests. Use a dedicated test database. Set `TEST_DATABASE_URL` to run API tests against isolated PostgreSQL.

## Honest limits

Profiles are fictional. Segment weights are assumptions. A single matched trial can support a pivot when the proposed offer clearly loses, but it cannot authorize Proceed. Preference is not conversion. Treat every playbook as a hypothesis for a real customer test.
