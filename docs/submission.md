# Foresight

## Why I built it

I wanted to answer a fairly simple question. If I change an offer, who might change their mind, and can the business actually support the new terms?

I kept thinking about how I would check that as a small team. I might have pricing in a spreadsheet and customer feedback in another document. A cheaper plan could get more interest and still require more sales than I can support. I wanted to see those constraints alongside the reactions before deciding what to test.

## How I use it

I start with a company, an idea or a product page. I review the sources, confirm the baseline and write the alternatives. I use the same simulated profiles for each offer so I can follow an individual choice across the comparison.

From there I can inspect the recorded choices, see who switched and read the objections. If I have the financial inputs, I can check which alternatives meet the constraint I entered. I can also freeze the prediction before collecting blind survey responses or importing measured signups and purchases.

I added competitor and peer scenarios so I can challenge the recommendation. I wanted to keep the original forecast visible when later evidence disagrees with it.

## What I’ll show in the demo

1. I’ll build a company profile and open one of its sources. I can also start from a brief, URL or file when I want to review the evidence manually.
2. I’ll create one controlled alternative and enter the financial constraint. I’ll show the threshold before running the simulation.
3. I’ll review the proposed groups, assumptions, model and workload with the data disclosure visible.
4. In a completed run, I’ll open the population panel and follow a profile across the offers. If nobody switched, I’ll show that result. I’ll open an objection and compare weighted interest with feasibility.
5. I’ll try a hypothetical competitor response and show whether it changes the decision.
6. I’ll freeze the prediction and open the validation view. If there’s no independent result yet, I’ll explain what I’d need to collect before changing the decision.

## A few things I want to show along the way

- For the idea, I’ll change one part of the offer and open Simulation quality to see whether removing a single profile changes the conclusion.
- For the implementation, I’ll trace a weighted result back to the matched choices. I’ll show how I reserve model calls and freeze the offer, evidence and model configuration. The [architecture diagram](architecture.md) shows where measured events enter the flow.
- For the interface, I’ll go from the study preview to an individual decision and then the executive PDF. I’ll point out where I surface missing inputs before a run.
- For the outcome, I’ll end with the next test I’d run. Where I have a comparable observation window, I’ll show the error against a flat baseline. Otherwise I’ll explain what result would make me reverse the decision.

## What I can conclude

The profiles are fictional and the group weights are assumptions. A stated preference in the simulation is different from a purchase. Even a consistent result can disagree with what people do. I’d need independent observations to make an accuracy claim, and a measured run to make a speed claim.

## The Apple study I’ll walk through

Would a family storage offer attract new buyers, or did I just give the alternative a clearer description? That’s the first thing I want to check.

I’ll open the source for the current iCloud description. I used a hypothetical family plan with a shared archive at USD 4.99 per month as the alternative. The existing description didn’t give me comparable price and capacity details. I’ll keep that gap visible when I show the result.

I’ll follow a fictional profile through both offers, then open the second trial to see if its choice changed. In the completed study, I had 100 profiles across eight modeled groups and 400 separate decisions. Weighted purchase intent was 5% versus 64% in the first trial and 6% versus 62% in the second.

The advisor suggested a pivot that adds privacy controls. I couldn’t isolate the effect of price from this comparison. My next test would give both offers explicit storage and pricing terms, change one dimension and use the same audience. I’d freeze the result before collecting independent responses.

## How I got those numbers

I used public material and live OpenRouter inference for the Apple concept comparison. I didn’t have a verified demographic distribution for Apple customers, so I used hypothetical weights. A news lookup hit a rate limit. Incomplete recommendation responses also prevented a full-sample NPS comparison.

The first browser run kept 92 profiles and 368 decisions in 89.5 seconds. I ran an additional worker pass to fill the remaining eight profiles and 32 decisions in 29 seconds. It kept the valid responses from the first pass. A separate diagnostic retry took 4.4 seconds.

Across those three passes I recorded 521 provider calls and approximately USD 0.065 in reported charges. That excludes debugging, idle time and separate development runs. I wouldn’t use the combined time as a one-click benchmark. After the incomplete batches, I made independent profile generation the default.

## Final browser check

I also ran a separate 12-profile study with independent generation. It completed all 48 offer decisions, clustering, diagnosis and the playbook in 46.4 seconds. All 67 calls reported charges, totaling about USD 0.0108. I opened all six report tabs at desktop and phone widths.

The smaller run returned Proceed and the recovered 100-profile run returned Pivot. The audiences and source sets differed. I’d check sensitivity and collect real responses before acting on either result.
