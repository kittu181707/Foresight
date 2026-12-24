# AI providers and reference implementation

## Start with one server credential

Foresight uses OpenRouter when `OPENROUTER_API_KEY` is set, then an OpenAI-compatible endpoint when `FORESIGHT_CHAT_URL` and `FORESIGHT_CHAT_KEY` are set, then Amazon Bedrock when only AWS credentials are present. Set `FORESIGHT_PROVIDER=openrouter`, `compatible` or `bedrock` to choose explicitly. Use Bedrock only after the AWS account can invoke Nova and Titan. No provider key goes in Next.js. AI settings shows configuration and concurrency without sending a model request. Configured means the server found the settings. It does not establish account credit, provider health or successful inference.

On a shared server set SECURE_COOKIES=1. Run one API worker process with the current persistent job queue.

| API environment variable | Default or behavior |
| --- | --- |
| FORESIGHT_PROVIDER | bedrock, openrouter or compatible. Unset prefers OpenRouter, then a compatible chat endpoint, then Bedrock. |
| FORESIGHT_MARKET_MODEL | us.amazon.nova-2-lite-v1:0 on Bedrock, or openai/gpt-4.1-nano on OpenRouter, for profiles and matched choices |
| FORESIGHT_ANALYSIS_MODEL | us.amazon.nova-2-lite-v1:0 on Bedrock, or openai/gpt-4.1-mini on OpenRouter, for discovery, agent reports, playbooks, follow-up rounds and layout selection |
| FORESIGHT_EMBED_MODEL | amazon.titan-embed-text-v2:0 on Bedrock, or openai/text-embedding-3-small on OpenRouter, for objection grouping |
| AWS_REGION | Bedrock region. Defaults to us-east-1. Nova web grounding is available in US regions. |
| FORESIGHT_BATCH_PROFILES | On by default. Set to 0 to generate one profile per call. |
| FORESIGHT_CONCURRENCY | 4 concurrent remote requests per API process, clamped to 1–100. Adaption currently rejects bursts above 4. |
| FORESIGHT_REQUESTS_PER_MINUTE | Nonnegative integer. Default 180. Zero disables pacing. Positive values space remote request starts evenly within each API process. |
| FORESIGHT_MAX_CALLS | Ceiling per approved market or lab job, 1–1005. Automated markets include one embedding request per batch of up to 32 reactions on the selected offer plus two analysis requests. Each market has a separate 1,000-step cap. Standalone actions such as layout, search and playbook requests are outside that budget. |

A provider rate limit starts a cooldown for the process. Inspect the saved run before resuming. Resume retries the rate-limited steps and skips completed work. Retry missing analysis stages manually after the cooldown. When no embedding model is configured, reaction themes use wording overlap instead of semantic vectors.

For a compatible service set FORESIGHT_PROVIDER=compatible, FORESIGHT_CHAT_URL, FORESIGHT_CHAT_KEY and FORESIGHT_CHAT_MODEL. Adaption uses this path. Supply FORESIGHT_EMBED_URL and FORESIGHT_EMBED_MODEL only when the provider exposes an embeddings endpoint. Adaption chat has no embeddings API, so Foresight groups reactions with wording overlap. Both endpoints must be trusted HTTPS services using the same credential. Chat requires JSON Schema, a seed and the chat completions response shape. The OpenRouter search option is provider specific.

Provider changes cannot silently resume frozen jobs with a different model identity.

## Research and experiment flow

1. Create a project with a public company name, a proposed decision and a measurable objective. Google News is queried for the supplied name. Web grounding is optional. The extraction model receives public excerpts. Review all proposed fields before confirmation. Only exact quotations prefill empty draft fields. If evidence is missing, use a direct source or a brief. Neither a headline nor a citation proves relevance.
2. Review the source-linked behavioral segments. National demographic observations remain separate from hypothetical audience weights. The decision is withheld during profile creation. Use a neutral baseline and phrase the change as the proposed new terms. Use the priced comparison for financial constraints and competitor price dynamics.
3. Review the model, inputs and call count. One hundred profiles, two arms and one trial require 300 logical steps. By default, cloud runs generate profiles in batches of eight, then issue matched decisions in batches of eight. When embeddings are available, the preview reserves up to two screens and one replacement request per ten profiles, rounded up. Cloud previews also reserve one decision repair per five decision steps, rounded up. Invalid decision JSON can be retried twice within that reserve. All work stays within the configured ceiling. The preview caps simulation calls including diversity checks and replacement profiles. Every step is reserved before dispatch. Cancellation can leave a batch in flight. A remote failure pauses new batches. Resumption skips previously reserved calls to prevent duplicate charges, so results can be incomplete. Stage subtotals include charges reported by the provider, even if the response later failed validation. Consult the provider ledger for billing.
4. Inspect indicators and the population. Select objection grouping to send non-buy explanations to the embedding provider. Ask for an OpenUI view to send a layout question. Manual views and replay use stored responses. The optional saved playbook sends offer economics, the objective, group descriptions, aggregate simulation results and up to twelve public excerpts to the analysis provider. The server verifies group and source IDs. Interpretations still require review.
5. Freeze the prediction and compare it with independent evidence. Survey data and observed counts are separate measures. The priced lab can include aggregate validation in the critic and strategy prompts. Individual survey comments are excluded.

## Oracus comparison

Reviewed [Oracus backend](https://github.com/ishan-kshirsagar0-7/Oracus-AI/tree/6786381081e4ae152ad34e78c5e90f2a1bb40f99/backend) as a workflow reference. The public API uses a ten-permit simulation semaphore. Foresight uses its own worker and measurement definitions. Bedrock Nova 2 Lite, Titan Text Embeddings V2 and Nova grounding match the AWS model path used by Oracus. OpenRouter remains the backup when AWS credentials are absent. Frozen jobs keep the provider and model identity recorded at preview.

| Reference stage | Foresight implementation | Important difference |
| --- | --- | --- |
| Company intelligence | discovery.py, signals.py | Cited excerpts with manual confirmation and optional paid web search |
| Persona generation | concept.tsx, market.py, cohorts.py | Behavioral groups plus a labeled assumed age scaffold when no observed mix is supplied. Assumed income is never invented, and assumed bands never drive income correlation |
| Simulation | jobs.py, market.py | Bounded two-phase cloud batches and isolated matched alternatives |
| Analysis | insights.py, observatory.tsx | Matched profile-trials, required ratings, sentiment spread, bimodal detection, segment risk, Oracus-style behavior labels, switching, relationship-specific engagement proxies and cosine or wording neighborhoods |
| Baseline | discovery.py, reality.py | Optional SEC ticker lookup and independent validation. No automatic private revenue or churn estimate |
| Advisor | advisor.py, lab.py | Persisted playbook with counterargument, group actions and a stopping rule |

Churn risk uses simulated existing customers choosing leave or reduce. Acquisition uses prospective customers choosing join. Win-back uses former customers choosing return. Loyalty paradox uses existing customers reporting negative sentiment while maintaining or increasing engagement. Missing group support or missing engagement within the relevant group suppresses the measure. Sentiment spread is the population standard deviation of complete simulated scores on a scale from −1 to 1. Repeated profile-trials are correlated. Income correlation and revenue-weighted sentiment are omitted without credible inputs. The results are not benchmarked against Oracus for speed, cost or accuracy.

[OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs) · [Embeddings](https://openrouter.ai/docs/api/api-reference/embeddings/create-embeddings) · [Web search](https://openrouter.ai/docs/guides/features/plugins/web-search)
