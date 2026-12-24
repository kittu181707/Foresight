import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("blank workspace to sourced and confirmed decision", async ({
  page,
}, testInfo) => {
  const name = "Pass " + randomUUID().slice(0, 8);
  const activePrice = String(Math.floor(Math.random() * 100) + 20);
  const shot = async (n: string) => {
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(n + ".png"),
      fullPage: true,
    });
  };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Test the market before you launch." }),
  ).toBeVisible();
  await shot("home");
  await page.getByText("Start from a brief, URL or file").click();
  await page
    .getByLabel("What are you deciding?")
    .fill("Should we expand " + name + "?");
  await page
    .getByLabel("What does success look like?")
    .fill("Keep the larger class affordable");
  await button("Create project").click();
  await expect(
    page.getByRole("heading", { name: "Review the facts" }),
  ).toBeVisible();
  await expect(button("Confirm baseline")).toBeDisabled();
  await page
    .getByLabel("Brief", { exact: true })
    .fill(
      "Offer: " +
        name +
        "\nAudience: Weekend visitors\nPrice: EUR " +
        activePrice +
        "\nCapacity: 45 places",
    );
  await button("Add source").click();
  await page.getByTitle(name, { exact: true }).click();
  await page.getByTitle("EUR " + activePrice).click();
  await expect(page.locator("mark")).toHaveText("EUR " + activePrice);
  await page.getByLabel("Cost per unit").fill("EUR 8");
  await button("Save draft").click();
  await expect(button("Save draft")).toBeDisabled();
  await expect(page.getByRole("status")).toHaveCount(0);
  await shot("review");
  await button("Confirm baseline").click();
  await expect(
    page.getByRole("heading", { name: "Confirmed baseline" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Confirmed baseline" }),
  ).toBeVisible();
  await expect(page.getByText("Assumption", { exact: true })).toHaveCount(1);
  await expect(
    page.locator(".facts").getByText("Unknown", { exact: true }),
  ).toHaveCount(5);
  await button("Source 1").last().click();
  await expect(page.locator("mark")).toHaveText("EUR " + activePrice);
  await button("All projects").click();
  await expect(
    page
      .getByRole("button", { name: "Should we expand " + name + "?" })
      .getByText("Confirmed", { exact: true }),
  ).toBeVisible();
  await page.getByText("Should we expand " + name + "?").click();
  await button("Edit baseline").click();
  await page.getByLabel("Price", { exact: true }).fill("EUR 19");
  await button("Confirm baseline").click();
  await expect(page.getByText("Assumption", { exact: true })).toHaveCount(2);
  page.on("dialog", (d) => d.accept());
  await button("Delete project").click();
  await expect(
    page.getByRole("heading", { name: "Test the market before you launch." }),
  ).toBeVisible();
});
test("blocked public source falls back to a user file", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Start from a brief, URL or file").click();
  await page
    .getByLabel("What are you deciding?")
    .fill("Evaluate " + randomUUID());
  await page.getByLabel("What does success look like?").fill("Test clarity");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Create project");
  await click("URL");
  await page.getByLabel("Public URL").fill("http://127.0.0.1/");
  await click("Add source");
  await expect(
    page.getByRole("alert").filter({ hasText: "accessible" }),
  ).toContainText("publicly accessible");
  await click("Clear pending inputs");
  await click("File");
  const word = randomUUID();
  await page.getByLabel("Source file").setInputFiles({
    name: "offer.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("Product: " + word),
  });
  await click("Add source");
  await page.getByTitle(word, { exact: true }).click();
  await click("Confirm baseline");
  await expect(
    page.getByRole("heading", { name: "Confirmed baseline" }),
  ).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await click("Delete project");
  await expect(
    page.getByRole("heading", { name: "Test the market before you launch." }),
  ).toBeVisible();
});

test("price comparison with two persistent versions", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByText("Start from a brief, URL or file").click();
  await page
    .getByLabel("What are you deciding?")
    .fill("Evaluate " + randomUUID());
  await page.getByLabel("What does success look like?").fill("Cover costs");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Create project");
  await page
    .getByLabel("Product or offer", { exact: true })
    .fill("Studio rental");
  await click("Confirm baseline");
  const fill = (name: string, v: string) =>
    page.getByLabel(name, { exact: true }).fill(v);
  await fill("Currency", "INR");
  await fill("Baseline sales", "80");
  await fill("Baseline Unit price", "499");
  await fill("Baseline Unit cost", "199");
  await fill("Baseline Capacity", "100");
  await click("Lock baseline");
  await click("Copy baseline to variant 1");
  await fill("Variant 1 Unit price", "399");
  await expect(page.getByText("Exceeds capacity")).toBeVisible();
  await expect(page.getByText("120", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath("compare.png"),
    fullPage: true,
  });
  await click("Save comparison");
  const sections = page.getByRole("navigation", { name: "Decision sections" });
  await sections.getByRole("button", { name: "Market", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Virtual market" }),
  ).toBeInViewport();
  await expect(sections.getByRole("button", { name: "Research", exact: true })).toBeVisible();
  await sections.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Compare offers" }),
  ).toBeInViewport();
  await page.getByLabel("Choose panel manually").selectOption("CapacityCheck");
  await expect(page.locator(".decisionCard")).toContainText("120 sales");
  await click("Show full table");
  await click("Return to working copy");
  await click("Unlock baseline");
  await fill("Baseline sales", "60");
  await expect(page.getByText("90", { exact: true })).toBeVisible();
  await click("Save comparison");
  await expect(page.getByText("Return to working copy")).toBeVisible();
  await page.reload();
  await page.getByLabel("Comparison history").selectOption("1");
  await expect(page.getByText("120", { exact: true })).toBeVisible();
  await click("Revenue");
  await expect(page.getByText("101", { exact: true })).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await click("Delete project");
  await expect(
    page.getByRole("heading", { name: "Test the market before you launch." }),
  ).toBeVisible();
});
