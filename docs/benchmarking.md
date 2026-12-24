# Benchmarking Foresight against Oracus

Use two separate comparisons: (1) 100 identical synthetic profiles reacting to one offer, and (2) a full two-offer decision with the same brief, eligibility, deadline and outcome. Keep the four-cell demo (two offers across two trials) separate. The historical 122.9 seconds excluded idle/debug time and included manual recovery and diagnostic retries; it is not a native clean-run baseline. Oracus's public timing and price are creator-reported, not measurements to put in this ledger.

From the API directory, run:

```text
python -m foresight.benchmark ledger.json
```

Register all `scheduled` rows before running: each has `run_id`, `engine` and a list of unique decision-cell IDs in `cells`. Use a separate ledger for each lane and `mode` (`live` or `replay`). Each terminal result in `runs` carries its scheduled `run_id`, `state`, boolean `report_ready`, end-to-end `elapsed_seconds`, `decisions` entries (`cell`, `result` of accept/decline/defer, and `source` equal to mode), and `attempts` entries (globally unique `attempt_id`, `billing` of charged/not_charged/unknown, and `usd` for charged attempts only). Count all provider stages and failed or recovered attempts; preserve wait time. Record unresolved charges as unknown, not as zero. A missing scheduled result counts as incomplete and precludes a cost-per-report claim. A fully covered run only passes when its full report is ready.

Start with the existing refill behavior. Optionally vary `FORESIGHT_REFILL_THRESHOLD` in a local experiment: unset uses half the worker width; zero drains a whole wave; width minus one refills after each completion. Keep concurrency fixed. Check rate limits, readiness, and billed attempts before adopting a faster setting. No production change follows from replay speed.

Predictive superiority requires matching the specific real-world outcome and evaluating frozen forecasts against independently observed events on entire held-out campaigns. Do not treat synthetic acceptance as an estimate of paid conversion without calibration. Replay and creator-reported numbers cannot establish a performance or predictive win.

## Observed outcomes

`python -m foresight.holdout manifest.json predictions.json reveal.json` scores registered forecasts and preserves missing engines and incompatible outcomes. Commit to the canonical observation reveal with a fresh secret nonce before giving the brief to a forecaster, then exclude the reveal, nonce and outcome sources from that brief. The commitment checks the data, not the authenticity of timestamps. Keep retrospective cases labeled and use multiple prospectively frozen studies to claim an accuracy advantage.

A useful retrospective check is the published randomized [ZipRecruiter field experiments](https://knowledge.uchicago.edu/records/tksta-hvw75): 24% and 17% prior first-month paid conversion at the two prices, 23% and 15% in the held-out period. The prior-by-arm baseline is about 1 point of lift error. These are rounded aggregate rates, not invented customer counts. Simulated intent is not paid conversion.
