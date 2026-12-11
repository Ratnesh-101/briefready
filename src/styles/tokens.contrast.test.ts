/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// WCAG 2.x contrast for the design tokens in tokens.css, in light and dark.
// Translucent tokens are composited over the page background before measuring.

type RGB = [number, number, number];

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const workspaceCss = readFileSync(new URL("./workspace.css", import.meta.url), "utf8");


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

function parseColor(value: string): { rgb: RGB; alpha: number } {
  const hex = value.match(/^#([0-9a-fA-F]{6})$/);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const rgba = value.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/);
  if (rgba) {
    return {
      rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])],
      alpha: Number(rgba[4]),
    };
  }
  throw new Error(`unsupported colour token: ${value}`);
}

function composite(fg: { rgb: RGB; alpha: number }, bg: RGB): RGB {
  return fg.rgb.map(
    (c, i) => c * fg.alpha + bg[i] * (1 - fg.alpha),
  ) as RGB;
}

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_TOKENS = [
  "text",
  "text-muted",
  "text-subtle",
  "brand",
  "confirmed-text",
  "unclear-text",
  "missing-text",
  "excluded-text",
  "hedged-text",
];

const SURFACE_TOKENS = [
  "bg",
  "bg-subtle",
  "surface",
  "brand-soft",
  "confirmed-bg",
  "unclear-bg",
  "missing-bg",
  "excluded-bg",
  "hedged-bg",
];

const THEMES = {
  light: parseTokens(blockBody(":root {")),
  dark: parseTokens(blockBody('[data-theme="dark"]')),
} as const;

describe("tokens.css contrast (WCAG AA, 4.5:1 for body text)", () => {
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const page = parseColor(tokens["bg"]).rgb;

    it(`${theme}: every text token meets 4.5:1 on every surface token`, () => {
      const failures: string[] = [];
      for (const fgName of TEXT_TOKENS) {
        for (const bgName of SURFACE_TOKENS) {
          const surface = composite(parseColor(tokens[bgName]), page);
          const fg = composite(parseColor(tokens[fgName]), surface);
          const ratio = contrast(fg, surface);
          if (ratio < 4.5) {
            failures.push(`${fgName} on ${bgName}: ${ratio.toFixed(2)}`);
          }
        }
      }
      expect(failures).toEqual([]);
    });

    it(`${theme}: brand button text meets 4.5:1`, () => {
      const brand = composite(parseColor(tokens["brand"]), page);
      const onBrand = composite(parseColor(tokens["brand-contrast"]), brand);
      expect(contrast(onBrand, brand)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("superseded point cards do not dim their text with opacity", () => {
    const rules = [...workspaceCss.matchAll(/\.point-card-superseded\s*\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, body] of rules) {
      expect(body).not.toMatch(/opacity/);
    }
  });
});
