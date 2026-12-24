# Foresight

## What happens if we change the offer?

Foresight lets a team test a business decision, see whether a single simulated customer could change the result, then compare the original prediction with real behavior.

Small teams often have a spreadsheet for pricing and a separate pile of customer comments. A cheaper plan can attract interest and still require more sales than the team can serve. A popular feature can matter to one audience and leave another cold. Foresight puts the financial threshold, the simulated response and an independent check in one experiment.

## How it works

Bring a company, an idea or a product page. Review evidence, confirm the baseline and create alternatives. The same simulated profiles see each offer in isolation. Foresight calculates results from the recorded choices and shows which customers switched, what they cited and which alternatives meet the team's constraints. The team can freeze a prediction before collecting blind survey answers or importing measured signups and purchases.

We took inspiration from [Oracus AI](https://devpost.com/software/oracus-ai) and its focus-group workflow. Our implementation emphasizes matched experiments, a binding financial constraint, competitor and peer scenarios, and preserving the original forecast when independent evidence challenges it.

## Suggested live walkthrough

1. Enter a company name and build the profile. Inspect one source, then describe the decision and run the simulation. Use **Start from a brief, URL or file** when the study needs a manual evidence review.
2. Create one controlled alternative. Explain the financial threshold before using a simulated audience.
3. Review the proposed groups and assumptions. Show model identity, workload and data disclosure.
4. Inspect a completed run. Use the population panel to explain a changed choice. If no one switched, show that result. Open a recorded objection and compare weighted interest with feasibility.
5. Compare the control against an explicitly hypothetical competitor response. Show a reversal only if it occurred.
6. Freeze the prediction. Show independently collected results only when available. If the check is empty, explain what evidence would change the decision.

## What to show judges

- **Innovation and creativity**. Start with the proposed business decision. Change one dimension or compare combinations. Open Simulation quality to show whether removing a single customer changes the conclusion.
- **Technical execution**. Trace one weighted result back to the matched choices. Explain how the worker reserves model calls and freezes the offer, evidence and model configuration. Use the [architecture diagram](architecture.md) to show where measured events enter the workflow.
- **Design and experience**. Move from the study preview to an individual decision, then to the executive PDF. Show how a missing input is identified before the run.
- **Presentation and impact**. End with a concrete next action. If a comparable observation window exists, show the error against a flat baseline. If it does not, explain what observation would cause the team to reverse its decision.

## Honest limits

This is decision support. The profiles are fictional, the groups and weights are hypotheses, and preference is distinct from conversion. The model may miss important behavior. An apparently consistent simulation can disagree with people. No independent validation or speed claim should be made without a measured study.

## Demonstrated study and narration

**Opening**
Would a family storage offer attract new buyers, or does it just sound better because we gave it a clearer description? Foresight helps identify what to test before changing an offer.

**Show the evidence**
Open the source for the current iCloud description. The alternative is a hypothetical family plan with a shared archive at USD 4.99 per month. The existing description lacks comparable price and capacity details. Point out this weakness before interpreting the result.

**Show the experiment**
Follow a fictional profile through both offers. Open the second trial and check whether that profile changed its mind. For the completed study, 100 profiles across eight modeled groups produced 400 separate decisions. Weighted purchase intent was 5% versus 64% in the first trial and 6% versus 62% in the second.

**Show the decision**
The advisor recommended a pivot that adds privacy controls. The experiment did not isolate the effect of price, so the practical next step is to give both offers explicit storage and pricing terms. Test a single change with the same audience. Freeze the result before collecting independent responses.

**Close**
A simulation gives the team a question worth testing. A real customer outcome tells the team whether the prediction held up.

### Evidence behind these numbers

The Apple study used public material and live OpenRouter inference. It was a concept comparison with hypothetical weights, not a study of verified Apple customers. No company demographic distribution was available. A news lookup was rate-limited. The proposed offer was hypothetical. Incomplete recommendation responses prevented a full-sample NPS comparison.

The initial browser run retained 92 profiles and 368 decisions in 89.5 seconds. An additional worker pass filled eight profiles and 32 decisions in 29 seconds. It preserved every valid response from the first pass. A separate diagnostic retry took 4.4 seconds. The three passes used 521 provider calls with reported charges totaling approximately USD 0.065. This excludes debugging time, idle intervals and separate development runs. The combined duration is not a one-click benchmark. After incomplete batches, independent profile generation became the default. Do not present these results as a head-to-head speed or accuracy comparison.

### Final browser check

A separate 12-profile run with independent generation completed all 48 offer decisions, clustering, diagnosis and the playbook in 46.4 seconds. All 67 calls reported charges, totaling about USD 0.0108. The browser opened all six report tabs at desktop and phone widths. The smaller study returned Proceed while the recovered 100-profile study returned Pivot. Their audiences and source sets differed. This is a reason to check sensitivity and collect real responses before acting.
