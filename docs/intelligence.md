# Foresight market intelligence

## From a business question to a decision

Create a project with the question and success criterion. Open **Research a company or market**. Search by company or product category. Add a pricing page for direct evidence and a two-letter country code for geographic context. Choose which sources to contact. Review quoted claims, their dates and their original links before applying suggestions to the baseline. Each search adds one saved research source and invalidates confirmation. Empty fields stay unknown.

Public search can confuse similarly named companies. A quote check proves the text appeared in an excerpt. It cannot verify relevance, accuracy or commercial terms. National age distributions from the World Bank describe the country population. They do not measure the age distribution of a company's customers. The optional US ticker retrieves annual USD revenue and net income from supported SEC company concepts for 10-K filers. Confirm the company, fiscal period and filing. Missing filings and unavailable models appear as gaps.

Use **Compare offers** to change price, plan features, packaging, eligibility or policy. Keep the common customer description neutral. Put the proposed difference under additional public terms. For an isolated non-price change, keep price and economics identical. Financial comparisons require currency, price and a positive planning volume. For a qualitative comparison use **Test a decision without financial inputs**. Select purchase interest alone for a test that does not require financial feasibility. The outcome is always a customer purchase choice.

Save the comparison. In **Virtual market**, review the latest audience proposal or create behavioral groups manually. Proposed weights are assumptions. Population allocation reserves at least one profile per group and distributes remaining places by target deficit. Edit the briefs, counts and weights before review. The model sees a group's brief before seeing any assigned offer. All arms share the same profiles. The customer sees only common public text, assigned terms and price. The same terms flow through later rounds and blind invitations.

## Limits and controls

- Up to four groups, 100 profiles in total, seven offers including the baseline, and three trials. The market allows 1,000 steps. Steps equal profiles multiplied by one plus the product of offers and trials. The separate market lab allows 1,000 follow-up choices plus five agent roles.
- Review the provider and maximum calls before approving. A 100-profile two-offer single-trial run requires 300 steps. Cloud workers dispatch up to ten requests concurrently by default. A profile must exist before its decisions run. Local mode runs sequentially. A larger cap makes no promise about throughput. Inference seconds measure recorded attempts, excluding queue time and database writes. An interrupted attempt may be missing timing information.
- No live provider is called when reading saved indicators. Asking for an AI report layout contacts the selected analysis model. Selecting an individual panel uses the saved run. Semantic grouping requires an explicit button press.
- Previous completed records remain readable. Older runs without ratings or sentiment show unavailable metrics. An interrupted run with an earlier prompt fingerprint cannot resume under the new prompt. Start a fresh comparison for a new run.

## Server configuration

Keep secrets on the API server. Restart the API after changing environment variables.

| Setting | Use |
| --- | --- |
| OPENROUTER_API_KEY | API-side credential for the default cloud configuration. |
| FORESIGHT_MODEL | Optional Ollama chat tag when local mode is explicitly selected. |
| FORESIGHT_EMBED_MODEL | Embedding model override. For local mode, select an installed Ollama embedding tag. |
| FORESIGHT_SEC_CONTACT | Identifiable contact email included in requests to SEC data services. |
| BRAVE_SEARCH_API_KEY | Optional search subscription. The user must select Brave for a query. |
| FORESIGHT_PROVIDER | Defaults to openrouter. See the [provider guide](providers.md) for alternatives. |
| FORESIGHT_CHAT_URL, FORESIGHT_CHAT_MODEL, FORESIGHT_CHAT_KEY | Complete HTTPS chat completions URL, model ID and bearer key. The service must accept JSON Schema response format, temperature, seed and max_tokens. |
| FORESIGHT_ANALYTICS_URL, FORESIGHT_ANALYTICS_KEY | Operator-controlled HTTPS aggregate CSV endpoint and bearer key. |

Remote profile generation sends the behavioral brief and currency. Decision calls send an individual synthetic profile, the public offer, additional terms and price. Never include private data in these fields. Local market inference allows one retry. Remote market inference makes at most one attempt per step. The endpoint fingerprint records the URL, not a provider weight digest. A provider can change the model behind an alias and may not honor deterministic sampling.

## Reading the report

**Population** shows the actual recorded choices for a trial, with missing responses shown separately. Switch offers, filter groups and inspect the reasons behind changed choices. **Indicators** compares two saved runs side by side. The CSV covers the current run. Reports can be printed or saved to PDF from the browser.

Each observation is a matched profile-trial, including repeated profiles. Coverage divides matched observations by planned profile-trials. Buy, defer, competitor, decline and uncertain shares are unweighted. Weighted interest averages the trial shares calculated using group weights. It requires complete coverage. Group and trial spreads are maximum minus minimum rates in percentage points. Gains and losses refer to transitions into or out of buy relative to the same baseline profile-trial. The over-budget rate uses only known limits. Simulated recommendation score uses promoters (9–10) minus detractors (0–6) as a percentage of all matched ratings. Missing ratings suppress the score. Stated intent, repeat trials and simulated recommendations are not independently observed demand.

**Objections** groups non-buy reasons by cosine similarity to representative responses. It selects the most connected remaining response at a 0.78 similarity threshold and removes its neighbors before selecting again. Representatives are actual recorded text. The threshold is a heuristic and depends on the embedding model. Failed embeddings produce no clusters.

**Strategy** filters evaluated variants by simulated buy interest, competitor selection and the chosen financial constraint. It prioritizes fewer edited fields and breaks ties using weighted interest. A single terms field can describe multiple changes, so inspect the text before claiming isolation. Use the existing lab price search for cost, capacity and profit constraints. The market research, competition and audience roles evaluate evidence separately. The critic and strategist then receive earlier findings and the selected scenario results.

## Analytics connector contract

Freeze a reality check first. The check ID is displayed in the observed-outcomes importer. The operator must map the experiment and its numeric variant IDs in the external analytics service. **Sync from analytics** sends a GET request to the configured endpoint with check_id, start, end and outcome (purchases or signups). The endpoint must authorize access to that check and return UTF-8 CSV up to 32 KiB with header variant_id,exposures,events and one row per arm. Only aggregate counts are accepted. Redirects are rejected. File import and connector sync share date, duplicate, exposure and revision checks. No scheduled sync runs. This contract requires an existing compatible service or adapter.

## Verification still needed

Run the backend suite against both database engines, the frontend unit and browser suites, TypeScript and production build when verification is authorized. Check a same-price feature experiment, an unavailable source, a partial simulation, a failed embedding call and both print layouts. Benchmark latency and cost on the chosen model before reporting throughput. Use consenting independent respondents or held-out aggregate observations before claiming real-world accuracy. Compare the frozen forecast against the flat reference and report disagreements as well as favorable results.
