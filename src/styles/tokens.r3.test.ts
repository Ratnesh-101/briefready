/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function blockBody(selector: string): string {
  const start = tokensCss.indexOf(selector);
  if (start === -1) throw new Error(`missing block ${selector}`);
  const open = tokensCss.indexOf("{", start);
  const close = tokensCss.indexOf("}", open);
  return tokensCss.slice(open + 1, close);
}

function parseTokens(body: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const match of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

function isValidColor(value: string): boolean {
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return true;
  const rgba = value.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/);
  if (!rgba) return false;
  const [r, g, b] = [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
  const a = Number(rgba[4]);
  return r <= 255 && g <= 255 && b <= 255 && a >= 0 && a <= 1;
}

const COLOR_TOKENS = [
  "bg",
  "bg-subtle",
  "surface",
  "border",
  "text",
  "text-muted",
  "text-subtle",
  "brand",
  "brand-soft",
  "accent-soft",
  "dot-confirmed",
  "dot-unclear",
  "dot-missing",
  "dot-hedged",
  "dot-excluded",
  "bubble",
  "bubble-text",
];

const SCALE_TOKENS = [
  "fs-title",
  "fs-h",
  "fs-body",
  "fs-meta",
  "lh-title",
  "lh-h",
  "lh-body",
  "lh-meta",
  "radius-ctl",
  "radius-panel",
  "radius-pill",
  "dur-step",
  "dur-flash",
  "space-12",
];

const THEME_BLOCKS = {
  light: parseTokens(blockBody(":root {")),
  dark: parseTokens(blockBody('[data-theme="dark"]')),
  osDark: parseTokens(blockBody(':root:not([data-theme="light"])')),
} as const;

describe("tokens.css r3 tokens", () => {
  for (const [theme, tokens] of Object.entries(THEME_BLOCKS)) {
    it(`${theme}: defines all colour tokens as #rrggbb or rgb(r g b / a)`, () => {
      for (const name of COLOR_TOKENS) {
        const value = tokens[name];
        expect(value, `missing --${name} in ${theme}`).toBeDefined();
        expect(isValidColor(value), `invalid colour --${name}: ${value}`).toBe(true);
      }
    });
  }

  it("light: defines type scale, radius, spacing, and duration tokens", () => {
    for (const name of SCALE_TOKENS) {
      expect(THEME_BLOCKS.light[name], `missing --${name} in :root`).toBeDefined();
    }
  });
});
