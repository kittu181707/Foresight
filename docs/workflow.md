# Decision workflow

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
| Public URL | Static HTML or plain text up to 5 MiB. Sign-in pages, script-rendered content and sites that block readers may require a pasted excerpt. |
| PDF | Text layer from up to 25 unlocked pages. For scans, upload an image. |
| PNG, JPG, WebP | Local RapidOCR text extraction on images up to 20 megapixels |

Files are limited to 16 MiB and each project supports 12 sources. Suggestions use literal text patterns, so review them against the underlying evidence. A citation confirms that the excerpt exists. It does not establish that the original source is correct. The virtual market produces hypothetical choices. It does not forecast demand.

## Ask about a comparison

Choose an AI provider in the [API configuration](providers.md). Manual panels do not require a model call.

Confirm your offer, enter the comparison inputs and ask a question with **Build view**. You can also choose a panel manually, pin one across questions, switch metrics or return to the full table. Edit the working copy to recalculate without another model request. The browser remembers the latest panel selection, pinned panel, metric and table preference per project and comparison version in local storage. A newly saved version has its own view preferences. Clear site storage to remove preferences.

The Next.js route checks project access and revision before and after inference. The analysis provider receives the question, selected metric, previous panel names and the panel catalog. Financial values and evidence stay out of the prompt unless you type them in your question. The model selects up to three distinct panels. Zod validates the selection and Foresight compiles those names into a bounded OpenUI Lang program. The React renderer reads the same calculation results as the table. It cannot invoke external tools. Invalid layouts fall back to manual controls. Unavailable inference or an incompatible saved view leaves the comparison table accessible.

## Run a virtual market

After confirming your baseline, use **Test a decision without financial inputs** to compare the existing offer with a proposed change. The following steps describe the priced workflow.

1. Confirm the facts and save a comparison. Select its version in **Virtual market**. Choose purchase interest alone or require each offer to match the baseline revenue or contribution within capacity.
2. Write the public description once, omitting prices, internal figures and any identifying details. Check the description against the frozen offer. Price and optional public terms vary between variants. Unit costs and capacity affect the financial checks.
3. Enter one to twelve hypothetical groups. Give each a behavioral brief, one to 100 profiles across the experiment and an assumed percentage. Weights must total 100. Pick one to three trials. The step count equals profiles times one plus profiles times offers times trials. Up to 1,000 steps are allowed. Local inference can retry once. External inference gets one attempt per step. Review the inputs, model and call limit before approval.
4. The worker generates profiles from the group brief and currency. It sends one profile, the shared text, assigned terms and one price per isolated decision. Every trial reuses the profiles and changes the random stream. A simulated customer may buy, defer, choose a competitor, decline or remain uncertain. The server resolves the chosen field to its exact passage. A purchase above the generated profile’s explicit maximum is rejected. Model explanations can still be wrong, so inspect the individual responses.
5. Read the valid counts and exclusions. Within each trial, only profiles with a response for every offer count. Weighted buy share is the sum of group buy rates times group weights. Capped units limit raw matched purchase choices to known capacity. Missing coverage, ties, disagreement, insufficient profiles or trials, and a lack of distinct feasible alternatives withhold a recommendation. A consistent lead is a hypothesis for a human test. The results describe sensitivity to the model and assumptions.
6. Reopen runs through the history selector. Replay recalculates from saved responses. Change weights or contribution costs under the sensitivity controls to test a different assumption without writing over the original. Start a new experiment to generate independent profiles.

A run freezes its version, reviewed facts and source references, audience assumptions, model identity and endpoint fingerprint, prompt version and a fresh random seed. The database stores generated profiles and decisions until project deletion. Reloading or closing a tab leaves the worker running. Cancelling stops further requests and discards any answer still in flight. A call already dispatched counts against the budget. Interrupted jobs pause at service restart. Resume after restoring the same model and prompt version. Fully exhausted steps remain missing. A new approved run is needed for a fresh budget.

## Check a prediction against independent evidence

Open a completed virtual market run and use **Reality check**. Choose eligibility, a response target, a minimum difference in percentage points and an expiry window. Declare whether you will recruit a comparable population. Each freeze captures the offer, model, assumptions and mean simulated buy share before any new answers or count imports. Freeze another check to change the protocol. A historical cutoff is a self-reported boundary for imported periods. The system cannot verify what the model or organizer already knew.

**Blind survey.** Opening the survey creates a revocable link. Share it only with eligible participants. A localhost link works only on the host machine. External participation requires a reachable HTTPS deployment with the API proxied on the same origin and secure cookies enabled. The invitation token travels in the URL fragment and a request header. Keep links private. The form discloses eligibility before consent and shows one assigned description and price afterward. It hides the simulation, other offers and private economics.

Assignment randomly selects among the least-filled offers and stays fixed per browser cookie. One assignment consumes one place. A different browser or cleared cookie can produce a second assignment. This is suitable for a limited study with trusted participants. Use verified participant recruitment and rate limits for public research. The organizer can read submitted comments. Avoid collecting identifying details. Deleting the project deletes checks, assignments and responses.

**Scoring.** Refresh the check to retrieve responses. Only buy choices count as positive. Missing responses are reported separately. The target counts completed responses. Unfilled or abandoned places can leave a check inconclusive. Rate gaps are shown only for audiences the organizer declares comparable. The report compares mean absolute error with a simple forecast that assigns the simulated baseline rate to every offer. The lead rule uses the chosen minimum difference and non-overlapping 95% Wilson intervals as a conservative descriptive screen. It does not correct selection bias, verify representativeness or measure sales.

**Observed behavior.** Import a UTF-8 CSV with header `variant_id,exposures,events`. Use the numeric IDs from the table, one row per offer, one eligible exposure per person and at most one event per exposure. Record the source, completed date range and the measured event. Imports are append-only, capped at 32 KiB per file and 30 sets per check. These rates remain separate from stated intent. The downloadable text brief includes assumptions, outcomes, comparison limits and scoring rules. It omits the invitation token and individual comments.

## Research an offer and explore alternative scenarios

Open **Market lab** on a completed virtual market run. Select a starting trial and provide a public query and at least one evidence source. Keep the round count at one for research without further customer calls. Review external requests, model identity and the inference limit before approving. Research and simulation require the API’s configured analysis model.

| Source | Data requested | Interpretation |
| --- | --- | --- |
| Public URLs | Up to four user-selected pages | Static excerpts and literal price mentions. Review billing terms and currency. |
| Google News RSS | Query and optional two-letter country | Headline signals and publication dates. Coverage varies by region. |
| Apple App Store | Query and two-letter storefront country | Software listings and download prices. Subscriptions may differ. |
| World Bank | Two-letter country and indicator code | Latest available observations with their reporting years. Annual data may lag current conditions. |
| Brave Search | Query and optional country | Web results and excerpts. Set `BRAVE_SEARCH_API_KEY` on the API server only. Provider charges or quotas may apply. |

The public feeds and direct pages require no configured search key. Use public terms and URLs without credentials. A new approved study requests current sources. Saved studies preserve captured excerpts, timestamps and gaps. Provider restrictions, timeouts and missing results are shown as gaps. Price mentions are candidates. Review currency, product and period before using a price as a competitor assumption. Foresight retains its original citation and does no foreign exchange conversion.

### Agent workflow

Five roles share the analysis model. Market research interprets public signals, competition identifies alternatives and audience intelligence proposes a behavioral segment. Each of those roles requires a reference to a retrieved excerpt. Inspect the source because a valid reference does not guarantee the interpretation. Accepting a segment starts an editable experiment draft. You still supply profile counts and audience weights.

The critic reviews the findings, constraints and scenario results. Strategy uses that critique to propose another experiment and select OpenUI highlights. Both receive a snapshot of the latest reality check for this run when available, including aggregate survey counts and up to two recent imported outcome sets. Individual survey comments are excluded. The model receives bounded excerpts from up to eight sources and a subset of large price searches. The full stored results remain inspectable. No agent can change a public price or contact customers.

### Scenario mechanics

- Choose up to five rounds, including the saved first exposure. Customer order, profiles and random streams are matched across paths. Each later round re-exposes nonbuyers. A fulfilled buyer counts once. A customer blocked by known capacity stays waitlisted. Unknown capacity leaves buy choices uncapped.
- The control repeats the original offer. A hypothetical competitor can hold price, match a cheaper offer or undercut it by a chosen percentage. This rule applies separately to each offer. The competitor price is a scenario assumption.
- Peer exposure defaults to zero. A reproducible directed connection from each viewer to each other member of their group is drawn per round using the selected probability. The viewer sees only aggregate prior purchases among connected peers. Enabling both mechanisms evaluates control, competitor alone, peers alone and both. There are at most 1,000 follow-up decisions and five agent steps, with a retry allowed only in local mode. A missing decision suppresses the corresponding share and path lead.
- Shares combine group purchase rates using the original hypothetical weights. A reversal compares the final leader with the control in the same round. These are conditional simulations. They do not establish real causal effects. Use independent evidence before acting.
- Optional price search uses each offer’s unit cost and capacity with user-supplied fixed costs, profit target, price bounds, increment and up to 20 sales volumes. It enumerates up to 32 grid prices per combination. Larger grids use the monotonic profit threshold and evaluate the bounding prices and endpoints. Inspect the evaluated prices and net amounts. Missing costs or capacity block that combination. Volumes are assumptions.
- Study history persists separately from the original simulation. Cancel stops subsequent model calls. A request already in flight can finish. Interrupted studies can resume with the same model and pipeline version. Deleting the project deletes its studies.

## From a company name to a decision

1. Enter a company and select **Build profile**. Optionally add an official page or two-letter country. The saved draft cites Wikipedia, news and any supplied page. After the profile is ready, the current offer and audience stay collapsed unless they need editing.
2. Describe the decision. Leave the study at 100 personas, one matched trial and the playbook on. If willingness to pay matters, switch on **Price this decision** and enter the currency, current price, proposed price and a planning volume. Foresight does not invent those amounts. Costs and capacity stay optional.
3. Select **Run simulation**. When the run finishes, the workspace opens on the six-tab report, starting at Company Intel. Review, approval, recorded tables and the pricing calculator stay hidden until **Open advanced workspace**.
4. Proceed remains locked behind repeat trials. A complete one-trial run can return Pivot when the proposed offer clearly loses and revised terms exist. **Re-simulate revised strategy** keeps the audience fixed.
5. The worker generates each profile once, then evaluates both offers twice. With N profiles the initial study uses 5N logical simulation steps. Cloud workers can generate up to two profiles from the same group together. Each response to an offer remains independent. Research, audience design, optional web search, embedding batches, diagnosis and strategy incur additional calls. The execution panel separates recorded stage time, remote calls and reported charges. A subtotal with missing prices is incomplete. Concurrent request durations overlap. Remote calls are reserved before dispatch. An interruption may leave missing results or an unavailable analysis stage.
6. Inspect the six report tabs. Segment weights are assumptions. Names, habits, reactions and willingness to pay are simulated. Age bands and income require aggregate evidence from research or supplied observations. Location represents the selected market. A dated company NPS observation must pass attribution checks. The comparison is descriptive and source quality still requires review.
7. The playbook can propose proceeding to validation, a pivot, stopping or withholding judgment. A tie or inconsistent leader prevents a recommendation. A single complete trial cannot Proceed. In priced studies the contribution ranking assumes one sale per simulated positive choice, uses only offers within the contribution capacity threshold and requires known costs. It cannot estimate actual profit.
8. **Re-simulate revised strategy** submits the displayed pivot terms. Check for unintended changes first. The worker keeps the audience, baseline and unchanged responses fixed. Only the revised offer receives fresh decisions. Each distinct approved terms or price revision creates at most one child study. Reopening that revision is free. Compare trial deltas, inspect changed responses and follow the link back to the previous study. The workflow never automatically starts the next paid revision.

## Customer evidence and profile screening

Quick purchase and retention runs can use a dated company-wide customer breakdown when the reported shares total 100% and the source matches the selected market. Foresight samples that mix independently of the proposed behavioral groups. Sample size stays unknown for percentages. Check the saved excerpt for scope. Age, location, annual income and revenue per user remain absent where the evidence does not support them. National statistics never stand in for company observations.

Before cloud decisions, Foresight compares descriptions of each profile's goal, constraint, alternative, habits and pain point. It flags identical descriptions, token overlap of at least 85% by Jaccard similarity, or embedding cosine similarity of at least 0.96. These are screening heuristics. The dashboard reports when only wording checks ran. The worker uses remaining approved headroom to replace duplicates and screens replacements again. Unresolved duplicates are excluded, leaving a partial study. A pivot reuses the screened audience.

## Pricing a launch

Enable price optimization for a purchase study or save a priced comparison. Enter current unit sales, currency, prices, unit costs and capacity for a consistent period. Keep explicit prices out of the change description. Company financials give context only. Set FORESIGHT_SEC_CONTACT to an identifiable email to enable SEC filing retrieval. Review currency, fiscal dates, scope and the original filing before interpreting changes.

With two or more trials, the playbook screens simulated willingness-to-pay thresholds against the contribution floor, capacity and any selected revenue constraint. Unknown willingness to pay contributes no assumed purchase. Segment estimates expose different preferences. The shared price must improve the modeled contribution in every trial. Approving a price rerun changes only that offer's price and requests fresh responses for it. A separate terms revision keeps prices fixed. Compare the resulting decisions with actual outcomes before changing a public offer.


## Recovering a partial study

Use **Review recovery for missing responses** on the original study. Review the new maximum call count and approve the recovery. This saves a separate run, reuses valid answers and fills only missing slots. A replacement profile receives fresh decisions for each offer and trial. The original study remains available. Each recovery shows its own costs, so add the preceding run when reporting total cost. An interrupted in-flight request may still incur a charge. A completed simulation with an unavailable diagnosis or strategy can retry that stage from its report tab.
