import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import {
  names,
  catalog,
  plan,
  program,
  selection,
  withPin,
} from "../app/catalog";
import { Panels } from "../app/workspace";

test("only bounded, distinct catalog references reach the compiler", () => {
  for (const panels of [
    [],
    ["Navigate"],
    ["PriceFloor", "PriceFloor"],
    names,
    ["CapacityCheck()", "PriceFloor"],
  ]) {
    assert.equal(plan.safeParse({ metric: "revenue", panels }).success, false);
  }
  assert.throws(() => program(["Fetch" as never]));
  assert.equal(
    plan.safeParse({ metric: "revenue", panels: ["PriceFloor"], amount: 1 })
      .success,
    false,
  );
  assert.equal(
    selection.safeParse({
      catalog: 0,
      metric: "revenue",
      panels: ["PriceFloor"],
      table: false,
      pin: null,
    }).success,
    false,
  );
  assert.deepEqual(
    withPin(["PriceFloor", "CapacityCheck", "CostBreakdown"], "VariantGrid"),
    ["VariantGrid", "PriceFloor", "CapacityCheck"],
  );
});
test("real OpenUI renderer binds every registered panel to supplied comparison data", () => {
  const metric = {
    unit: "37.42",
    at_volume: "37.42",
    required: 1,
    status: "Within capacity",
    floor: "37.42",
    shortfall: "0.00",
  };
  const data = {
    mode: "contribution" as const,
    pin: null,
    toggle: () => {},
    inputs: {
      units: 1,
      currency: "EUR",
      baseline: { price: "37.42", cost: "0", capacity: 1 },
      variants: [],
    },
    rows: [
      {
        name: "Bound offer",
        changes: [],
        contribution: metric,
        revenue: metric,
      },
    ],
  };
  for (const items of [names.slice(0, 3), names.slice(3)]) {
    const html = renderToStaticMarkup(
      <Panels
        data={data}
        items={items}
        fail={() => assert.fail("Renderer rejected the program")}
      />,
    );
    for (const item of items) assert.ok(html.includes(catalog[item][0]), html);
    assert.match(html, /Bound offer/);
    assert.match(html, /37.42/);
  }
});
