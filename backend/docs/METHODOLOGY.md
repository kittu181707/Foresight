# Market Mirror — Scoring, Analytics & Validation Methodology

> **Important Notice:** All Market Mirror outputs are **synthetic behavioral simulations**, not empirical customer surveys or financial forecasts. Investor Mode outputs do **not** constitute investment advice.

---

## 1. Heuristic Panel Metrics (`app/agents/analyst.py`)

Every metric in `PanelMetrics` is computed deterministically in Python (`pandas` + `numpy`) from validated `PersonaReaction` objects:

- **`nps_style_score` (Heuristic, `[-100, +100]`):**  
  Computed from synthetic sentiment thresholds rather than a 0–10 survey scale:
  - Promoters: `sentiment_score >= 0.35`
  - Detractors: `sentiment_score <= -0.35`
  - `nps_style_score = ((promoters - detractors) / n) * 100`
- **Action Intents (`%`):** Percentage of reactions classified as `adopt_or_buy`, `hold_or_indifferent`, or `churn_or_sell`.
- **`weighted_sentiment` (`[-1, +1]`):**  
  Weighted mean of `sentiment_score` using persona `revenue_weight`:
  - *Customer weights:* `2.0` (low price sensitivity / loyal), `1.3` (medium), `0.8` (high price sensitivity).
  - *Investor weights:* `3.0` (institutional / fund AUM), `1.0` (retail).
  - These weights are **domain heuristics**, not calibrated empirical elasticities.
- **`polarization_index` (`[0, 1]`):**  
  `min(1.0, std_dev * 0.65 + share(|sentiment_score| >= 0.6) * 0.35)`.

---

## 2. Main Street vs. Wall Street Alignment Score

For each active panel (`customer`, `investor`), the raw panel score (`[-100, +100]`) is a heuristic blend of weighted sentiment and net intent:

```text
raw_panel_score = (weighted_sentiment * 70.0) + ((adopt_or_buy_pct - churn_or_sell_risk_pct) * 0.3)
```

- **Dual-Lens Mode:**  
  `combined_alignment_score = ((customer_score + investor_score) / 2.0) - (0.20 * |customer_score - investor_score|)`  
  The `0.20 * divergence` term is a **heuristic penalty** that rewards strategies surviving *both* panels rather than pleasing Wall Street at the expense of Main Street churn (or vice versa).
  - Quadrants: `Win-Win`, `Wall Street Friendly / Customer Risky`, `Customer Friendly / Margin Risky`, `Lose-Lose`.
- **Single-Panel Mode:**  
  Uses the active panel's score directly with honest single-panel labels (`Customer Favorable` / `Customer At Risk`, or `Investor Favorable` / `Investor Skeptical`).
- **Verdict Rules:**
  - `SelectWinningVariant` is pure (zero mutation).
  - Final labeling never overwrites an `Abandon` verdict.
  - A `Pivot` verdict is upgraded to `Best Trade-Off` **only** when the winning variant beats Round 0 beyond noise (`improved_beyond_noise == true`).

---

## 3. Single-Run Bootstrap vs. Paired Comparison

### Single-Run Bootstrap (`score_spread_std`, `ci_95_low`, `ci_95_high`)
Computed via 80 seeded bootstrap resamples over the personas within a single run (`np.random.default_rng(42)`).
- **What it measures:** Sensitivity of the score to the specific personas sampled in that single run.
- **What it does NOT measure:** Run-to-run stochastic variance of the LLM itself.

### Paired Comparison (`compute_paired_delta`)
When comparing Round 0 against a proposed variant:
1. Restricts both reaction sets to the **exact intersection** of `persona_id`s covered in both runs (`paired_n`).
2. Computes `paired_delta = variant_alignment_on_shared - round0_alignment_on_shared`.
3. Runs a **seeded 200-resample bootstrap over shared personas** (stratified by panel) to produce `[paired_ci_low, paired_ci_high]`.
4. `improved_beyond_noise = (paired_ci_low > 0) and (paired_delta >= settings.min_effect_points)`.
   - `min_effect_points` defaults to `3.0` and is a **configurable heuristic threshold**, not a universal statistical constant.

---

## 4. Winner Confirmation Pass (Mitigating Winner's Curse)

Selecting the maximum score across multiple candidate variants introduces selection bias ("winner's curse"). When remaining call and time budget permit:
1. Both **Round 0** and the **Selected Winner** are re-simulated once on the same persona population using a different deterministic batch shuffle (`shuffle_seed=2`).
2. Each strategy's Run 1 and Run 2 alignment scores are averaged (`round0_mean`, `winner_mean`), yielding `confirmed_delta = winner_mean - round0_mean`.
3. `confirmed = (winner != round0) and (winner_mean > round0_mean) and (confirmed_delta >= min_effect_points)`.
4. If remaining budget does not allow confirmation, `confirmation` is stored as `null`, a `warning` event is emitted, and exports state **`unconfirmed (single run)`**.

---

## 5. Theme Clustering

`cluster_themes` embeds persona `reasoning` strings via Gemini Embeddings (`gemini-embedding-001`, falling back to `TfidfVectorizer` if embeddings are unavailable) and runs `KMeans(n_clusters <= 3, random_state=42)`. The centroid-nearest reaction becomes the representative quote.

---

## 6. Historical Backtest Leakage Caveat

Backtests pass `as_of_date` to `fetch_fundamentals` (bounding Yahoo Finance price history to `<= as_of_date` and suppressing current valuation snapshots) and enforce prompt cutoffs in the `Researcher`. However, **pre-trained LLMs may already possess parametric knowledge of famous historical corporate events and outcomes** prior to their training cutoff. Backtest hit rates must therefore be interpreted alongside this knowledge-leakage caveat.
