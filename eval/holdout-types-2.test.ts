import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { projectKindOf } from "../src/core/projectKind";

type ProjectKind = "website" | "web_app" | "mobile_app" | "design_branding";

const VALID_KINDS: readonly ProjectKind[] = [
  "website",
  "web_app",
  "mobile_app",
  "design_branding",
];

interface HoldoutRequest {
  id: string;
  text: string;
  kind: ProjectKind;
}

interface HoldoutTypesFile {
  note: string;
  requests: HoldoutRequest[];
}

const dataPath = join(process.cwd(), "eval", "holdout-types-2.json");
const reportPath = join(process.cwd(), "eval", "holdout-types-2.md");

const data = JSON.parse(readFileSync(dataPath, "utf8")) as HoldoutTypesFile;

// Evaluate every holdout request against the classifier and build the report.
const results = data.requests.map((req) => {
  const got = projectKindOf(req.text) as ProjectKind;
  return {
    id: req.id,
    expected: req.kind,
    got,
    ok: got === req.kind,
  };
});

const correct = results.filter((r) => r.ok).length;
const total = results.length;

const report = [
  "# holdout-types: projectKindOf accuracy report",
  "",
  "| id | expected | got | ok |",
  "| --- | --- | --- | --- |",
  ...results.map((r) => `| ${r.id} | ${r.expected} | ${r.got} | ${r.ok} |`),
  "",
  `Accuracy: ${correct}/${total}`,
  "AI-drafted synthetic labels, not human-reviewed",
  "",
].join("\n");

writeFileSync(reportPath, report, "utf8");

describe("eval/holdout-types-2.json", () => {
  it("has at least 12 requests", () => {
    expect(data.requests.length).toBeGreaterThanOrEqual(12);
  });

  it("every kind is a valid ProjectKind", () => {
    for (const req of data.requests) {
      expect(VALID_KINDS).toContain(req.kind);
    }
  });
});
