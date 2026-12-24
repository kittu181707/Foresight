# Foresight

## What happens if we change the offer?

Foresight lets a team test a business decision, see whether a single simulated customer could change the result, then compare the original prediction with real behavior.

Small teams often have a spreadsheet for pricing and a separate pile of customer comments. A cheaper plan can attract interest and still require more sales than the team can serve. A popular feature can matter to one audience and leave another cold. Foresight puts the financial threshold, the simulated response and an independent check in one experiment.

## How it works

Bring a company, an idea or a product page. Review evidence, confirm the baseline and create alternatives. The same simulated profiles see each offer in isolation. Foresight calculates results from the recorded choices and shows which customers switched, what they cited and which alternatives meet the team's constraints. The team can freeze a prediction before collecting blind survey answers or importing measured signups and purchases.

We took inspiration from [Oracus AI](https://devpost.com/software/oracus-ai) and its focus-group workflow. Our implementation emphasizes matched experiments, a binding financial constraint, competitor and peer scenarios, and preserving the original forecast when independent evidence challenges it.

## Suggested live walkthrough

1. Bring a public product page that permits research. Inspect one source and confirm the actual offer.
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
