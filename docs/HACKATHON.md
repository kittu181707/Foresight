# Zyrelyx submission checkpoint

## Product

**Market Mirror is a pricing stress test for teams that need to balance customer retention with investor expectations.** Give it a proposed change and a guardrail (for example, keep the free tier available). Separate synthetic customer and investor panels react to the same proposal. The Strategist tests revised options on the same personas. The report shows the trade-off, the evidence for a proposed change, and what to validate in a pilot.

The differentiator is the workflow: **paired dual-audience evaluation → Skeptic audit → objective-aware selection → confirmation**. A result may be inconclusive. No result is a customer survey, earnings forecast, or investment recommendation.

## What we adopted from Oracus

[Oracus AI](https://github.com/ishan-kshirsagar0-7/Oracus-AI) describes a customer focus group with blind archetypes, deterministic indicators, representative voices, segment diagnostics, and a strategic playbook with re-simulation. The relevant ideas here are the segment brief, showing which objections drove a response, and comparing options in the same workflow. Our dashboard uses its own persona data and metrics. No Oracus source, prompt, design asset, or benchmark was imported into this checkpoint. Oracus used Amazon Nova for the separate Amazon Nova event; Zyrelyx does not require that provider.

## What judges can inspect

- **Architecture and engineering (35%):** The FastAPI flow separates retrieval, persona design, parallel audience panels, audit, deterministic scoring, strategy revision, and confirmation. Agent Trace shows actual execution events, timings, checks, and the trace ID. The full run uses a bounded call/time budget and per-provider circuits. The release has no alternate preview simulation.
- **Originality (25%):** The same strategy is evaluated by two audiences, with a visible customer/investor gap. Retention, investor-score margin proxy, and balance can select different strategies. Showing those differences is more useful than optimizing for consensus alone.
- **Utility and scalability (25%):** Segment Brief ranks up to two segments per audience by synthetic exit intent, with sample sizes and a validation step. Batch evaluation limits model calls; the demo deployment is deliberately single-worker. A production rollout would move durable run state, job limits, and event delivery out of process.
- **Demo clarity (15%):** Open Decision Brief first, then Strategy Comparison for signed score bars and paired evidence, and Agent Trace to show which stages actually ran. Export the same qualified conclusion displayed in the app.

## Demo walkthrough (about 2½ minutes)

1. **Decision:** Enter Anthropic (`ANT`); describe the hypothetical price/packaging change and add “Keep the free tier available.” State explicitly that this is not an Anthropic plan.
2. **Execution:** Start the dual panel with Balanced priority. Show market retrieval, blind persona design, customer and investor reactions, any actual Skeptic findings, and the Strategist revision. A pre-recorded walkthrough may cut the wait; identify the cut.
3. **Result:** Show the two scores before the combined score. Compare the original and revised options, then point to the paired interval and confirmation. Only claim that an improvement repeated if that specific run passed. If the result is inconclusive, show the reason rather than swapping labels.
4. **Decision next step:** Open Segment Brief and explain the specific cohort to test. Measure actual retention, uptake, and contribution margin in a pilot.

## Verified local run

The checkpoint's full FastAPI run (`18f9cf3f-8e51-4c21-b9c9-add535094e98`, Dec 4) completed the hypothetical ANT case with **16 personas, 3 strategies, 17 model calls, and 99.79 seconds of engine time** on `gemini-3.5-flash-lite`. “Enterprise-Led Monetization with Consumer Buffer” moved customer score **−20.03 → +32.84** and investor score **+0.45 → +15.65**. Paired lift was **+34.70** points with a 95% synthetic interval **[+10.05, +60.58]** (`n=16`). A fresh panel pass on the same personas produced **+41.05** points; it passed the repeat check, and the selected strategy passed the free-tier guardrail check. This is a trace of one local execution; the public deployment must pass its own smoke test.

The release branch also completed a **local Gemini-only** run (`84ec36b7-69d6-4012-9111-7842e203a034`) in **106.25 seconds** including API and report retrieval. Both evaluated revisions linked to observed objections. Only the selected revision was repeated; its second-pass lift was **+37.70 points** and the first-pass paired interval was **[+19.71, +68.20]**. The run returned and exported a four-metric Pilot Plan. This does not verify Bedrock or a hosted deployment.

## Deployment and submission gate

Point `VITE_API_BASE_URL` at the Render FastAPI HTTPS origin, set explicit `CORS_ORIGINS`, and verify that the public run shows **FastAPI agent review**, streams Agent Trace, reaches a final result, and exports the same verdict. Follow the [backend deployment guide](../backend/docs/DEPLOYMENT.md) and [Render blueprint](../render.yaml). Claim Bedrock only after the Bedrock-only smoke passes and a hosted run records the provider it used.

According to the official [overview](https://zyrelyx-global-ai-hackathon.devpost.com/) and [rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules), the sprint is Dec 1–7, 2026, and the deadline is **Dec 7, 05:00 UTC / 10:30 IST**. Confirm student/team eligibility, register all team members, credit external components, and submit the public source, working deployment, and technical walkthrough. Do not present the small historical sanity check or Netflix repeatability reference as predictive validation.
