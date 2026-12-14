import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";

const moduleRoot = resolve(process.env.A11Y_MODULE_DIR ?? process.cwd());
const require = createRequire(resolve(moduleRoot, "a11y-scan.cjs"));
const { chromium } = require("playwright");
const axe = require("axe-core");

const siteUrl = process.env.A11Y_SITE_URL ?? "https://briefready-flame.vercel.app";
const outputPath = resolve(process.env.A11Y_OUTPUT ?? "qa/accessibility/results.json");
const widths = [1440, 390];
const themes = ["light", "dark"];
const states = ["landing", "saved-results"];
const savedStateUrl = new URL("./saved-state.json", import.meta.url);
const savedState = await readFile(savedStateUrl, "utf8");

const browser = await chromium.launch({
  headless: true,
  ...(process.env.A11Y_BROWSER_PATH ? { executablePath: process.env.A11Y_BROWSER_PATH } : {}),
});
const results = [];

try {
  for (const width of widths) {
    for (const theme of themes) {
      for (const state of states) {
        const context = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: theme });
        await context.addInitScript(([serializedState, selectedTheme, useSavedState]) => {
          localStorage.clear();
          if (useSavedState) localStorage.setItem("briefready:state:v1", serializedState);
          localStorage.setItem("briefready:theme", selectedTheme);
        }, [savedState, theme, state === "saved-results"]);
        const page = await context.newPage();
        await page.route("**/api/analyse**", (route) => route.abort());
        try {
          await page.goto(siteUrl, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(1200);
          if (state === "saved-results") {
            const savedChat = page.locator(".saved-chat-item").first();
            if (!(await savedChat.count())) throw new Error("Saved home has no chat to open");
            await savedChat.click();
            await page.waitForSelector("#brief-heading", { timeout: 10000 });
          }
          const appState = await page.evaluate(() => ({
            theme: document.documentElement.dataset.theme,
            userAgent: navigator.userAgent,
            savedDraftStored: Boolean(localStorage.getItem("briefready:state:v1")),
            briefHeadingPresent: Boolean(document.getElementById("brief-heading")),
          }));
          if (appState.theme !== theme) {
            throw new Error(`Requested ${theme} theme, app rendered ${appState.theme ?? "no theme"}`);
          }
          if ((state === "saved-results") !== appState.briefHeadingPresent) {
            throw new Error(`Expected ${state} state, brief heading present=${appState.briefHeadingPresent}`);
          }
          await page.addScriptTag({ content: axe.source });
          const audit = await page.evaluate(async () => {
            const report = await axe.run(document, {
              runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
            });
            return {
              violations: report.violations.map(({ id, impact, description, help, nodes }) => ({
                id,
                impact,
                description,
                help,
                nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
              })),
              passes: report.passes.map(({ id }) => id),
              incomplete: report.incomplete.map(({ id, nodes }) => ({ id, nodeCount: nodes.length })),
            };
          });
          results.push({ width, height: 844, theme, state, appState, ...audit });
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}

const output = {
  generatedAt: new Date().toISOString(),
  siteUrl,
  browser: results[0]?.appState.userAgent ?? "unknown",
  axeVersion: axe.version,
  tags: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
  results,
};
await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(JSON.stringify(results.map(({ width, theme, state, violations, passes, incomplete }) => ({
  width,
  theme,
  state,
  violations: violations.length,
  passedRules: passes.length,
  incompleteRules: incomplete.length,
})), null, 2));
if (results.some(({ violations }) => violations.length > 0)) process.exitCode = 1;
