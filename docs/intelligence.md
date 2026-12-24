# Foresight market intelligence

## From a business question to a decision

Create a project with the question and success criterion. Open **Research a company or market**. Search by company or product category. Add a pricing page for direct evidence and a two-letter country code for geographic context. Choose which sources to contact. Review quoted claims, their dates and their original links before applying suggestions to the baseline. Each search adds one saved research source and invalidates confirmation. Empty fields stay unknown.

Public search can confuse similarly named companies. A quote check proves the text appeared in an excerpt. It cannot verify relevance, accuracy or commercial terms. National age distributions from the World Bank describe the country population. They do not measure the age distribution of a company's customers. Company lookup requests a Wikipedia introduction. If the default article is not a company, Foresight searches for a company overview and keeps alternate matches visible. With FORESIGHT_SEC_CONTACT, the API looks for an exact ticker or a unique normalized issuer name and retrieves supported annual 10-K revenue, operating income and net income. Annual growth uses adjacent fiscal years. Margins use matching fiscal periods and a nonzero revenue denominator. Confirm the company, fiscal period and filing. Missing filings and unavailable models appear as gaps.

Use **Compare offers** to change price, plan features, packaging, eligibility or policy. Keep the common customer description neutral. Put the proposed difference under additional public terms. For an isolated non-price change, keep price and economics identical. Financial comparisons require currency, price and a positive planning volume. For a qualitative comparison use **Test a decision without financial inputs**. Select purchase interest alone for a test that does not require financial feasibility. The outcome is always a customer purchase choice.

Save the comparison. In **Virtual market**, review the latest audience proposal or create behavioral groups manually. Proposed weights are assumptions. Population allocation reserves at least one profile per group and distributes remaining places by target deficit. Edit the briefs, counts and weights before review. The model sees a group's brief before seeing any assigned offer. All arms share the same profiles. The customer sees only common public text, assigned terms and price. The same terms flow through later rounds and blind invitations.

## Automated analysis

Six model roles handle company research, audience design, profile creation, individual decisions, diagnosis and strategy. The roles can share a provider. Review the cited evidence and proposed weights before treating any group as representative. If sources cannot support a complete audience, define it in the draft.

Use the focus group to compare one profile across offers. Open the segment matrix to investigate differences in simulated reactions. Deep Analysis separates calculated indicators from model interpretations. The playbook explains the proposed change for each group. A revised offer requires approval before another simulation starts.

## Limits and controls

- Up to twelve groups, 100 profiles in total, seven priced offers or sixteen decision combinations including the baseline, and three trials. The market allows 1,000 steps. Steps equal profiles multiplied by one plus the product of offers and trials. The separate market lab allows 1,000 follow-up choices plus five agent roles.
- Review the provider and maximum calls before approving. A 100-profile two-offer single-trial run requires 300 steps. Cloud workers dispatch up to four requests concurrently by default. The home launch uses one matched trial so a 100-person study stays within a live review. A profile must exist before its decisions run. A larger cap makes no promise about throughput. Inference seconds measure recorded attempts, excluding queue time and database writes. An interrupted attempt may be missing timing information.
- No live provider is called when reading saved indicators. Asking for an AI report layout contacts the selected analysis model. Selecting an individual panel uses the saved run. Automatic studies cluster reactions to the leading change or the first alternative when the baseline leads. Pivot runs focus on the revised offer. Other offers can be clustered on request. Objection grouping is a separate manual action.
- Previous completed records remain readable. Older runs without ratings or sentiment show unavailable metrics. An interrupted run with an earlier prompt fingerprint cannot resume under the new prompt. Start a fresh comparison for a new run.

## Server configuration

Keep secrets on the API server. Restart the API after changing environment variables.

| Setting | Use |
| --- | --- |
| OPENROUTER_API_KEY | Default cloud credential when this key is set. |
| AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY | API-side credentials for Bedrock Nova and Titan when AWS is the active provider. |
| FORESIGHT_CHAT_MODEL | Compatible chat model when FORESIGHT_PROVIDER=compatible. |
| FORESIGHT_EMBED_MODEL | Optional embedding model override. Without it, themes use wording overlap. |
| FORESIGHT_SEC_CONTACT | Identifiable contact email included in requests to SEC data services. |
| BRAVE_SEARCH_API_KEY | Optional search subscription. The user must select Brave for a query. |
| FORESIGHT_PROVIDER | Defaults to OpenRouter when that key is set, then a compatible endpoint, then Bedrock. See the [provider guide](providers.md) for alternatives. |
| FORESIGHT_CHAT_URL, FORESIGHT_CHAT_MODEL, FORESIGHT_CHAT_KEY | Complete HTTPS chat completions URL, model ID and bearer key. The service must accept JSON Schema response format, temperature, seed and max_tokens. |
| FORESIGHT_ANALYTICS_URL, FORESIGHT_ANALYTICS_KEY | Operator-controlled HTTPS aggregate CSV endpoint and bearer key. |

Remote profile generation sends the behavioral brief, industry, selected company excerpts, market country, optional rival context, currency and any assigned typical income. When no observed demographic mix is supplied, the run attaches a labeled assumed age scaffold and leaves income unknown. Decision calls send an individual synthetic profile, the public offer, additional terms and price. Never include private data in these fields. Remote market inference makes at most one attempt per step. The endpoint fingerprint records the URL, not a provider weight digest. A provider can change the model behind an alias and may not honor deterministic sampling.

## Reading the report

**Population** shows the actual recorded choices for a trial, with missing responses shown separately. Switch offers, filter groups and inspect the reasons behind changed choices. **Indicators** compares two saved runs side by side. The CSV covers the current run. Reports can be printed or saved to PDF from the browser.

Each observation is a matched profile-trial, including repeated profiles. Coverage divides matched observations by planned profile-trials. Selected action, defer, competitor, decline and uncertain shares are unweighted. Weighted interest averages the trial shares calculated using group weights. It requires complete coverage. Group and trial spreads are maximum minus minimum rates in percentage points. Gains and losses refer to transitions into or out of the selected action relative to the same baseline profile-trial. The over-budget rate uses only known limits. Simulated recommendation score uses promoters (9–10) minus detractors (0–6) as a percentage of all matched ratings. New runs require a rating on every response. Older runs without ratings show unavailable metrics. Bimodal sentiment is reported when at least eight complete scores split into two separated clusters. Segment risk uses complete group coverage. Stated intent, repeat trials and simulated recommendations are not independently observed demand.

**Objections** groups non-buy reasons by cosine similarity to representative responses. It selects the most connected remaining response at a 0.78 similarity threshold and removes its neighbors before selecting again. Representatives are actual recorded text. The threshold is a heuristic and depends on the embedding model. Failed embeddings produce no clusters.

**Strategy** filters evaluated variants by simulated buy interest, competitor selection and the chosen financial constraint. It prioritizes fewer edited fields and breaks ties using weighted interest. A single terms field can describe multiple changes, so inspect the text before claiming isolation. Use the existing lab price search for cost, capacity and profit constraints. The market research, competition and audience roles evaluate evidence separately. The critic and strategist then receive earlier findings and the selected scenario results.

## Analytics connector contract

Freeze a reality check first. The check ID is displayed in the observed-outcomes importer. The operator must map the experiment and its numeric variant IDs in the external analytics service. **Sync from analytics** sends a GET request to the configured endpoint with check_id, start, end and outcome (purchases or signups). The endpoint must authorize access to that check and return UTF-8 CSV up to 32 KiB with header variant_id,exposures,events and one row per arm. Only aggregate counts are accepted. Redirects are rejected. File import and connector sync share date, duplicate, exposure and revision checks. No scheduled sync runs. This contract requires an existing compatible service or adapter.

## Verification still needed

Run the backend suite against both database engines, the frontend unit and browser suites, TypeScript and production build when verification is authorized. Check a same-price feature experiment, an unavailable source, a partial simulation, a failed embedding call and both print layouts. Benchmark latency and cost on the chosen model before reporting throughput. Use consenting independent respondents or held-out aggregate observations before claiming real-world accuracy. Compare the frozen forecast against the flat reference and report disagreements as well as favorable results.

## Designing a behavioral study

Choose purchase, adoption, retention, referral or reactivation. Retention profiles start as existing customers, adoption as prospective and reactivation as former. A positive response means taking the selected action. Blind invitations use the same action and public terms. Validate eligibility when recruiting. Priced comparisons and capacity scenarios retain the purchase objective.

Industry suggestions include an excerpt and a source. Review the proposed buying cycle, barriers and group assumptions. To study customers of another provider, choose the competitor population and supply its current offer with supporting evidence. Each rival study generates separate fictional profiles. Review the group descriptions and weights for that population. Compare saved studies of the same action in the scorecard. Differences can also reflect sampling, assumptions and model changes.

In a decision study, enable **Optimize combinations** and supply one independent alternative for each dimension you want to vary. Use explicit currency and billing periods. With d dimensions the engine evaluates 2^d offers including the baseline. Each person needs one profile call plus one decision per offer per trial. The preview enforces the server call limit and a maximum of 1,000 steps. Strategy shows the average change in weighted intent across matched combinations differing in one dimension. Its trade-off list excludes a qualifying intervention if another has at least as much intent, at most as much competitor choice and no more changes, with at least one improvement. Use the priced workflow for cost and capacity calculations. Textual prices do not establish feasibility.

## Aggregate evidence

Supply non-overlapping aggregate rows for every group, with a source, period and common currency. Use counts, optional age bands, typical annual incomes and average revenue per customer for that period. Never enter personal records. Counts allocate profiles within each group by evenly spaced quantiles. Review group weights separately. The server stores aggregate inputs with the run and sends the assigned typical income, currency and business context to the profile model. Age is descriptive. Revenue amounts stay out of prompts. The optional playbook can see derived indicators.

The scorecard reports unweighted Pearson correlation across band incomes and mean simulated band scores. It requires three represented rows and variation in both series. Revenue-weighted sentiment weights each band mean by count times average revenue, requiring positive total revenue. Both metrics require scores for every planned matched response and representation of all rows. Increase the profile count if small bands are omitted. These are aggregate associations with model output. They cannot establish individual behavior or causal effects. The operator is responsible for verifying the source and population.

**Executive PDF** renders locally in the browser for simulated reports and validation checks. The simulation report includes a saved playbook when available. Review sensitive business details before sharing.

## Analytics setup

Use server environment variables only. Select an outcome and completed dates in a frozen check. Record foresight_exposure once per eligible person with foresight_check set to the check ID and foresight_variant set to the numeric offer ID as a string. Preserve both on the qualifying outcome event. Assign each person to one offer. The outcome event names are purchase, sign_up, foresight_adoption, foresight_retention, foresight_referral and foresight_reactivation. Define eligibility, observation windows and each action before collection.

- [GA4 Data API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) uses FORESIGHT_GA4_PROPERTY (numeric property ID) and FORESIGHT_GA4_TOKEN (read-only OAuth access token, renewed by the operator). Register both parameters as event-scoped custom dimensions. Tag only outcomes following a valid exposure. Counts use totalUsers by event and variant. Aggregate reports cannot verify ordering or detect cross-variant users. The importer rejects flagged sampling, thresholding, loss and incomplete offer coverage.
- [PostHog Query API](https://posthog.com/docs/api/queries) uses FORESIGHT_POSTHOG_PROJECT, FORESIGHT_POSTHOG_KEY (personal API key with query access) and FORESIGHT_POSTHOG_REGION (us or eu). The server counts distinct single-variant people exposed in the window with a qualifying event at or after first exposure. Confirm identity resolution and project timezone before comparing results.
- Keep the CSV connector for other sources. Each import requires one row per offer, including the baseline. Measured events, survey responses and simulated intent are separate results.

## Reading reliability and observed results

AI settings lists missing server configuration without probing providers. A configured service can still reject an expired token or lack permission for a property.

Simulation quality uses recorded responses only. It removes one profile and all its trials at a time while keeping group weights fixed. A removal is counted once if any trial loses the original unique lead among eligible offers. A group containing a single profile makes this calculation unavailable. Repeatability counts complete profile and offer pairs that changed choice between trials. Matching profile text ignores case and repeated whitespace. These checks measure sensitivity and repetition within the simulation.

For observed outcomes, confirm matching audience and offer terms only when justified. Each matching window requires every offer to have exposures. The signed gap is frozen intent minus the observed event rate. The report averages absolute gaps equally across offers and shows the same calculation with the baseline prediction applied to every offer. Error in lift compares each alternative's predicted change from baseline with its measured change. All gaps use percentage points. The report flags windows starting on or before the freeze date. An imported signup is a separate event from adoption. Confirmation cannot establish that the cohorts were randomized or representative.
