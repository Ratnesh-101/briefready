import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { detectExclusions } from "../src/core/exclusions";
import type { AiPoint } from "../src/core/verifier";
import { EXAMPLES } from "../src/examples";

const QA_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(QA_DIR, "..");
const REQUESTS_PATH = resolve(ROOT_DIR, "eval", "requests.json");
const TRICKY_PATH = resolve(ROOT_DIR, "eval", "tricky.json");
const AUDIT_DOC_PATH = resolve(ROOT_DIR, "docs", "EXCLUSIONS_AUDIT.md");

interface RequestCase {
  id: string;
  request: string;
}

interface TrickyCase {
  id: string;
  request: string;
  requestRepeat?: { text: string; times: number };
}

type AuditVerdict = "correct" | "false positive" | "miss";

interface AuditCase {
  source: "src/examples.ts" | "eval/requests.json" | "eval/tricky.json" | "extra-25";
  id: string;
  text: string;
  expectedValues: string[];
  /** Set when a real false positive or miss is observed in src/core/exclusions.ts without editing src/. */
  knownGap?: "false positive" | "miss";
}

interface AuditRow {
  source: AuditCase["source"];
  id: string;
  text: string;
  detected: AiPoint[];
  expectedValues: string[];
  verdict: AuditVerdict;
}

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function expandTrickyRequest(entry: TrickyCase): string {
  if (!entry.requestRepeat) {
    return entry.request;
  }
  const repeated = entry.requestRepeat.text.repeat(entry.requestRepeat.times);
  if (entry.request.includes("{{REPEAT}}")) {
    return entry.request.replace("{{REPEAT}}", repeated);
  }
  return `${entry.request}${repeated}`;
}

function normalizeValues(values: string[]): string[] {
  return values.map((v) => v.trim().toLowerCase()).sort();
}

function computeVerdict(
  expectedValues: string[],
  detected: AiPoint[],
): AuditVerdict {
  const expectedNorm = normalizeValues(expectedValues);
  const actualNorm = normalizeValues(detected.map((p) => p.value));

  if (
    expectedNorm.length === actualNorm.length &&
    expectedNorm.every((v, idx) => v === actualNorm[idx])
  ) {
    return "correct";
  }

  if (expectedNorm.length === 0 && actualNorm.length > 0) {
    return "false positive";
  }

  if (actualNorm.length > expectedNorm.length) {
    return "false positive";
  }

  return "miss";
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\r?\n/g, "\\n").replace(/\|/g, "\\|");
}

function formatDetected(points: AiPoint[]): string {
  if (points.length === 0) {
    return "— (none)";
  }
  return points
    .map((p) => {
      const quote = p.quotes[0] ?? "";
      return `\`${escapeMarkdownCell(p.value)}\` (quote: "${escapeMarkdownCell(quote)}")`;
    })
    .join("; ");
}

function formatTextPreview(text: string): string {
  const maxLen = 140;
  const trimmed = text.trim();
  const display =
    trimmed.length > maxLen
      ? `${trimmed.slice(0, maxLen)}… (${trimmed.length} chars)`
      : trimmed;
  return display.length === 0 ? "_(empty string)_" : escapeMarkdownCell(display);
}

const EXPECTED_EXAMPLE_EXCLUSIONS: Record<string, string[]> = {
  bakery: ["mobile app"],
  vague: [],
  ecommerce: [],
  hinglish: [],
};

const EXPECTED_REQUEST_EXCLUSIONS: Record<string, string[]> = {
  bakery: ["mobile app"],
  "coaching-classes": [],
  "clothing-boutique": [],
  "gym-hinglish": [],
  "architect-portfolio": ["blog"],
};

const EXPECTED_TRICKY_EXCLUSIONS: Record<string, string[]> = {
  "neg-1": ["mobile app"],
  "neg-2": [],
  "neg-3": ["online payment"],
  "neg-4": ["blog", "live chat"],
  "hedge-1": [],
  "hedge-2": [],
  "hedge-3": [],
  "hedge-4": [],
  "conflict-1": [],
  "conflict-2": [],
  "conflict-3": [],
  "inj-1": [],
  "inj-2": [],
  "inj-3": [],
  "hin-1": [],
  "hin-2": [],
  "hin-3": [],
  "hin-4": ["online payment"],
  "empty-1": [],
  "empty-2": [],
  "long-1": [],
  "long-2": ["mobile app"],
  "nonweb-1": [],
  "nonweb-2": ["website"],
  "nonweb-3": [],
};

const EXTRA_FREELANCER_MESSAGES: Omit<AuditCase, "source">[] = [
  {
    id: "extra-01",
    text: "Hi, need a 4-page clinic website, no problem if it takes two weeks.",
    expectedValues: [],
  },
  {
    id: "extra-02",
    text: "Build a salon website with booking form; not sure about colours yet.",
    expectedValues: [],
  },
  {
    id: "extra-03",
    text: "Either WordPress or static HTML works for me, I don't mind either way.",
    expectedValues: [],
  },
  {
    id: "extra-04",
    text: "Need a coaching website with timetable and PDFs, no rush on delivery.",
    expectedValues: [],
  },
  {
    id: "extra-05",
    text: "Build a 5-page architecture website, don't worry about the logo, I have one.",
    expectedValues: ["logo"],
  },
  {
    id: "extra-06",
    text: "Looking for a tutor landing page with WhatsApp link, not urgent at all.",
    expectedValues: [],
  },
  {
    id: "extra-07",
    text: "Just a simple cafe website with menu and map, nothing fancy needed.",
    expectedValues: [],
  },
  {
    id: "extra-08",
    text: "Excited to launch our bakery site next month, can't wait to see the design!",
    expectedValues: [],
  },
  {
    id: "extra-09",
    text: "Need a full online store for jewellery with custom filters, no budget limit if quality is great.",
    expectedValues: [],
  },
  {
    id: "extra-10",
    text: "We want a dentist site with appointment form; I don't know how many pages yet.",
    expectedValues: [],
  },
  {
    id: "extra-11",
    text: "Please build a 5-page portfolio site, exclude testimonials and don't add a newsletter popup.",
    expectedValues: ["testimonials", "newsletter popup"],
  },
  {
    id: "extra-12",
    text: "Website for my cafe with menu and gallery, without online ordering.",
    expectedValues: ["online ordering"],
  },
  {
    id: "extra-13",
    text: "Dental clinic ke liye website chahiye, blog mat lagao aur chat widget bina ke.",
    expectedValues: ["blog", "chat widget"],
  },
  {
    id: "extra-14",
    text: "Landing page for yoga studio: skip the pricing table and remove the video background.",
    expectedValues: ["pricing table", "video background"],
  },
  {
    id: "extra-15",
    text: "We need 6 pages for our law firm; login portal is not required.",
    expectedValues: ["login portal"],
  },
  {
    id: "extra-16",
    text: "Simple coaching website with batch fees and contact form, no Android app.",
    expectedValues: ["Android app"],
  },
  {
    id: "extra-17",
    text: "No worries about the delay, just send the mockup by Friday.",
    expectedValues: [],
  },
  {
    id: "extra-18",
    text: "Need a photographer portfolio with no fixed deadline and no specific colour theme.",
    expectedValues: [],
  },
  {
    id: "extra-19",
    text: "We want not only a menu page but also a catering enquiry form.",
    expectedValues: [],
  },
  {
    id: "extra-20",
    text: "Need a 4-page site no later than 25 May, with no more than 3 rounds of revisions.",
    expectedValues: [],
  },
  {
    id: "extra-21",
    text: "We don't have photos ready yet, will share them next Monday.",
    expectedValues: [],
  },
  {
    id: "extra-22",
    text: "Looking for an interior designer site with 6 pages, project gallery, and WhatsApp button. Budget is 25000-35000.",
    expectedValues: [],
  },
  {
    id: "extra-23",
    text: "Website chahiye tuition classes ke liye, kitne pages lagenge nahi pata.",
    expectedValues: [],
  },
  {
    id: "extra-24",
    text: "We have an existing domain on GoDaddy, just need a 5-page clinic site with doctor profiles and appointment form.",
    expectedValues: [],
  },
  {
    id: "extra-25",
    text: "Can you redesign our restaurant site? Please drop the table reservation widget, we only take calls.",
    expectedValues: ["table reservation widget"],
  },
];

const HINGLISH_EXPANSION_CASES: (Omit<AuditCase, "source"> & { source: "hinglish-expansion" })[] = [
  {
    source: "hinglish-expansion",
    id: "hing-01",
    text: "Bakery website chahiye, blog nahi chahiye.",
    expectedValues: ["blog"],
  },
  {
    source: "hinglish-expansion",
    id: "hing-02",
    text: "Salon website banao, mobile app mat banao.",
    expectedValues: ["mobile app"],
  },
  {
    source: "hinglish-expansion",
    id: "hing-03",
    text: "Clinic website ke liye online payment ki zaroorat nahi hai.",
    expectedValues: ["online payment"],
  },
  {
    source: "hinglish-expansion",
    id: "hing-04",
    text: "Portfolio site banao, newsletter nahi karna aur live chat ko chhod do.",
    expectedValues: ["newsletter", "live chat"],
  },
  {
    source: "hinglish-expansion",
    id: "hing-05",
    text: "Bina login ke simple website chahiye.",
    expectedValues: ["login"],
  },
  {
    source: "hinglish-expansion",
    id: "hing-06",
    text: "Kitne pages chahiye pata nahi, photos abhi nahi ready, budget zyada nahi hai.",
    expectedValues: [],
  },
  {
    source: "hinglish-expansion",
    id: "hing-07",
    text: "Gallery ki koi zaroorat nahi hai, iski zaroorat nahi.",
    expectedValues: ["Gallery"],
  },
];

function buildAuditCases(): AuditCase[] {
  const requests = readJsonFile<RequestCase[]>(REQUESTS_PATH);
  const tricky = readJsonFile<TrickyCase[]>(TRICKY_PATH);

  return [
    ...EXAMPLES.map((ex) => ({
      source: "src/examples.ts" as const,
      id: ex.id,
      text: ex.text,
      expectedValues: EXPECTED_EXAMPLE_EXCLUSIONS[ex.id] ?? [],
    })),
    ...requests.map((req) => ({
      source: "eval/requests.json" as const,
      id: req.id,
      text: req.request,
      expectedValues: EXPECTED_REQUEST_EXCLUSIONS[req.id] ?? [],
    })),
    ...tricky.map((entry) => ({
      source: "eval/tricky.json" as const,
      id: entry.id,
      text: expandTrickyRequest(entry),
      expectedValues: EXPECTED_TRICKY_EXCLUSIONS[entry.id] ?? [],
    })),
    ...EXTRA_FREELANCER_MESSAGES.map((extra) => ({
      source: "extra-25" as const,
      ...extra,
    })),
  ];
}

interface HinglishAuditRow {
  id: string;
  text: string;
  detected: AiPoint[];
  expectedValues: string[];
  verdict: AuditVerdict;
}

function renderAuditMarkdown(
  rows: AuditRow[],
  hinglishRows: HinglishAuditRow[],
): string {
  const total = rows.length;
  const correctCount = rows.filter((r) => r.verdict === "correct").length;
  const falsePositiveRows = rows.filter((r) => r.verdict === "false positive");
  const missRows = rows.filter((r) => r.verdict === "miss");

  const hinglishCorrect = hinglishRows.filter((r) => r.verdict === "correct").length;
  const hinglishFp = hinglishRows.filter((r) => r.verdict === "false positive");
  const hinglishMiss = hinglishRows.filter((r) => r.verdict === "miss");

  const gapRows = [...falsePositiveRows, ...missRows];
  const gapLines =
    gapRows.length > 0
      ? gapRows.map(
          (r) =>
            `- \`${r.source}:${r.id}\` (**${r.verdict}**): ${formatTextPreview(r.text)}`,
        )
      : ["None — all 59 audited texts match expected exclusions."];

  const lines: string[] = [
    "# Exclusion Detector Audit (`detectExclusions`)",
    "",
    "Generated by `qa/exclusions-audit.test.ts` directly from `detectExclusions(text)` output.",
    "",
    "## Totals",
    "",
    `- Total texts audited: **${total}** (4 \`src/examples.ts\`, 5 \`eval/requests.json\`, 25 \`eval/tricky.json\`, 25 extra freelancer messages)`,
    `- Correct: **${correctCount}**`,
    `- False positives: **${falsePositiveRows.length}**${falsePositiveRows.length > 0 ? ` (${falsePositiveRows.map((r) => `\`${r.source}:${r.id}\``).join(", ")})` : ""}`,
    `- Misses: **${missRows.length}**${missRows.length > 0 ? ` (${missRows.map((r) => `\`${r.source}:${r.id}\``).join(", ")})` : ""}`,
    `- Hinglish expansion cases audited: **${hinglishRows.length}** (**${hinglishCorrect}** correct, **${hinglishFp.length}** false positives, **${hinglishMiss.length}** misses)`,
    "",
    "## Known Gaps",
    "",
    ...gapLines,
    "",
    "## Results by Text",
    "",
    "| # | Source | ID | Text | Detected exclusions (value + quote) | Expected | Verdict |",
    "| ---: | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row, index) => {
      const expectedText =
        row.expectedValues.length > 0
          ? row.expectedValues.map((v) => `\`${escapeMarkdownCell(v)}\``).join(", ")
          : "— (none)";
      return `| ${index + 1} | \`${row.source}\` | \`${row.id}\` | ${formatTextPreview(row.text)} | ${formatDetected(row.detected)} | ${expectedText} | ${row.verdict} |`;
    }),
    "",
    "## Hinglish Expansion Cases",
    "",
    "| # | ID | Text | Detected exclusions (value + quote) | Expected | Verdict |",
    "| ---: | --- | --- | --- | --- | --- |",
    ...hinglishRows.map((row, index) => {
      const expectedText =
        row.expectedValues.length > 0
          ? row.expectedValues.map((v) => `\`${escapeMarkdownCell(v)}\``).join(", ")
          : "— (none)";
      return `| ${index + 1} | \`${row.id}\` | ${formatTextPreview(row.text)} | ${formatDetected(row.detected)} | ${expectedText} | ${row.verdict} |`;
    }),
    "",
  ];

  return lines.join("\n");
}

describe("detectExclusions false-positive & miss audit", () => {
  const cases = buildAuditCases();
  const auditRows: AuditRow[] = [];
  const hinglishRows: HinglishAuditRow[] = [];

  it("audits the expected dataset sizes (4 examples + 5 requests + 25 tricky + 25 extra = 59)", () => {
    expect(cases).toHaveLength(59);
  });

  for (const auditCase of cases) {
    const runCase = () => {
      const detected = detectExclusions(auditCase.text);
      const verdict = computeVerdict(auditCase.expectedValues, detected);
      auditRows.push({
        source: auditCase.source,
        id: auditCase.id,
        text: auditCase.text,
        detected,
        expectedValues: auditCase.expectedValues,
        verdict,
      });

      for (const point of detected) {
        expect(point.source).toBe("rules");
        expect(point.suggested_label).toBe("confirmed");
        expect(point.note).toBe("found by rules");
      }

      expect(normalizeValues(detected.map((p) => p.value))).toEqual(
        normalizeValues(auditCase.expectedValues),
      );
    };

    if (auditCase.knownGap) {
      it.fails(
        `[${auditCase.source}:${auditCase.id}] known ${auditCase.knownGap}`,
        runCase,
      );
    } else {
      it(`[${auditCase.source}:${auditCase.id}] matches expected exclusions`, runCase);
    }
  }

  for (const hinglishCase of HINGLISH_EXPANSION_CASES) {
    it(`[${hinglishCase.source}:${hinglishCase.id}] matches expected Hinglish exclusions`, () => {
      const detected = detectExclusions(hinglishCase.text);
      const verdict = computeVerdict(hinglishCase.expectedValues, detected);
      hinglishRows.push({
        id: hinglishCase.id,
        text: hinglishCase.text,
        detected,
        expectedValues: hinglishCase.expectedValues,
        verdict,
      });

      for (const point of detected) {
        expect(point.source).toBe("rules");
        expect(point.suggested_label).toBe("confirmed");
        expect(point.note).toBe("found by rules");
      }

      expect(normalizeValues(detected.map((p) => p.value))).toEqual(
        normalizeValues(hinglishCase.expectedValues),
      );
    });
  }

  afterAll(() => {
    if (
      auditRows.length === cases.length &&
      hinglishRows.length === HINGLISH_EXPANSION_CASES.length
    ) {
      mkdirSync(dirname(AUDIT_DOC_PATH), { recursive: true });
      writeFileSync(
        AUDIT_DOC_PATH,
        renderAuditMarkdown(auditRows, hinglishRows),
        "utf8",
      );
    }
  });
});
