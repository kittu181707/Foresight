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
    page.getByText("Your saved projects will appear here."),
  ).toBeVisible();
  await shot("home");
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
  await expect(page.getByText("Unknown", { exact: true })).toHaveCount(5);
  await button("Source 1").last().click();
  await expect(page.locator("mark")).toHaveText("EUR " + activePrice);
  await button("All projects").click();
  await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
  await page.getByText("Should we expand " + name + "?").click();
  await button("Edit baseline").click();
  await page.getByLabel("Price", { exact: true }).fill("EUR 19");
  await button("Confirm baseline").click();
  await expect(page.getByText("Assumption", { exact: true })).toHaveCount(2);
  page.on("dialog", (d) => d.accept());
  await button("Delete project").click();
  await expect(
    page.getByText("Your saved projects will appear here."),
  ).toBeVisible();
});
test("blocked public source falls back to a user file", async ({ page }) => {
  await page.goto("/");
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
  await expect(page.getByRole("alert").filter({hasText:"accessible"})).toContainText("publicly accessible");
  await click("Clear pending inputs");
  await click("File");
  const word = randomUUID();
  await page
    .getByLabel("Source file")
    .setInputFiles({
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
    page.getByText("Your saved projects will appear here."),
  ).toBeVisible();
});
