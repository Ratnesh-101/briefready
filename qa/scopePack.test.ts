import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeDedupeText, type Brief, type BriefSection } from "../src/core/brief";
import { applyBriefEdits, briefLineKey } from "../src/core/briefEdits";
import type { ChecklistItem } from "../src/core/checklist";
import { projectKindOf } from "../src/core/projectKind";
import { getProjectTemplate } from "../src/core/projectTemplates";
import {
  buildScopePack,
  findPerspectiveLeaks,
  formatWhatsAppApprovalMessage,
  parseApprovalCommand,
  type ScopePack,
} from "../src/core/scopePack";
import { PRESETS, estimateSpread } from "../src/core/spread";
import type { AiPoint, Decision } from "../src/core/verifier";
import { deriveSpreadInput, runPipeline, type PipelineResult } from "../src/pipeline";

interface StimulusRecord {
  id: string;
  source_id: string;
  project_type: string;
  message: string;
}

interface StudyDRunRecord {
  id: string;
  runIndex: number;
  ok: boolean;
  rawAiPoints: AiPoint[];
}

interface StudyDRawFile {
  runs: StudyDRunRecord[];
}

const QA_DIR = dirname(fileURLToPath(import.meta.url));
const STIMULI_PATH = resolve(QA_DIR, "../eval/stimuli.json");
const STUDY_D_RAW_PATH = resolve(QA_DIR, "../eval/study-d-raw.json");

const stimuli = JSON.parse(readFileSync(STIMULI_PATH, "utf8")) as StimulusRecord[];
const studyDRaw = JSON.parse(readFileSync(STUDY_D_RAW_PATH, "utf8")) as StudyDRawFile;

/**
 * Line budget for at most 2 A4 printed pages under `src/styles/print.css`:
 * A4 height (297mm) minus 12mm top/bottom margins = 273mm (~774pt) per page,
 * rendered in 10.5pt Geist Sans (~14.7pt line height). Accounting for header,
 * footer, section borders, and padding (~37pt/section), <= 30 lines/page
 * (60 lines across 2 pages) with conservative 90-char line wrapping fits within 2 pages.
 */
const MAX_TWO_PAGE_PRINT_LINES = 60;
const PRINT_LINE_CHAR_WIDTH = 90;

const CHECKBOX_PREFIX_REGEX = /^\[[x ]\]\s*/i;
const ASSUMPTION_DECISIONS: readonly Decision[] = [
  "content_provider",
  "hosting_domain",
  "maintenance",
];

/**
 * Independent first- and second-person English + Hinglish word list used in
 * addition to `findPerspectiveLeaks` from `src/core/scopePack.ts`.
 */
const INDEPENDENT_PERSPECTIVE_WORDS = new Set([
  // English 1st person
  "i",
  "i'm",
  "i'll",
  "i've",
  "i'd",
  "me",
  "my",
  "mine",
  "myself",
  "we",
  "we're",
  "we'll",
  "we've",
  "we'd",
  "us",
  "our",
  "ours",
  "ourselves",
  "let's",
  // English 2nd person
  "you",
  "you're",
  "you'll",
  "you've",
  "you'd",
  "your",
  "yours",
  "yourself",
  "yourselves",
  // Hinglish 1st person
  "mai",
  "mujhe",
  "mujhko",
  "mujhse",
  "mera",
  "meri",
  "mere",
  "hum",
  "humne",
  "hume",
  "humein",
  "humko",
  "humse",
  "humara",
  "humari",
  "humare",
  "ham",
  "hamne",
  "hame",
  "hamein",
  "hamko",
  "hamse",
  "hamara",
  "hamari",
  "hamare",
  // Hinglish 2nd person
  "aap",
  "aapne",
  "aapko",
  "aapse",
  "aapka",
  "aapki",
  "aapke",
  "tum",
  "tumne",
  "tumhe",
  "tumhein",
  "tumko",
  "tumse",
  "tumhara",
  "tumhari",
  "tumhare",
  "tu",
  "tune",
  "tujhe",
  "tujhko",
  "tujhse",
  "tera",
  "teri",
  "tere",
  "apna",
  "apni",
  "apne",
]);

const ENGLISH_MAIN_BEFORE = /(?:^|\s)(?:the|a|an|this|each|its)$/i;
const ENGLISH_MAIN_AFTER =
  /^\s+(?:page|pages|menu|screen|screens|section|sections|feature|features|dashboard|module|modules|site|website|app|nav|navigation|header|footer|content|flow|list|view|button|form|banner|hero|gallery|area|part|purpose|goal|focus|item|items)\b/i;

function findIndependentPerspectiveLeaks(text: string): string[] {
  const unquoted = text
    .replace(/"[^"\r\n]*"/g, " ")
    .replace(/\u201C[^\u201D\r\n]*\u201D/g, " ")
    .replace(/[\u2018\u2019]/g, "'");

  const tokenRegex = /(?<![a-z0-9'])[a-z]+(?:'[a-z]+)?(?![a-z0-9'])/gi;
  const leaks: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(unquoted)) !== null) {
    const word = match[0].toLowerCase();
    if (INDEPENDENT_PERSPECTIVE_WORDS.has(word)) {
      if (!seen.has(word)) {
        seen.add(word);
        leaks.push(word);
      }
      continue;
    }

    if (word === "main") {
      const before = unquoted.slice(Math.max(0, match.index - 16), match.index);
      const after = unquoted.slice(
        match.index + match[0].length,
        match.index + match[0].length + 24,
      );
      if (!ENGLISH_MAIN_BEFORE.test(before) && !ENGLISH_MAIN_AFTER.test(after)) {
        if (!seen.has("main")) {
          seen.add("main");
          leaks.push("main");
        }
      }
    }
  }

  return leaks;
}

function getBriefSection(brief: Brief, heading: string): BriefSection | undefined {
  return brief.sections.find((s) => s.heading === heading);
}

function getDecisionLinesFromSection(
  section: BriefSection | undefined,
  decision: Decision,
): string[] {
  if (!section) {
    return [];
  }
  return section.lines.filter((_, idx) => {
    const key = section.keys?.[idx];
    return key !== undefined && key.startsWith(`${decision}:`);
  });
}

function getChecklistLineForDecision(
  brief: Brief,
  checklist: readonly ChecklistItem[],
  decision: Decision,
): string | null {
  const item = checklist.find((c) => c.decision === decision);
  if (!item || item.notApplicable) {
    return null;
  }
  const checklistSection = getBriefSection(brief, "Deliverables checklist");
  if (!checklistSection) {
    return null;
  }
  const idx = checklistSection.keys?.indexOf(`checklist:${decision}`) ?? -1;
  if (idx === -1) {
    return null;
  }
  return checklistSection.lines[idx]!.replace(CHECKBOX_PREFIX_REGEX, "");
}

function renderPackSectionsText(pack: ScopePack): string {
  return pack.sections
    .map((section) => [section.heading, ...section.lines].join("\n"))
    .join("\n\n");
}

function countPrintableLines(pack: ScopePack): {
  logicalLines: number;
  wrappedLines: number;
} {
  // Header: title + metadata line; Footer: approval prompt line (mirrors ScopePackModal.tsx).
  let logicalLines = 3;
  let wrappedLines = 3;

  for (const section of pack.sections) {
    logicalLines += 1;
    wrappedLines += 1;
    if (section.lines.length === 0) {
      logicalLines += 1;
      wrappedLines += 1;
      continue;
    }
    for (const line of section.lines) {
      logicalLines += 1;
      wrappedLines += Math.max(1, Math.ceil(line.length / PRINT_LINE_CHAR_WIDTH));
    }
  }

  return { logicalLines, wrappedLines };
}

interface StimulusRunCase {
  stimulus: StimulusRecord;
  pipeline: PipelineResult;
  displayedBrief: Brief;
  spread: ReturnType<typeof estimateSpread>;
  hasRates: boolean;
  packDefault: ScopePack;
  packWithEstimate: ScopePack;
}

const cases: StimulusRunCase[] = stimuli.map((stimulus) => {
  const firstRun = studyDRaw.runs.find(
    (run) => run.id === stimulus.id && run.runIndex === 1,
  );
  if (!firstRun || !firstRun.ok) {
    throw new Error(`Missing valid first run in eval/study-d-raw.json for ${stimulus.id}`);
  }

  const pipeline = runPipeline(stimulus.message, {
    ok: true,
    points: firstRun.rawAiPoints,
  });
  const kind = projectKindOf(stimulus.message);
  const hasRates = getProjectTemplate(kind).estimateModel.hasRates;
  const spreadInput = deriveSpreadInput(stimulus.message, pipeline.checklist);
  const spread = estimateSpread(spreadInput, PRESETS.mid, kind);
  const displayedBrief = applyBriefEdits(pipeline.brief, {});

  const packDefault = buildScopePack({
    brief: displayedBrief,
    checklist: pipeline.checklist,
    briefVersion: "v1",
    includeEstimate: false,
    spread,
  });
  const packWithEstimate = buildScopePack({
    brief: displayedBrief,
    checklist: pipeline.checklist,
    briefVersion: "v1",
    includeEstimate: true,
    spread,
  });

  return {
    stimulus,
    pipeline,
    displayedBrief,
    spread,
    hasRates,
    packDefault,
    packWithEstimate,
  };
});

describe("QA Scope Pack across all 20 Study D stimuli (first run)", () => {
  it("loads all 20 requests from eval/stimuli.json and their first-run AI points", () => {
    expect(cases).toHaveLength(20);
  });

  describe("screen-to-pack parity (20/20)", () => {
    for (const entry of cases) {
      it(`${entry.stimulus.id}: pack sections equal the on-screen brief lines they come from`, () => {
        const { displayedBrief, pipeline, packDefault } = entry;

        const expectedProject = getBriefSection(displayedBrief, "Project")?.lines ?? [];
        const expectedTimeline = getBriefSection(displayedBrief, "Timeline")?.lines ?? [];
        const expectedScope =
          getBriefSection(displayedBrief, "Confirmed requirements")?.lines ?? [];
        const expectedOutOfScope =
          getBriefSection(displayedBrief, "Out of scope")?.lines ?? [];
        const expectedChecklist =
          getBriefSection(displayedBrief, "Deliverables checklist")?.lines ?? [];
        const expectedOpenQuestions =
          getBriefSection(displayedBrief, "Open questions")?.lines ?? [];

        const budgetSection = getBriefSection(displayedBrief, "Budget and revisions");
        const expectedBudget = getDecisionLinesFromSection(budgetSection, "budget");
        const revisionsFromBudget = getDecisionLinesFromSection(
          budgetSection,
          "revisions",
        );
        const revisionsFallback = getChecklistLineForDecision(
          displayedBrief,
          pipeline.checklist,
          "revisions",
        );
        const expectedRevisions =
          revisionsFromBudget.length > 0
            ? revisionsFromBudget
            : revisionsFallback !== null
              ? [revisionsFallback]
              : [];

        const expectedScopeNormalized = new Set(expectedScope.map(normalizeDedupeText));

        const paymentFromConfirmed = getDecisionLinesFromSection(
          getBriefSection(displayedBrief, "Confirmed requirements"),
          "payment_terms",
        );
        const paymentFallback = getChecklistLineForDecision(
          displayedBrief,
          pipeline.checklist,
          "payment_terms",
        );
        const expectedPaymentMilestones = (
          paymentFromConfirmed.length > 0
            ? paymentFromConfirmed
            : paymentFallback !== null
              ? [paymentFallback]
              : []
        ).filter((line) => !expectedScopeNormalized.has(normalizeDedupeText(line)));

        // A decision already confirmed as a Scope line is not repeated under Assumptions.
        const confirmedDecisions = new Set(
          (getBriefSection(displayedBrief, "Confirmed requirements")?.keys ?? [])
            .filter((key): key is string => typeof key === "string")
            .map((key) => key.split(":")[0]),
        );
        const expectedAssumptions = ASSUMPTION_DECISIONS.filter(
          (decision) => !confirmedDecisions.has(decision),
        ).map((decision) =>
          getChecklistLineForDecision(displayedBrief, pipeline.checklist, decision),
        ).filter(
          (line): line is string =>
            line !== null && !expectedScopeNormalized.has(normalizeDedupeText(line)),
        );

        expect(packDefault.project).toEqual(expectedProject);
        expect(packDefault.timeline).toEqual(expectedTimeline);
        expect(packDefault.scope).toEqual(expectedScope);
        expect(packDefault.outOfScope).toEqual(expectedOutOfScope);
        expect(packDefault.budget).toEqual(expectedBudget);
        expect(packDefault.revisions).toEqual(expectedRevisions);
        expect(packDefault.paymentMilestones).toEqual(expectedPaymentMilestones);
        expect(packDefault.assumptions).toEqual(expectedAssumptions);
        expect(packDefault.checklist).toEqual(expectedChecklist);
        expect(packDefault.openQuestions).toEqual(expectedOpenQuestions);

        const expectedSections: { heading: string; lines: string[] }[] = [
          { heading: "Project", lines: expectedProject },
          { heading: "Timeline", lines: expectedTimeline },
          { heading: "Scope", lines: expectedScope },
        ];
        if (expectedBudget.length > 0) {
          expectedSections.push({ heading: "Budget", lines: expectedBudget });
        }
        if (expectedOutOfScope.length > 0) {
          expectedSections.push({ heading: "Out of scope", lines: expectedOutOfScope });
        }
        if (expectedAssumptions.length > 0) {
          expectedSections.push({ heading: "Assumptions", lines: expectedAssumptions });
        }
        if (expectedRevisions.length > 0) {
          expectedSections.push({ heading: "Revisions", lines: expectedRevisions });
        }
        if (expectedPaymentMilestones.length > 0) {
          expectedSections.push({
            heading: "Payment milestones",
            lines: expectedPaymentMilestones,
          });
        }
        if (expectedChecklist.length > 0) {
          expectedSections.push({
            heading: "Deliverables checklist",
            lines: expectedChecklist,
          });
        }
        if (expectedOpenQuestions.length > 0) {
          expectedSections.push({
            heading: "Open questions",
            lines: expectedOpenQuestions,
          });
        }

        expect(packDefault.sections).toEqual(expectedSections);
        expect(packDefault.sections.some((s) => s.heading === "Your terms")).toBe(false);

        const whatsapp = formatWhatsAppApprovalMessage(packDefault);
        expect(whatsapp).not.toContain("Your terms");
        expect(whatsapp).not.toContain("add to your quote");
        expect(whatsapp).not.toContain("your estimate");
        expect(whatsapp).not.toContain("below_estimate");
        expect(whatsapp).not.toContain(PRESETS.student.name);
        expect(whatsapp).not.toContain(PRESETS.mid.name);
        expect(whatsapp).not.toContain(PRESETS.studio.name);
        for (const section of packDefault.sections) {
          if (section.lines.length === 0) continue;
          expect(whatsapp).toContain(`${section.heading}:`);
          for (const line of section.lines) {
            expect(whatsapp).toContain(line);
          }
        }
      });
    }
  });

  describe("zero perspective leaks outside quoted client text (pack + WhatsApp)", () => {
    for (const entry of cases) {
      it(`${entry.stimulus.id}: no first/second-person words outside quotes`, () => {
        for (const pack of [entry.packDefault, entry.packWithEstimate]) {
          const packText = renderPackSectionsText(pack);
          const whatsappText = formatWhatsAppApprovalMessage(pack);

          expect(findPerspectiveLeaks(packText)).toEqual([]);
          expect(findIndependentPerspectiveLeaks(packText)).toEqual([]);
          expect(findPerspectiveLeaks(whatsappText)).toEqual([]);
          expect(findIndependentPerspectiveLeaks(whatsappText)).toEqual([]);
        }
      });
    }
  });

  describe("estimate figures only when opted in", () => {
    for (const entry of cases) {
      it(`${entry.stimulus.id}: omits spread figures by default and emits them only when opted in`, () => {
        const { packDefault, packWithEstimate, hasRates } = entry;

        expect(packDefault.includeEstimate).toBe(false);
        expect(packDefault.estimate).toBeUndefined();
        expect(packDefault.sections.some((s) => s.heading === "Estimate")).toBe(false);

        expect(packWithEstimate.includeEstimate).toBe(true);
        expect(packWithEstimate.estimate).toBeDefined();
        expect(packWithEstimate.estimate!.effortText).toMatch(
          /^\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?\+?\s+days?$/,
        );

        const estimateSection = packWithEstimate.sections.find(
          (s) => s.heading === "Estimate",
        );
        expect(estimateSection).toBeDefined();

        const defaultCombined = `${renderPackSectionsText(packDefault)}\n${formatWhatsAppApprovalMessage(packDefault)}`;
        expect(defaultCombined).not.toContain("Estimated effort");
        expect(defaultCombined).not.toContain("Estimated fee");
        expect(defaultCombined).not.toContain(packWithEstimate.estimate!.effortText);

        if (hasRates) {
          expect(packWithEstimate.estimate!.feeText).toMatch(/^₹[\d,]+(?:–₹[\d,]+)?\+?$/);
          expect(estimateSection!.lines).toEqual([
            `Estimated effort: ${packWithEstimate.estimate!.effortText}`,
            `Estimated fee: ${packWithEstimate.estimate!.feeText}`,
          ]);
          expect(defaultCombined).not.toContain(packWithEstimate.estimate!.feeText!);
        } else {
          expect(packWithEstimate.estimate!.feeText).toBeUndefined();
          expect(estimateSection!.lines).toEqual([
            `Estimated effort: ${packWithEstimate.estimate!.effortText}`,
          ]);
          expect(formatWhatsAppApprovalMessage(packWithEstimate)).not.toContain(
            "Estimated fee",
          );
          expect(estimateSection!.lines.join("\n")).not.toContain("₹");
        }
      });
    }
  });

  describe("deterministic BR code and sensitivity to brief edits", () => {
    for (const entry of cases) {
      it(`${entry.stimulus.id}: identical input yields identical BR code and any brief edit changes it`, () => {
        const { displayedBrief, pipeline, spread, packDefault } = entry;

        expect(packDefault.code).toMatch(/^BR-[0-9A-F]{4}$/);

        const repeated = buildScopePack({
          brief: displayedBrief,
          checklist: pipeline.checklist,
          briefVersion: "v1",
          includeEstimate: false,
          spread,
        });
        expect(repeated.code).toBe(packDefault.code);

        const projectSection = getBriefSection(displayedBrief, "Project");
        expect(projectSection).toBeDefined();
        expect(projectSection!.lines.length).toBeGreaterThan(0);

        const editKey = briefLineKey(projectSection!, 0);
        const editedBrief = applyBriefEdits(displayedBrief, {
          [editKey]: `${projectSection!.lines[0]} (revised scope)`,
        });
        const editedPack = buildScopePack({
          brief: editedBrief,
          checklist: pipeline.checklist,
          briefVersion: "v1",
          includeEstimate: false,
          spread,
          approval: { code: packDefault.code, approvedAt: 1700000000000, source: "reply" },
        });

        expect(editedPack.code).toMatch(/^BR-[0-9A-F]{4}$/);
        expect(editedPack.code).not.toBe(packDefault.code);
        expect(editedPack.approvalStatus).toBe("stale");
        expect(
          parseApprovalCommand(`APPROVE ${packDefault.code}`, editedPack.code, packDefault.code),
        ).toMatchObject({
          kind: "rejected",
          reason: "stale_code",
          submittedCode: packDefault.code,
          expectedCode: editedPack.code,
        });
      });
    }
  });

  describe(`two-page A4 print line budget (<= ${MAX_TWO_PAGE_PRINT_LINES} lines at ${PRINT_LINE_CHAR_WIDTH} chars/line)`, () => {
    for (const entry of cases) {
      it(`${entry.stimulus.id}: opted-in printable pack stays within ${MAX_TWO_PAGE_PRINT_LINES} lines`, () => {
        const { logicalLines, wrappedLines } = countPrintableLines(entry.packWithEstimate);
        expect(logicalLines).toBeLessThanOrEqual(MAX_TWO_PAGE_PRINT_LINES);
        expect(wrappedLines).toBeLessThanOrEqual(MAX_TWO_PAGE_PRINT_LINES);
      });
    }
  });
});
