#!/usr/bin/env node
/**
 * qa/proof/rules-only.mjs
 *
 * Proof that the app falls back to rules-only analysis when the AI backend
 * fails. All `/api/*` traffic is stubbed via Playwright route interception:
 *
 *   Scenario A — HTTP 500                → banner shown, "Try AI again" ENABLED
 *   Scenario B — HTTP 429 + Retry-After  → banner shown, "Try AI again" DISABLED
 *
 * Each scenario runs at 390x844 (mobile) and 1280x800 (desktop); screenshots
 * are saved into ../briefready-r3/proof/.
 *
 * Usage:
 *   node qa/proof/rules-only.mjs [targetUrl]   # default: http://localhost:4173
 *
 * Exit code: 0 when every check passes, 1 otherwise.
 */

import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const TARGET_URL = process.argv[2] || "http://localhost:4173";

// Resolved against the current working directory (repo root when launched
// via `node qa/proof/rules-only.mjs`).
const OUT_DIR = path.resolve(process.cwd(), "..", "briefready-r3", "proof");

const VIEWPORTS = [
  { label: "390", width: 390, height: 844 },
  { label: "1280", width: 1280, height: 800 },
];

const SCENARIOS = [
  {
    id: "500",
    title: "Scenario A: HTTP 500 → rules-only fallback",
    screenshotName: (vp) => `rules-only-500-${vp}.png`,
    // Every /api/* request is answered with this canned response.
    fulfill: {
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "Internal Server Error" }),
    },
    expectTryAgainDisabled: false,
  },
  {
    id: "429",
    title: "Scenario B: HTTP 429 (Retry-After: 30) → rules-only fallback",
    screenshotName: (vp) => `rules-only-429-${vp}.png`,
    fulfill: {
      status: 429,
      headers: { "Retry-After": "30" },
      contentType: "application/json",
      body: JSON.stringify({ error: "Too many requests" }),
    },
    expectTryAgainDisabled: true,
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Wait until the locator is visible; resolves false on timeout. */
async function waitForVisible(locator, timeoutMs = 5_000) {
  try {
    await locator.waitFor({ state: "visible", timeout: timeoutMs });
    return true;
  } catch {
    return false;
  }
}

/** Poll until the locator's disabled state matches `expected` (or timeout). */
async function waitForDisabledState(locator, expected, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if ((await locator.isDisabled()) === expected) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// ---------------------------------------------------------------------------
// Scenario runner
// ---------------------------------------------------------------------------

/**
 * Runs one scenario at one viewport in a fresh browser context.
 * @returns {Promise<boolean>} true when all checks pass.
 */
async function runScenarioAtViewport(browser, scenario, viewport) {
  const runLabel = `${scenario.title} @ ${viewport.width}x${viewport.height}`;
  console.log(`\n▶ ${runLabel}`);

  const failures = [];
  const check = (ok, label, detail = "") => {
    const line = `  ${ok ? "✓ PASS" : "✗ FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`;
    console.log(line);
    if (!ok) failures.push(label);
  };

  // Fresh context per run → clean localStorage / cooldown state (required
  // for Scenario B so no previous 429 cooldown leaks in).
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });

  try {
    const page = await context.newPage();

    // Force the rules-only fallback: fulfill every /api/* request with the
    // scenario's canned error response (no real backend call is made).
    await page.route("**/api/**", (route) => route.fulfill(scenario.fulfill));

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });

    // Trigger an analysis: pick the "Bakery website" example, then send it.
    await page.locator('[aria-label="Bakery website"]').first().click();
    await page.getByRole("button", { name: "Send and analyse" }).first().click();

    // The rules-only banner must appear.
    const banner = page.locator(".summary-ai-banner");
    const bannerVisible = await waitForVisible(banner, 15_000);
    check(bannerVisible, "rules-only banner (.summary-ai-banner) is visible");
    if (!bannerVisible) throw new Error("banner did not appear");

    // 1) "Rules-only mode" text is visible inside the banner.
    const rulesOnlyText = banner.getByText(/Rules-only mode/i).first();
    check(await waitForVisible(rulesOnlyText), '"Rules-only mode" text is visible');

    // 2) "Try AI again" button is visible.
    const tryAgain = banner.getByRole("button", { name: "Try AI again" }).first();
    check(await waitForVisible(tryAgain), '"Try AI again" button is visible');

    // 3) Enabled after a 500, disabled during the 429 cooldown.
    const stateOk = await waitForDisabledState(tryAgain, scenario.expectTryAgainDisabled);
    check(
      stateOk,
      `"Try AI again" button is ${scenario.expectTryAgainDisabled ? "DISABLED (429 cooldown)" : "ENABLED"}`,
      `expected disabled=${scenario.expectTryAgainDisabled}`
    );

    // Screenshot at the current viewport size (390x844 / 1280x800).
    const screenshotPath = path.join(OUT_DIR, scenario.screenshotName(viewport.label));
    await page.screenshot({ path: screenshotPath });
    check(fs.existsSync(screenshotPath), "screenshot saved", screenshotPath);
  } catch (error) {
    const message = error?.message ?? String(error);
    console.log(`  ✗ FAIL  unexpected error — ${message}`);
    failures.push(message);
  } finally {
    await context.close();
  }

  const ok = failures.length === 0;
  console.log(`  ${ok ? "✅ PASS" : "❌ FAIL"}  ${runLabel}`);
  return ok;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log("Rules-only fallback proof (qa/proof/rules-only.mjs)");
  console.log(`Target URL : ${TARGET_URL}`);
  console.log(`Output dir : ${OUT_DIR}`);

  const browser = await chromium.launch({ headless: true });

  const results = [];
  try {
    for (const scenario of SCENARIOS) {
      for (const viewport of VIEWPORTS) {
        const ok = await runScenarioAtViewport(browser, scenario, viewport);
        results.push({ scenario: scenario.id, viewport: viewport.label, ok });
      }
    }
  } finally {
    await browser.close();
  }

  console.log("\n=== Results per scenario & viewport ===");
  for (const { scenario, viewport, ok } of results) {
    console.log(`${ok ? "PASS" : "FAIL"}  scenario ${scenario} @ ${viewport}px`);
  }

  const allOk = results.every((r) => r.ok);
  console.log(allOk ? "\nAll checks passed." : "\nSome checks failed.");
  if (!allOk) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Fatal error:", error?.message ?? error);
  process.exit(1);
});
