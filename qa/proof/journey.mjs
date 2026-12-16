#!/usr/bin/env node
/**
 * BriefReady R3 — full user journey proof script (Node ESM + Playwright).
 *
 * Path:  qa/proof/journey.mjs
 * Usage: node qa/proof/journey.mjs [targetUrl]     # default: http://localhost:4173
 *
 * Runs the complete user journey twice — once at 390x844 (mobile) and once at
 * 1280x800 (desktop) — against the built app, capturing proof screenshots into
 * ../briefready-r3/proof/ and measuring, per viewport:
 *
 *   - results page height (document.documentElement.scrollHeight)
 *   - #reply-textarea reachability at 390 (scrollIntoViewIfNeeded + isVisible)
 *   - axe-core serious / critical violation counts on the results page
 *   - interactive controls unreachable via a Tab-only keyboard pass
 *
 * Screenshots: 01-landing, 02-results, 03-questions, 04-reply-applied,
 *              05-scope-pack, 06-approved  (suffixed -390 / -1280)
 *
 * The very last line printed to stdout is a single JSON summary object.
 * Exit code 0 only if every viewport completed and the approve flow verified.
 */

import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const axe = require("axe-core");

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const rawTarget = process.argv[2] || "http://localhost:4173";
const TARGET_URL = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawTarget)
  ? rawTarget
  : `http://${rawTarget}`;

// The literal ../briefready-r3/proof/ directory (resolved against the cwd).
const OUTPUT_DIR = path.resolve(process.cwd(), "..", "briefready-r3", "proof");

const VIEWPORTS = [
  { width: 390, height: 844 }, // mobile
  { width: 1280, height: 800 }, // desktop
];

const TAB_PRESS_CAP = 250; // safe cap for the Tab-only navigation pass

const CONTROLS_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const startedAt = new Date().toISOString();

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------

const log = (msg) => console.log(msg);
const step = (msg) => console.log(`  → ${msg}`);
const metric = (msg) => console.log(`  • ${msg}`);

async function screenshot(page, fileName) {
  await page.screenshot({ path: path.join(OUTPUT_DIR, fileName), fullPage: true });
  log(`  📸 ${fileName}`);
}

/** Resolves as soon as any of the selectors is visible; returns the winner. */
async function waitForAnyVisible(page, selectors, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    for (const selector of selectors) {
      const visible = await page
        .locator(selector)
        .first()
        .isVisible()
        .catch(() => false);
      if (visible) return selector;
    }
    if (Date.now() > deadline) {
      throw new Error(
        `timed out after ${timeoutMs}ms waiting for any of: ${selectors.join(" | ")}`
      );
    }
    await page.waitForTimeout(120);
  }
}

/** Text of the first matching element (whitespace-collapsed), or "". */
async function firstText(page, selector, timeoutMs = 2000) {
  const locator = page.locator(selector).first();
  try {
    await locator.waitFor({ state: "attached", timeout: timeoutMs });
    return ((await locator.textContent()) || "").replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Tab-only keyboard navigation pass (run on the results page)
// ---------------------------------------------------------------------------

async function tabOnlyPass(page) {
  // 1) Collect every visible, enabled interactive control as an element handle.
  const candidates = await page.$$(CONTROLS_SELECTOR);
  const controlHandles = [];
  for (const handle of candidates) {
    if (!(await handle.isVisible().catch(() => false))) continue;
    if (!(await handle.isEnabled().catch(() => false))) continue;
    controlHandles.push(handle);
  }

  const descriptions = await Promise.all(
    controlHandles.map((handle) =>
      handle.evaluate((el) => ({
        tag: el.tagName.toLowerCase(),
        label: (
          el.getAttribute("aria-label") ||
          el.getAttribute("placeholder") ||
          (el.textContent || "").replace(/\s+/g, " ").trim()
        ).slice(0, 80),
      }))
    )
  );

  const result = { total: controlHandles.length, presses: 0, unreachable: [] };
  if (controlHandles.length === 0) {
    for (const handle of candidates) await handle.dispose().catch(() => {});
    return result;
  }

  // 2) Start the pass from a clean slate (focus reset to <body>).
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    document.body.focus();
  });

  // 3) Press Tab until focus lands on an already-visited element (full cycle
  //    complete), every control has been visited, or the safety cap is hit.
  const seenHandles = []; // every element focused so far (wrap detection)
  const visitedControls = new Set(); // indexes into controlHandles
  const allHandles = []; // everything to dispose at the end
  try {
    while (result.presses < TAB_PRESS_CAP) {
      await page.keyboard.press("Tab");
      result.presses += 1;

      const active = await page.evaluateHandle(() => document.activeElement);
      allHandles.push(active);

      const info = await page.evaluate(
        ({ ae, controls, seen }) => {
          if (!ae || ae === document.body || ae === document.documentElement) {
            return { onBody: true, controlIndex: -1, seenIndex: -1 };
          }
          return {
            onBody: false,
            controlIndex: controls.findIndex((el) => el === ae),
            seenIndex: seen.findIndex((el) => el === ae),
          };
        },
        { ae: active, controls: controlHandles, seen: seenHandles }
      );

      if (info.onBody) continue; // focus wrapped through the browser chrome
      if (info.seenIndex !== -1) break; // revisited an element → cycle complete
      seenHandles.push(active);

      if (info.controlIndex !== -1) visitedControls.add(info.controlIndex);
      if (visitedControls.size === controlHandles.length) break;
    }
  } finally {
    for (const handle of [...allHandles, ...candidates]) {
      await handle.dispose().catch(() => {});
    }
  }

  result.unreachable = descriptions
    .map((desc, index) => ({ index, ...desc }))
    .filter((desc) => !visitedControls.has(desc.index));

  return result;
}

// ---------------------------------------------------------------------------
// The full user journey at one viewport
// ---------------------------------------------------------------------------

async function runJourney(page, viewport, record) {
  const tag = String(viewport.width); // "390" | "1280"
  const isMobile = viewport.width === 390;

  page.setDefaultTimeout(20000);

  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  // 1) Landing page ---------------------------------------------------------
  await page.goto(TARGET_URL, { waitUntil: "load", timeout: 60000 });
  await page
    .locator('button[aria-label="Bakery website"]')
    .waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(300); // small settle before the first screenshot
  await screenshot(page, `01-landing-${tag}.png`);
  step("landing page ready");

  // 2) Bakery example (fills the textarea and opens the masked preview) -----
  await page.locator('button[aria-label="Bakery website"]').click();
  await page
    .locator('button:has-text("Send and analyse")')
    .waitFor({ state: "visible", timeout: 15000 });
  step('"Bakery website" loaded — masked preview open');

  // 3) Send and analyse -------------------------------------------------------
  await page.locator('button:has-text("Send and analyse")').click();
  const resultsMarker = await waitForAnyVisible(
    page,
    ['button:has-text("Copy for WhatsApp")', 'button:has-text("Scope pack")'],
    60000
  );
  await page.waitForTimeout(500); // let the results layout settle
  await screenshot(page, `02-results-${tag}.png`);
  step(`analysis finished (results marker: ${resultsMarker})`);

  // 4) Results page height ------------------------------------------------------
  const scrollHeight = await page.evaluate(
    () => document.documentElement.scrollHeight
  );
  record.resultsScrollHeight = scrollHeight;
  metric(`results page scrollHeight @${tag}: ${scrollHeight}px`);

  // 5) Tab-only keyboard pass ----------------------------------------------------
  const tabPass = await tabOnlyPass(page);
  const reachableCount = tabPass.total - tabPass.unreachable.length;
  record.tabNavigation = {
    total: tabPass.total,
    reachable: reachableCount,
    tabPresses: tabPass.presses,
    unreachable: tabPass.unreachable,
  };
  if (tabPass.unreachable.length > 0) {
    metric(
      `tab-only pass @${tag}: ${reachableCount}/${tabPass.total} controls reachable — ` +
        `NOT reachable: ${tabPass.unreachable
          .map((c) => `${c.tag}${c.label ? ` "${c.label}"` : ""}`)
          .join(", ")}`
    );
  } else {
    metric(
      `tab-only pass @${tag}: all ${tabPass.total} visible controls reachable (${tabPass.presses} Tab presses)`
    );
  }

  // 6) Axe accessibility scan ------------------------------------------------------
  await page.addScriptTag({ content: axe.source });
  const axeResults = await page.evaluate(async () => await axe.run(document));
  const serious = axeResults.violations.filter((v) => v.impact === "serious");
  const critical = axeResults.violations.filter((v) => v.impact === "critical");
  record.axe = {
    serious: serious.length,
    critical: critical.length,
    seriousIds: serious.map((v) => v.id),
    criticalIds: critical.map((v) => v.id),
  };
  metric(
    `axe @${tag}: ${serious.length} serious, ${critical.length} critical violations`
  );

  // 7) Questions panel + "Copy for WhatsApp" ----------------------------------------
  if (isMobile) {
    await page.getByRole("tab", { name: "Questions" }).click();
  }
  const copyButton = page.locator('button:has-text("Copy for WhatsApp")');
  await copyButton.waitFor({ state: "visible", timeout: 15000 });
  await copyButton.click();
  const copiedFeedback = await page
    .locator('.questions-pane button:has-text("Copied")')
    .waitFor({ state: "visible", timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  record.copyQuestionsFeedback = copiedFeedback;
  await screenshot(page, `03-questions-${tag}.png`);
  step(
    `"Copy for WhatsApp" clicked (button switched to "Copied": ${copiedFeedback})`
  );

  // 8) Reply box reachability (checked at 390 only) -----------------------------------
  if (isMobile) {
    const reply = page.locator("#reply-textarea");
    try {
      await reply.scrollIntoViewIfNeeded({ timeout: 5000 });
      record.replyReachable = await reply.isVisible();
    } catch {
      record.replyReachable = false;
    }
    metric(
      `#reply-textarea reachable @390 (scrollIntoViewIfNeeded + isVisible): ${record.replyReachable}`
    );
  } else {
    record.replyReachable = null; // only measured at 390
  }

  // 9) Sample reply → Apply -------------------------------------------------------------
  await page.locator('button:has-text("Try a sample reply")').click();
  await page.locator("button.btn-secondary:has-text(\"Apply reply\")").click();
  await waitForAnyVisible(page, ["[data-reply-applied]", "text=v2"], 20000);
  await screenshot(page, `04-reply-applied-${tag}.png`);
  step("sample reply applied (v2)");

  // 10) Scope pack modal ------------------------------------------------------------------
  const scopeButton = page.locator("button.summary-scope-pack-btn").first();
  if (!(await scopeButton.isVisible().catch(() => false)) && isMobile) {
    // SummaryStrip sits above the tabs; fall back to the Brief tab if needed.
    await page.getByRole("tab", { name: "Brief" }).click().catch(() => {});
  }
  await scopeButton.click();
  const dialog = page.locator(".scope-pack-panel");
  await dialog.waitFor({ state: "visible", timeout: 15000 });

  const badgeText = await firstText(page, ".scope-pack-code-badge");
  const haystack = badgeText || (await dialog.textContent()) || "";
  const codeMatch = haystack.match(/BR-[A-Za-z0-9]{4}/);
  if (!codeMatch) {
    throw new Error(
      `could not extract a BR-XXXX pack code from the Scope Pack dialog (badge text: "${badgeText}")`
    );
  }
  const code = codeMatch[0].toUpperCase();
  record.scopePackCode = code;
  await screenshot(page, `05-scope-pack-${tag}.png`);
  step(`scope pack open — code ${code}`);

  try {
    await page.locator('button[aria-label="Close"]').first().click({ timeout: 5000 });
  } catch {
    await page.keyboard.press("Escape"); // fallback close
  }
  await dialog.waitFor({ state: "hidden", timeout: 10000 });

  // 11) APPROVE <code> → Apply --------------------------------------------------------------
  if (isMobile) {
    const replyVisible = await page
      .locator("#reply-textarea")
      .isVisible()
      .catch(() => false);
    if (!replyVisible) {
      await page.getByRole("tab", { name: "Questions" }).click();
    }
  }
  const replyBox = page.locator("#reply-textarea");
  await replyBox.waitFor({ state: "visible", timeout: 15000 });
  await replyBox.fill(`APPROVE ${code}`);
  await page.locator("button.btn-secondary:has-text(\"Apply reply\")").click();

  // 12) Approved status ------------------------------------------------------------------------
  await waitForAnyVisible(
    page,
    [".scope-pack-approval-approved", ".reply-approval-callout"],
    20000
  );
  const approvedBadge = await firstText(page, ".scope-pack-approval-approved");
  const approvalCallout = await firstText(page, ".reply-approval-callout");
  const approvalText = approvedBadge || approvalCallout;
  record.approved =
    approvedBadge.toUpperCase().includes(`APPROVED ${code}`) ||
    approvalCallout.toUpperCase().includes(code) ||
    /marked approved/i.test(approvalCallout);
  record.approvalText = approvalText;
  await screenshot(page, `06-approved-${tag}.png`);
  step(
    `approved status ${record.approved ? "confirmed" : "NOT confirmed"}: "${approvalText}"`
  );

  if (pageErrors.length > 0) {
    record.pageErrors = pageErrors;
    metric(`${pageErrors.length} uncaught page error(s) captured`);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  log("BriefReady R3 — journey proof");
  log(`target:      ${TARGET_URL}`);
  log(`screenshots: ${OUTPUT_DIR}`);

  const browser = await chromium.launch({ headless: true });
  const records = [];
  let setupError = null;

  try {
    for (const viewport of VIEWPORTS) {
      log(`\n=== Journey @ ${viewport.width}x${viewport.height} ===`);
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const page = await context.newPage();
      const record = {
        viewport: `${viewport.width}x${viewport.height}`,
        width: viewport.width,
        height: viewport.height,
      };
      try {
        await runJourney(page, viewport, record);
      } catch (error) {
        record.error = error?.message || String(error);
        console.error(`  ✖ journey failed @${record.viewport}: ${record.error}`);
      } finally {
        await context.close();
      }
      records.push(record);
    }
  } catch (error) {
    setupError = error?.message || String(error);
    console.error(`✖ fatal error during the journey runs: ${setupError}`);
  } finally {
    await browser.close();
  }

  const ok =
    !setupError &&
    records.length === VIEWPORTS.length &&
    records.every((r) => !r.error && r.approved === true);

  const summary = {
    ok,
    target: TARGET_URL,
    outputDir: OUTPUT_DIR,
    startedAt,
    finishedAt: new Date().toISOString(),
    viewports: records,
  };
  if (setupError) summary.error = setupError;

  log("\n=== Recap ===");
  for (const r of records) {
    const unreachable = r.tabNavigation?.unreachable?.length ?? "n/a";
    log(
      `${r.viewport}: scrollHeight=${r.resultsScrollHeight ?? "n/a"} | ` +
        `replyReachable@390=${r.replyReachable ?? "n/a"} | ` +
        `axe serious=${r.axe?.serious ?? "n/a"} critical=${r.axe?.critical ?? "n/a"} | ` +
        `tab-unreachable=${unreachable} | ` +
        `scopePack=${r.scopePackCode ?? "n/a"} | approved=${r.approved ?? "n/a"}` +
        (r.error ? ` | ERROR: ${r.error}` : "")
    );
  }

  // Single machine-readable summary line — always the last line of stdout.
  console.log(JSON.stringify(summary));

  if (!ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
