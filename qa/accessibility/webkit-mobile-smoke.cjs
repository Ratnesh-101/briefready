const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { webkit, devices } = require("playwright");

const siteUrl = process.env.SAFARI_SMOKE_URL ?? "https://briefready-flame.vercel.app/";

function assertNoHorizontalOverflow(metrics, state) {
  assert.ok(
    metrics.documentWidth <= metrics.viewportWidth && metrics.bodyWidth <= metrics.viewportWidth,
    `${state} overflows horizontally: ${JSON.stringify(metrics)}`,
  );
}

async function measure(page) {
  return page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    fieldSizingSupported: CSS.supports("field-sizing: content"),
  }));
}

async function main() {
  const browser = await webkit.launch({ headless: true });
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  const pageErrors = [];
  const blockedAnalysisRequests = [];

  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route("**/api/analyse**", async (route) => {
    blockedAnalysisRequests.push(route.request().url());
    await route.abort();
  });

  try {
    await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.getByRole("heading", { name: /Turn vague client messages/ }).waitFor();
    const landing = await measure(page);
    assertNoHorizontalOverflow(landing, "landing");

    await page.getByRole("button", { name: "Bakery website" }).click();
    await page.getByRole("button", { name: "Send and analyse", exact: true }).waitFor();
    const preview = await measure(page);
    assertNoHorizontalOverflow(preview, "masked preview");

    await page.goto(siteUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.getByRole("button", { name: "Take a 60-second guided tour" }).click();
    for (let step = 1; step <= 8; step += 1) {
      await page.getByText(`Step ${step} of 8`).waitFor({ timeout: 5_000 });
      assertNoHorizontalOverflow(await measure(page), `guided-tour step ${step}`);
      await page.getByRole("button", { name: step === 8 ? "Done" : "Next", exact: true }).click();
    }

    const results = await measure(page);
    assertNoHorizontalOverflow(results, "tour results");
    assert.equal(await page.getByRole("heading", { name: "Analysis results", level: 1 }).count(), 1);
    assert.equal(await page.locator(".mobile-action-bar").count(), 1);
    assert.deepEqual(pageErrors, [], "browser reported uncaught JavaScript errors");

    const report = {
      generatedAt: new Date().toISOString(),
      siteUrl,
      browser: "Playwright WebKit (Safari engine)",
      profile: "iPhone 13 emulation",
      userAgent: await page.evaluate(() => navigator.userAgent),
      landing,
      maskedPreview: preview,
      tourSteps: 8,
      results,
      scrollPadding: await page.evaluate(() => ({
        top: getComputedStyle(document.documentElement).scrollPaddingTop,
        bottom: getComputedStyle(document.documentElement).scrollPaddingBottom,
      })),
      pageErrors,
      blockedAnalysisRequests,
    };
    const outputPath = path.resolve(
      process.env.SAFARI_SMOKE_OUTPUT ?? "qa/accessibility/webkit-mobile-results.json",
    );
    await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(JSON.stringify({ ...report, outputPath }, null, 2));
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
