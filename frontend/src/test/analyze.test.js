import { afterEach, expect, it, vi } from "vitest";
import analyze from "../../api/analyze.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("returns preliminary scores without inventing paired evidence or a confirmation", async () => {
  vi.stubEnv("AWS_BEARER_TOKEN_BEDROCK", "");
  vi.stubEnv("GEMINI_API_KEY", "fixture");
  const baseline = { sector: "Software" };
  const reaction = { persona_id: "p1", sentiment_score: 0.5, action_intent: "adopt_or_buy" };
  const simulation = {
    personas: [{ id: "p1", panel_type: "customer" }],
    round0_reactions: [reaction, reaction, { ...reaction, persona_id: "unknown" }],
    alternatives: [{ label: "Pilot", strategy_text: "Offer the new plan to volunteers.", reactions: [reaction] }],
  };
  const responses = [baseline, simulation];
  const provider = vi.fn(async (url) => ({
    ok: true,
    json: async () => url.includes("/finance/search") ? {} : ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(responses.shift()) }] } }],
    }),
  }));
  vi.stubGlobal("fetch", provider);
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };

  await analyze({ method: "POST", body: {
    company_name: "TestCo", mode: "customer", scenario_text: "Introduce an annual tier.",
    user_constraint: "Keep the free tier available.",
  } }, res);

  expect(res.status).toHaveBeenCalledWith(200);
  const { detail, compare } = res.json.mock.calls[0][0];
  expect(detail.reactions).toHaveLength(1);
  expect(detail.run.confirmation).toBeNull();
  expect(compare.verdict_reliability.status).toBe("unconfirmed");
  expect(compare.deltas).toMatchObject({ paired_n: 0, paired_ci_low: null, paired_ci_high: null, improved_beyond_noise: false });
  expect(compare.winner.constraint_status).toBe("unverified");
  expect(compare.winner.alignment.score_spread_std).toBeNull();
});
