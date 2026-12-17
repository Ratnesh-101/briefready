import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";

const moduleRoot = resolve(process.env.A11Y_MODULE_DIR ?? process.cwd());
const require = createRequire(resolve(moduleRoot, "keyboard-scan.cjs"));
const { chromium } = require("playwright");
const siteUrl = process.env.A11Y_SITE_URL ?? "http://127.0.0.1:4173";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.A11Y_BROWSER_PATH ? { executablePath: process.env.A11Y_BROWSER_PATH } : {}),
});
const checks = [];

try {
  const landing = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await landing.goto(siteUrl, { waitUntil: "domcontentloaded" });
  const userAgent = await landing.evaluate(() => navigator.userAgent);
  const preset = landing.getByLabel("Estimate preset");
  await preset.focus();
  await landing.keyboard.press("ArrowDown");
  checks.push({
    control: "Estimate preset",
    keyboardChangedValue: (await preset.inputValue()) === "student",
    focused: await preset.evaluate((element) => document.activeElement === element),
  });
  await landing.close();

  const savedState = await readFile(new URL("./saved-state.json", import.meta.url), "utf8");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript((state) => localStorage.setItem("briefready:state:v1", state), savedState);
  const page = await context.newPage();
  await page.goto(siteUrl, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  const savedChat = page.locator(".saved-chat-item").first();
  if (!(await savedChat.count())) throw new Error("Saved home has no chat to open");
  await savedChat.click();
  await page.waitForSelector("#brief-heading", { timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.getByRole("tab", { name: "Brief" }).click();
  const budgetLines = page.locator('.brief-to-confirm textarea[data-brief-line-key^="budget:"]');
  const budgetIndex = await budgetLines
    .evaluateAll((elements) => elements.findIndex((element) => element.value.startsWith("Budget:")));
  if (budgetIndex < 0) throw new Error("Saved-results fixture has no open budget line to edit");
  const budgetLine = budgetLines.nth(budgetIndex);
  await budgetLine.fill("Budget: My preferred amount");
  await page.getByRole("tab", { name: "Questions & reply" }).click();
  const reply = page.locator("#reply-textarea");
  await reply.fill("4b. Also need 50% advance");
  await page.getByRole("tabpanel", { name: "Questions & reply" }).getByRole("button", { name: "Apply reply" }).click();
  await page.locator('.reply-box-card[data-reply-applied]').waitFor({ state: "attached", timeout: 25000 });
  await page.getByRole("tab", { name: "Brief" }).click();
  const keepMine = page.getByRole("button", { name: "Keep mine" });
  const useReply = page.getByRole("button", { name: "Use reply" });
  const staleChoicesPresent = await keepMine.count() > 0 && await useReply.count() > 0;
  if (staleChoicesPresent) {
    await keepMine.focus();
    await page.keyboard.press("Tab");
  }
  checks.push({
    control: "Keep mine / Use reply",
    choicesShown: staleChoicesPresent,
    TabMovesBetweenChoices: staleChoicesPresent && await useReply.evaluate((element) => document.activeElement === element),
  });

  await page.getByRole("tab", { name: "Questions & reply" }).click();
  const fileUnder = page.getByLabel(/File .* under/);
  const fileUnderShown = await fileUnder.count() > 0;
  let fileUnderWorks = false;
  if (fileUnderShown) {
    await fileUnder.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    fileUnderWorks = (await fileUnder.inputValue()) === "payment_terms";
  }
  checks.push({ control: "File under", shown: fileUnderShown, keyboardChangesCategory: fileUnderWorks });
  await writeFile(
    resolve(process.env.A11Y_KEYBOARD_OUTPUT ?? "qa/accessibility/keyboard-results.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), siteUrl, userAgent, checks }, null, 2)}\n`,
    "utf8",
  );
  if (checks.some((check) => Object.values(check).some((value) => value === false))) {
    process.exitCode = 1;
  }
  await context.close();
} finally {
  await browser.close();
}

console.log(JSON.stringify(checks, null, 2));
