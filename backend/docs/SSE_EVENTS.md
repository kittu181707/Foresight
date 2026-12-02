# Market Mirror — SSE Events Contract

Endpoint: `GET /api/runs/{run_id}/stream` (`text/event-stream`)

All events follow standard Server-Sent Events framing:

```text
event: <event_name>
data: <json_payload>
```

Keep-alive comments (`: keep-alive`) are emitted every 20s when idle. Reconnecting clients receive replayed buffered events from `RunEventBus` (bounded to the last 50 runs, evicted 300s after `complete` or `error`).

---

## 1. `agent_started`
Emitted whenever an orchestrator stage or agent begins executing.

```json
{
  "agent": "Researcher | PersonaArchitect | Panels | Skeptic | Analyst | Strategist | ConfirmationPass",
  "round": 0,
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "blind_personas": true,
  "variant": "Original Strategy (Round 0)"
}
```
*(Optional fields like `trace_id`, `blind_personas`, and `variant` appear on the relevant agent.)*

---

## 2. `tool_call`
Emitted before invoking any tool registered in `ToolRegistry`.

```json
{
  "agent": "Researcher",
  "tool": "fetch_fundamentals",
  "round": 0,
  "input": "{'ticker': 'NFLX', 'as_of_date': None}"
}
```

---

## 3. `tool_result`
Emitted after a tool completes, or when structured stage artifacts are ready.

### Standard Tool Result
```json
{
  "agent": "Researcher",
  "tool": "fetch_fundamentals",
  "round": 0,
  "latency_ms": 412.5,
  "output": "FinancialBaseline(keys=['ticker', 'as_of_date', ...])",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

### Researcher Stage Payload (`tool: "company_intel_ready"`)
```json
{
  "agent": "Researcher",
  "tool": "company_intel_ready",
  "round": 0,
  "company_profile": { "company_name": "...", "ticker": "...", "is_public": true, "citations": [] },
  "financial_baseline": { "ticker": "...", "current_price": 120.0, "pe_ratio": 31.5, "history_days": 252, "is_short_history": false }
}
```

### Persona Architect Payload (`tool: "personas_ready"`)
```json
{
  "agent": "PersonaArchitect",
  "tool": "personas_ready",
  "round": 0,
  "count": 24,
  "archetypes": [],
  "personas": []
}
```

### Confirmation Pass Payload (`tool: "confirmation_pass"`)
```json
{
  "agent": "ConfirmationPass",
  "tool": "confirmation_pass",
  "round": 1,
  "confirmation": {
    "run_count": 2,
    "round0_mean": -8.4,
    "winner_mean": 19.2,
    "confirmed_delta": 27.6,
    "confirmed": true
  }
}
```

---

## 4. `reaction_batch`
Emitted as each micro-batch (or missing-ID retry batch) completes.

```json
{
  "agent": "CustomerPanel | InvestorPanel",
  "round": 0,
  "panel_type": "customer | investor",
  "count": 8,
  "reactions": [
    {
      "persona_id": "uuid",
      "panel_type": "investor",
      "sentiment_score": 0.45,
      "sentiment_label": "positive",
      "action_intent": "adopt_or_buy",
      "willingness_to_pay_delta_pct": 0.0,
      "cited_metrics": ["pe_ratio=31.5", "gross_margin=0.62"],
      "reasoning": "..."
    }
  ]
}
```

---

## 5. `warning`
Emitted on degraded external data sources, low coverage (`< 85%`), unknown/duplicate ID drops, Skeptic LLM critique errors, budget cutoffs, skipped confirmation passes, or when no variant satisfies a user constraint.

```json
{
  "agent": "CustomerPanel | InvestorPanel | Researcher | Skeptic | ConfirmationPass | Orchestrator",
  "round": 0,
  "tool": "web_search",
  "panel_type": "customer",
  "error_type": "TimeoutError",
  "coverage_pct": 75.0,
  "message": "Human-readable warning description."
}
```
*(Fields `round`, `tool`, `panel_type`, `error_type`, and `coverage_pct` are included when applicable.)*

---

## 6. `critique`
Emitted per panel after the Skeptic audits (and, if rejected, re-audits) that panel.

```json
{
  "round": 0,
  "variant": "Original Strategy (Round 0)",
  "panel_type": "investor",
  "audit_mode": "rules_only | rules_plus_llm",
  "passed": false,
  "re_audit_passed": true,
  "audit_unresolved": false,
  "polarization_ratio": 0.88,
  "duplicate_ratio": 0.0,
  "missing_citation_count": 2,
  "contradiction_flags": [],
  "summary": "[investor] Skeptic flagged issues: ... | Re-audit: PASSED",
  "rejected_persona_ids": ["uuid-1", "uuid-2"]
}
```

---

## 7. `revision`
Emitted when the Strategist proposes revised variants for Round 1 or Round 2.

```json
{
  "round": 1,
  "variants": [
    {
      "id": "uuid",
      "round_num": 1,
      "label": "Grandfathered Loyalty + Annual Lock-In",
      "strategy_text": "...",
      "rationale": "...",
      "constraint_status": "satisfied | violated | unverified",
      "constraint_note": "...",
      "covered_persona_ids": [],
      "coverage_pct": 100.0,
      "audit_unresolved": false,
      "is_winner": false
    }
  ]
}
```

---

## 8. `round_complete`
Emitted at the end of each evaluated round with hydrated `StrategyVariant` objects.

```json
{
  "round": 0,
  "variants": [
    {
      "id": "uuid",
      "round_num": 0,
      "label": "Original Strategy (Round 0)",
      "strategy_text": "...",
      "rationale": "...",
      "constraint_status": "satisfied | violated | unverified",
      "constraint_note": "...",
      "covered_persona_ids": ["uuid-1", "uuid-2"],
      "coverage_pct": 100.0,
      "audit_unresolved": false,
      "customer_metrics": { "nps_style_score": -12.5, "churn_or_sell_risk_pct": 37.5, "..." : "..." },
      "investor_metrics": { "nps_style_score": 40.0, "weighted_sentiment": 0.42, "..." : "..." },
      "alignment": {
        "customer_score": -15.2,
        "investor_score": 38.4,
        "combined_alignment_score": 0.88,
        "score_spread_std": 6.4,
        "ci_95_low": -11.2,
        "ci_95_high": 12.9,
        "quadrant": "Wall Street Friendly / Customer Risky",
        "verdict": "Pivot",
        "summary": "..."
      },
      "themes": [],
      "is_winner": false
    }
  ]
}
```

---

## 9. `complete`
Emitted when the orchestrator finishes (including partial completion on `BudgetExceeded`).

```json
{
  "run_id": "uuid",
  "winner": { "...StrategyVariant with is_winner=true..." },
  "all_variants": [ "...all StrategyVariant records..." ],
  "confirmation": {
    "run_count": 2,
    "round0_mean": -4.2,
    "winner_mean": 21.5,
    "confirmed_delta": 25.7,
    "confirmed": true
  },
  "constraint_warning": "",
  "budget": {
    "calls_used": 18,
    "max_calls": 48,
    "tokens_used": 14200,
    "max_tokens": 220000,
    "elapsed_sec": 34.12,
    "remaining_sec": 175.88,
    "pressure_ratio": 0.375,
    "partial": false,
    "downgrades": []
  },
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```
*(Note: `confirmation` is `null` if skipped due to budget or partial cutoff. `constraint_warning` is `"No variant satisfied the constraint"` if a constraint was given and every variant was `"violated"`.)*

---

## 10. `error`
Emitted on unrecoverable failure; run status is persisted as `"failed"`.

```json
{
  "run_id": "uuid",
  "message": "Scrubbed error description."
}
```
