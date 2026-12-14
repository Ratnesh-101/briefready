import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { callOpenAIMultiPass, type CallOpenAIResult } from "../api/_lib/openai";
import {
  CHECKLIST_DECISIONS,
  type ChecklistItem,
  type ChecklistStatus,
} from "../src/core/checklist";
import { findInOriginal, normalise } from "../src/core/normalise";
import {
  valueInSpans,
  type AiPoint,
  type Decision,
  type SubLabel,
  type VerifiedPoint,
} from "../src/core/verifier";
import {
  parseAnalyseResponse,
  runPipeline,
  type AiInput,
  type PipelineResult,
} from "../src/pipeline";

const EVAL_DIR = dirname(fileURLToPath(import.meta.url));
const STIMULI_PATH = resolve(EVAL_DIR, "stimuli.json");
const STUDY_D_RESULTS_PATH = resolve(EVAL_DIR, "study-d-results.md");
const STUDY_D_RAW_PATH = resolve(EVAL_DIR, "study-d-raw.json");
const STUDY_D_LIVE_RESULTS_PATH = resolve(EVAL_DIR, "study-d-live-results.md");
const STUDY_D_LIVE_RAW_PATH = resolve(EVAL_DIR, "study-d-live-raw.json");

export const STUDY_D_RUNS = 3;
const MIN_STUDY_D_RUNS = 1;
const MAX_STUDY_D_RUNS = 5;
export const STUDY_D_CONCURRENCY = 2;

const DEFAULT_OPENAI_PASSES = 2;
const MIN_OPENAI_PASSES = 1;
const MAX_OPENAI_PASSES = 3;

export interface StudyDStimulus {
  id: string;
  source_id: string;
  project_type: string;
  message: string;
}

export interface StudyDDecisionMapping {
  studyDKey:
    | "scope_size"
    | "features"
    | "deadline"
    | "budget"
    | "content_provider"
    | "revisions"
    | "hosting_domain"
    | "maintenance"
    | "payment_terms";
  studyDLabel: string;
  briefReadyDecision: Decision;
  briefReadyTitle: string;
}

/**
 * Explicit 1-to-1 mapping from the 9 Study D scope decisions to BriefReady's
 * existing `CHECKLIST_DECISIONS` keys (`src/core/checklist.ts`).
 *
 * BriefReady tracks 10 checklist decisions in total. Nine correspond to the
 * Study D decisions; `design_style` is an extra checklist category outside the benchmark.
 */
export const STUDY_D_DECISION_MAP: readonly StudyDDecisionMapping[] = [
  {
    studyDKey: "scope_size",
    studyDLabel: "Scope size",
    briefReadyDecision: "pages",
    briefReadyTitle: "Pages / size",
  },
  {
    studyDKey: "features",
    studyDLabel: "Features",
    briefReadyDecision: "features",
    briefReadyTitle: "Features (e.g. orders, payments)",
  },
  {
    studyDKey: "deadline",
    studyDLabel: "Deadline",
    briefReadyDecision: "deadline",
    briefReadyTitle: "Deadline",
  },
  {
    studyDKey: "budget",
    studyDLabel: "Budget",
    briefReadyDecision: "budget",
    briefReadyTitle: "Budget",
  },
  {
    studyDKey: "content_provider",
    studyDLabel: "Content provider",
    briefReadyDecision: "content_provider",
    briefReadyTitle: "Who provides the content",
  },
  {
    studyDKey: "revisions",
    studyDLabel: "Revisions",
    briefReadyDecision: "revisions",
    briefReadyTitle: "Rounds of revisions",
  },
  {
    studyDKey: "hosting_domain",
    studyDLabel: "Hosting / domain",
    briefReadyDecision: "hosting_domain",
    briefReadyTitle: "Hosting and domain",
  },
  {
    studyDKey: "maintenance",
    studyDLabel: "Maintenance",
    briefReadyDecision: "maintenance",
    briefReadyTitle: "Maintenance after launch",
  },
  {
    studyDKey: "payment_terms",
    studyDLabel: "Payment terms",
    briefReadyDecision: "payment_terms",
    briefReadyTitle: "Payment terms",
  },
] as const;

export interface StudyDDecisionCoverage {
  studyDKey: StudyDDecisionMapping["studyDKey"];
  studyDLabel: string;
  briefReadyDecision: Decision;
  status: ChecklistStatus | "missing_from_checklist";
  covered: boolean;
}

export interface DowngradedPointRecord {
  decision: Decision;
  value: string;
  suggestedLabel: "confirmed";
  finalLabel: "unclear";
  subLabel?: SubLabel;
  reason: string;
  quotes: string[];
}

export interface DroppedPointRecord {
  decision: Decision;
  value: string;
  suggestedLabel: "confirmed" | "unclear";
  reason: string;
  quotes: string[];
  source: "ai" | "rules";
}

export interface StudyDRunRecord {
  id: string;
  source_id: string;
  project_type: string;
  runIndex: number;
  message: string;
  ok: boolean;
  error: string | null;
  inventedConfirmed: number;
  inventedDetails: string[];
  decisionsCovered: number;
  decisionsTotal: number;
  decisionsConfirmed: number;
  decisionsUnclear: number;
  decisionsMissing: number;
  decisionsNotChecked: number;
  decisionsExtracted: number;
  studyDChecklist: StudyDDecisionCoverage[];
  fullChecklist: { decision: Decision; title: string; status: ChecklistStatus }[];
  questionsCount: number;
  questions: PipelineResult["questions"];
  downgradedCount: number;
  downgraded: DowngradedPointRecord[];
  droppedCount: number;
  dropped: DroppedPointRecord[];
  downgradedOrDroppedCount: number;
  verifiedPoints: VerifiedPoint[];
  rawAiPoints: AiPoint[];
}

export interface NumericStats {
  total: number;
  mean: number;
  min: number;
  max: number;
}

export interface StudyDPerRunTotal {
  runIndex: number;
  requestCount: number;
  failedRequests: number;
  inventedConfirmed: number;
  decisionsCovered: number;
  decisionsCoveredMean: number;
  decisionsExtracted: number;
  decisionsConfirmed: number;
  decisionsUnclear: number;
  decisionsMissing: number;
  decisionsNotChecked: number;
  questionsCount: number;
  questionsMean: number;
  downgradedCount: number;
  downgradedMean: number;
  droppedCount: number;
  droppedMean: number;
  downgradedOrDroppedCount: number;
  downgradedOrDroppedMean: number;
}

export interface StudyDPerRequestSummary {
  id: string;
  source_id: string;
  project_type: string;
  runCount: number;
  failedRuns: number;
  inventedConfirmed: NumericStats;
  decisionsCovered: NumericStats;
  decisionsExtracted: NumericStats;
  questionsCount: NumericStats;
  downgradedCount: NumericStats;
  droppedCount: NumericStats;
  downgradedOrDroppedCount: NumericStats;
  perRunCovered: number[];
  perRunQuestions: number[];
  perRunDowngraded: number[];
  perRunDropped: number[];
  perRunInvented: number[];
  perRunErrors: (string | null)[];
  statusBreakdownLatestOrTotal: {
    confirmed: number;
    unclear: number;
    missing: number;
    notChecked: number;
  };
}

export interface StudyDAcrossRunsSummary {
  runTotalStats: {
    failedRequests: NumericStats;
    inventedConfirmed: NumericStats;
    decisionsCovered: NumericStats;
    questionsCount: NumericStats;
    downgradedCount: NumericStats;
    droppedCount: NumericStats;
    downgradedOrDroppedCount: NumericStats;
  };
  perRequestMeanAcrossRuns: {
    inventedConfirmed: { mean: number; minRunMean: number; maxRunMean: number };
    decisionsCovered: { mean: number; minRunMean: number; maxRunMean: number };
    questionsCount: { mean: number; minRunMean: number; maxRunMean: number };
    downgradedCount: { mean: number; minRunMean: number; maxRunMean: number };
    droppedCount: { mean: number; minRunMean: number; maxRunMean: number };
    downgradedOrDroppedCount: {
      mean: number;
      minRunMean: number;
      maxRunMean: number;
    };
  };
  perRequestRunRange: {
    inventedConfirmed: { min: number; max: number };
    decisionsCovered: { min: number; max: number };
    questionsCount: { min: number; max: number };
    downgradedCount: { min: number; max: number };
    droppedCount: { min: number; max: number };
    downgradedOrDroppedCount: { min: number; max: number };
  };
}

export interface StudyDEvalReport {
  generatedDate: string;
  generatedAtIso: string;
  model: string;
  passes: number;
  studyDRuns: number;
  concurrency: number;
  stimulusCount: number;
  totalRuns: number;
  failedRunsTotal: number;
  decisionMapping: readonly StudyDDecisionMapping[];
  perRunTotals: StudyDPerRunTotal[];
  acrossRuns: StudyDAcrossRunsSummary;
  perRequestSummaries: StudyDPerRequestSummary[];
  runs: StudyDRunRecord[];
}

export interface StudyDOutputPaths {
  resultsPath: string;
  rawJsonPath: string;
}

export function getStudyDOutputPaths(live: boolean): StudyDOutputPaths {
  return live
    ? {
        resultsPath: STUDY_D_LIVE_RESULTS_PATH,
        rawJsonPath: STUDY_D_LIVE_RAW_PATH,
      }
    : { resultsPath: STUDY_D_RESULTS_PATH, rawJsonPath: STUDY_D_RAW_PATH };
}

function archiveExistingLiveOutputs(
  paths: StudyDOutputPaths,
  archiveDirectory: string,
  generatedAt = new Date(),
): StudyDOutputPaths | null {
  const hasResults = existsSync(paths.resultsPath);
  const hasRawJson = existsSync(paths.rawJsonPath);
  if (!hasResults && !hasRawJson) {
    return null;
  }
  const timestamp = generatedAt.toISOString().replace(/[:.]/g, "-");
  let suffix = 0;
  let archived = {
    resultsPath: join(archiveDirectory, `study-d-live-results-${timestamp}.md`),
    rawJsonPath: join(archiveDirectory, `study-d-live-raw-${timestamp}.json`),
  };
  while (existsSync(archived.resultsPath) || existsSync(archived.rawJsonPath)) {
    suffix += 1;
    archived = {
      resultsPath: join(archiveDirectory, `study-d-live-results-${timestamp}-${suffix}.md`),
      rawJsonPath: join(archiveDirectory, `study-d-live-raw-${timestamp}-${suffix}.json`),
    };
  }
  if (hasResults) copyFileSync(paths.resultsPath, archived.resultsPath);
  if (hasRawJson) copyFileSync(paths.rawJsonPath, archived.rawJsonPath);
  return archived;
}

export function parseStudyDRuns(rawValue: string | undefined): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return STUDY_D_RUNS;
  }
  const parsed = Number(rawValue.trim());
  if (!Number.isInteger(parsed)) {
    return STUDY_D_RUNS;
  }
  return Math.min(MAX_STUDY_D_RUNS, Math.max(MIN_STUDY_D_RUNS, parsed));
}

export function resolvePassCount(rawValue: string | undefined): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return DEFAULT_OPENAI_PASSES;
  }
  const parsed = Number(rawValue.trim());
  if (!Number.isInteger(parsed)) {
    return DEFAULT_OPENAI_PASSES;
  }
  return Math.min(MAX_OPENAI_PASSES, Math.max(MIN_OPENAI_PASSES, parsed));
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await fn(items[currentIndex], currentIndex);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

/**
 * Checks every `confirmed` point independently against `originalText` using
 * `findInOriginal` + `valueInSpans` so any unsupported Confirmed claim is caught.
 */
export function countInventedConfirmedAgainstText(
  originalText: string,
  points: readonly VerifiedPoint[],
): { count: number; details: string[] } {
  let count = 0;
  const details: string[] = [];
  const normOriginal = normalise(originalText).text;

  for (const point of points) {
    if (point.label !== "confirmed") {
      continue;
    }

    if (point.quotes.length === 0) {
      count += 1;
      details.push(
        `${point.id} (${point.decision}="${point.value}"): missing quote`,
      );
      continue;
    }

    const matchedTexts: string[] = [];
    let quoteValid = true;
    for (const quote of point.quotes) {
      const found = findInOriginal(originalText, quote);
      if (!found) {
        quoteValid = false;
        break;
      }
      const normQuote = normalise(quote).text.trim();
      if (!found.snapped && !normOriginal.includes(normQuote)) {
        quoteValid = false;
        break;
      }
      matchedTexts.push(originalText.slice(found.span.start, found.span.end));
    }

    if (!quoteValid) {
      count += 1;
      details.push(
        `${point.id} (${point.decision}="${point.value}"): quote not found in original text`,
      );
      continue;
    }

    const spansText = matchedTexts.join(" ");
    if (!valueInSpans(point.value, spansText, point.decision)) {
      count += 1;
      details.push(
        `${point.id} (${point.decision}="${point.value}"): valueInSpans failed`,
      );
    }
  }

  return { count, details };
}

export function evaluateStudyDChecklistCoverage(
  checklist: readonly ChecklistItem[],
): {
  coverage: StudyDDecisionCoverage[];
  covered: number;
  confirmed: number;
  unclear: number;
  missing: number;
  notChecked: number;
  extracted: number;
} {
  const byDecision = new Map<Decision, ChecklistItem>(
    checklist.map((item) => [item.decision, item]),
  );

  let covered = 0;
  let confirmed = 0;
  let unclear = 0;
  let missing = 0;
  let notChecked = 0;

  const coverage: StudyDDecisionCoverage[] = STUDY_D_DECISION_MAP.map(
    (mapping) => {
      const item = byDecision.get(mapping.briefReadyDecision);
      const status = item?.status ?? "missing_from_checklist";
      const isCovered =
        status === "confirmed" || status === "unclear" || status === "missing";

      if (isCovered) {
        covered += 1;
      }
      if (status === "confirmed") {
        confirmed += 1;
      } else if (status === "unclear") {
        unclear += 1;
      } else if (status === "missing") {
        missing += 1;
      } else {
        notChecked += 1;
      }

      return {
        studyDKey: mapping.studyDKey,
        studyDLabel: mapping.studyDLabel,
        briefReadyDecision: mapping.briefReadyDecision,
        status,
        covered: isCovered,
      };
    },
  );

  return {
    coverage,
    covered,
    confirmed,
    unclear,
    missing,
    notChecked,
    extracted: confirmed + unclear,
  };
}

/**
 * Reconstructs which AI-proposed `confirmed` points were downgraded to
 * `unclear` by `verify()`, and collects all dropped points with reasons.
 * Relies on `runPipeline` passing `aiInput.points` in order before rule exclusions.
 */
export function extractDowngradesAndDrops(
  aiInput: AiInput,
  verified: PipelineResult["verified"],
): {
  downgraded: DowngradedPointRecord[];
  dropped: DroppedPointRecord[];
} {
  const downgraded: DowngradedPointRecord[] = [];
  const dropped: DroppedPointRecord[] = verified.dropped.map((entry) => ({
    decision: entry.point.decision,
    value: entry.point.value,
    suggestedLabel: entry.point.suggested_label,
    reason: entry.reason,
    quotes: entry.point.quotes,
    source: entry.point.source ?? "ai",
  }));

  if (!aiInput.ok) {
    return { downgraded, dropped };
  }

  let keptIdx = 0;
  let droppedIdx = 0;

  for (const aiPoint of aiInput.points) {
    const nextDropped = verified.dropped[droppedIdx];
    if (nextDropped && nextDropped.point === aiPoint) {
      droppedIdx += 1;
      continue;
    }

    const verifiedPoint = verified.points[keptIdx];
    keptIdx += 1;

    if (
      verifiedPoint &&
      aiPoint.suggested_label === "confirmed" &&
      verifiedPoint.label === "unclear"
    ) {
      downgraded.push({
        decision: verifiedPoint.decision,
        value: verifiedPoint.value,
        suggestedLabel: "confirmed",
        finalLabel: "unclear",
        ...(verifiedPoint.subLabel !== undefined
          ? { subLabel: verifiedPoint.subLabel }
          : {}),
        reason: verifiedPoint.reason ?? "downgraded by verifier",
        quotes: verifiedPoint.quotes,
      });
    }
  }

  return { downgraded, dropped };
}

function computeNumericStats(values: readonly number[]): NumericStats {
  if (values.length === 0) {
    return { total: 0, mean: 0, min: 0, max: 0 };
  }
  let total = 0;
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    total += value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return {
    total,
    mean: total / values.length,
    min,
    max,
  };
}

export function summariseStudyDRun(
  stimulus: StudyDStimulus,
  runIndex: number,
  aiInput: AiInput,
  result: PipelineResult,
): StudyDRunRecord {
  const invented = countInventedConfirmedAgainstText(
    stimulus.message,
    result.verified.points,
  );
  const checklistStats = evaluateStudyDChecklistCoverage(result.checklist);
  const { downgraded, dropped } = extractDowngradesAndDrops(
    aiInput,
    result.verified,
  );

  return {
    id: stimulus.id,
    source_id: stimulus.source_id,
    project_type: stimulus.project_type,
    runIndex,
    message: stimulus.message,
    ok: aiInput.ok,
    error: aiInput.ok ? null : aiInput.error,
    inventedConfirmed: invented.count,
    inventedDetails: invented.details,
    decisionsCovered: checklistStats.covered,
    decisionsTotal: STUDY_D_DECISION_MAP.length,
    decisionsConfirmed: checklistStats.confirmed,
    decisionsUnclear: checklistStats.unclear,
    decisionsMissing: checklistStats.missing,
    decisionsNotChecked: checklistStats.notChecked,
    decisionsExtracted: checklistStats.extracted,
    studyDChecklist: checklistStats.coverage,
    fullChecklist: result.checklist.map((item) => ({
      decision: item.decision,
      title: item.title,
      status: item.status,
    })),
    questionsCount: result.questions.length,
    questions: result.questions,
    downgradedCount: downgraded.length,
    downgraded,
    droppedCount: dropped.length,
    dropped,
    downgradedOrDroppedCount: downgraded.length + dropped.length,
    verifiedPoints: result.verified.points,
    rawAiPoints: aiInput.ok ? aiInput.points : [],
  };
}

export function aggregateStudyDResults(args: {
  generatedDate: string;
  generatedAtIso: string;
  model: string;
  passes: number;
  studyDRuns: number;
  concurrency: number;
  stimuli: readonly StudyDStimulus[];
  runs: readonly StudyDRunRecord[];
}): StudyDEvalReport {
  const {
    generatedDate,
    generatedAtIso,
    model,
    passes,
    studyDRuns,
    concurrency,
    stimuli,
    runs,
  } = args;

  const perRunTotals: StudyDPerRunTotal[] = [];
  for (let runIdx = 1; runIdx <= studyDRuns; runIdx += 1) {
    const runSlice = runs.filter((r) => r.runIndex === runIdx);
    const requestCount = runSlice.length;
    const failedRequests = runSlice.filter((r) => !r.ok).length;
    const inventedConfirmed = runSlice.reduce(
      (sum, r) => sum + r.inventedConfirmed,
      0,
    );
    const decisionsCovered = runSlice.reduce(
      (sum, r) => sum + r.decisionsCovered,
      0,
    );
    const decisionsExtracted = runSlice.reduce(
      (sum, r) => sum + r.decisionsExtracted,
      0,
    );
    const decisionsConfirmed = runSlice.reduce(
      (sum, r) => sum + r.decisionsConfirmed,
      0,
    );
    const decisionsUnclear = runSlice.reduce(
      (sum, r) => sum + r.decisionsUnclear,
      0,
    );
    const decisionsMissing = runSlice.reduce(
      (sum, r) => sum + r.decisionsMissing,
      0,
    );
    const decisionsNotChecked = runSlice.reduce(
      (sum, r) => sum + r.decisionsNotChecked,
      0,
    );
    const questionsCount = runSlice.reduce(
      (sum, r) => sum + r.questionsCount,
      0,
    );
    const downgradedCount = runSlice.reduce(
      (sum, r) => sum + r.downgradedCount,
      0,
    );
    const droppedCount = runSlice.reduce((sum, r) => sum + r.droppedCount, 0);
    const downgradedOrDroppedCount = downgradedCount + droppedCount;

    const denom = requestCount > 0 ? requestCount : 1;
    perRunTotals.push({
      runIndex: runIdx,
      requestCount,
      failedRequests,
      inventedConfirmed,
      decisionsCovered,
      decisionsCoveredMean: decisionsCovered / denom,
      decisionsExtracted,
      decisionsConfirmed,
      decisionsUnclear,
      decisionsMissing,
      decisionsNotChecked,
      questionsCount,
      questionsMean: questionsCount / denom,
      downgradedCount,
      downgradedMean: downgradedCount / denom,
      droppedCount,
      droppedMean: droppedCount / denom,
      downgradedOrDroppedCount,
      downgradedOrDroppedMean: downgradedOrDroppedCount / denom,
    });
  }

  const perRequestSummaries: StudyDPerRequestSummary[] = stimuli.map((stim) => {
    const reqRuns = runs
      .filter((r) => r.id === stim.id)
      .sort((a, b) => a.runIndex - b.runIndex);

    return {
      id: stim.id,
      source_id: stim.source_id,
      project_type: stim.project_type,
      runCount: reqRuns.length,
      failedRuns: reqRuns.filter((r) => !r.ok).length,
      inventedConfirmed: computeNumericStats(
        reqRuns.map((r) => r.inventedConfirmed),
      ),
      decisionsCovered: computeNumericStats(
        reqRuns.map((r) => r.decisionsCovered),
      ),
      decisionsExtracted: computeNumericStats(
        reqRuns.map((r) => r.decisionsExtracted),
      ),
      questionsCount: computeNumericStats(
        reqRuns.map((r) => r.questionsCount),
      ),
      downgradedCount: computeNumericStats(
        reqRuns.map((r) => r.downgradedCount),
      ),
      droppedCount: computeNumericStats(reqRuns.map((r) => r.droppedCount)),
      downgradedOrDroppedCount: computeNumericStats(
        reqRuns.map((r) => r.downgradedOrDroppedCount),
      ),
      perRunCovered: reqRuns.map((r) => r.decisionsCovered),
      perRunQuestions: reqRuns.map((r) => r.questionsCount),
      perRunDowngraded: reqRuns.map((r) => r.downgradedCount),
      perRunDropped: reqRuns.map((r) => r.droppedCount),
      perRunInvented: reqRuns.map((r) => r.inventedConfirmed),
      perRunErrors: reqRuns.map((r) => r.error),
      statusBreakdownLatestOrTotal: {
        confirmed: reqRuns.reduce((s, r) => s + r.decisionsConfirmed, 0),
        unclear: reqRuns.reduce((s, r) => s + r.decisionsUnclear, 0),
        missing: reqRuns.reduce((s, r) => s + r.decisionsMissing, 0),
        notChecked: reqRuns.reduce((s, r) => s + r.decisionsNotChecked, 0),
      },
    };
  });

  const meanRange = (vals: readonly number[]) => {
    const s = computeNumericStats(vals);
    return { mean: s.mean, minRunMean: s.min, maxRunMean: s.max };
  };
  const itemRange = (vals: readonly number[]) => {
    const s = computeNumericStats(vals);
    return { min: s.min, max: s.max };
  };

  const acrossRuns: StudyDAcrossRunsSummary = {
    runTotalStats: {
      failedRequests: computeNumericStats(
        perRunTotals.map((t) => t.failedRequests),
      ),
      inventedConfirmed: computeNumericStats(
        perRunTotals.map((t) => t.inventedConfirmed),
      ),
      decisionsCovered: computeNumericStats(
        perRunTotals.map((t) => t.decisionsCovered),
      ),
      questionsCount: computeNumericStats(
        perRunTotals.map((t) => t.questionsCount),
      ),
      downgradedCount: computeNumericStats(
        perRunTotals.map((t) => t.downgradedCount),
      ),
      droppedCount: computeNumericStats(
        perRunTotals.map((t) => t.droppedCount),
      ),
      downgradedOrDroppedCount: computeNumericStats(
        perRunTotals.map((t) => t.downgradedOrDroppedCount),
      ),
    },
    perRequestMeanAcrossRuns: {
      inventedConfirmed: meanRange(
        perRunTotals.map((t) =>
          t.requestCount > 0 ? t.inventedConfirmed / t.requestCount : 0,
        ),
      ),
      decisionsCovered: meanRange(
        perRunTotals.map((t) => t.decisionsCoveredMean),
      ),
      questionsCount: meanRange(perRunTotals.map((t) => t.questionsMean)),
      downgradedCount: meanRange(perRunTotals.map((t) => t.downgradedMean)),
      droppedCount: meanRange(perRunTotals.map((t) => t.droppedMean)),
      downgradedOrDroppedCount: meanRange(
        perRunTotals.map((t) => t.downgradedOrDroppedMean),
      ),
    },
    perRequestRunRange: {
      inventedConfirmed: itemRange(runs.map((r) => r.inventedConfirmed)),
      decisionsCovered: itemRange(runs.map((r) => r.decisionsCovered)),
      questionsCount: itemRange(runs.map((r) => r.questionsCount)),
      downgradedCount: itemRange(runs.map((r) => r.downgradedCount)),
      droppedCount: itemRange(runs.map((r) => r.droppedCount)),
      downgradedOrDroppedCount: itemRange(
        runs.map((r) => r.downgradedOrDroppedCount),
      ),
    },
  };

  return {
    generatedDate,
    generatedAtIso,
    model,
    passes,
    studyDRuns,
    concurrency,
    stimulusCount: stimuli.length,
    totalRuns: runs.length,
    failedRunsTotal: runs.filter((r) => !r.ok).length,
    decisionMapping: STUDY_D_DECISION_MAP,
    perRunTotals,
    acrossRuns,
    perRequestSummaries,
    runs,
  };
}

export async function evaluateStudyDDataset(args: {
  stimuli: readonly StudyDStimulus[];
  runsPerRequest: number;
  concurrency: number;
  model: string;
  passes: number;
  callModel: (message: string) => Promise<CallOpenAIResult>;
  now?: Date;
}): Promise<StudyDEvalReport> {
  const {
    stimuli,
    runsPerRequest,
    concurrency,
    model,
    passes,
    callModel,
    now = new Date(),
  } = args;

  const perStimulusRuns = await mapWithConcurrency(
    stimuli,
    concurrency,
    async (stimulus) => {
      const stimulusRuns: StudyDRunRecord[] = [];
      for (let runIdx = 1; runIdx <= runsPerRequest; runIdx += 1) {
        let rawResult: CallOpenAIResult;
        try {
          rawResult = await callModel(stimulus.message);
        } catch (error: unknown) {
          rawResult = {
            ok: false,
            error:
              error instanceof Error ? error.message : "AI request failed.",
          };
        }

        const aiInput = parseAnalyseResponse(rawResult);
        const pipelineResult = runPipeline(stimulus.message, aiInput);
        stimulusRuns.push(
          summariseStudyDRun(stimulus, runIdx, aiInput, pipelineResult),
        );
      }
      return stimulusRuns;
    },
  );

  const allRuns = perStimulusRuns.flat();

  return aggregateStudyDResults({
    generatedDate: now.toISOString().slice(0, 10),
    generatedAtIso: now.toISOString(),
    model,
    passes,
    studyDRuns: runsPerRequest,
    concurrency,
    stimuli,
    runs: allRuns,
  });
}

function escapeCell(text: string): string {
  return text.replace(/\r?\n/g, "\\n").replace(/\|/g, "\\|");
}

function formatRange(min: number, max: number): string {
  return min === max ? `${min}` : `${min}–${max}`;
}

function formatFloatRange(min: number, max: number): string {
  return min === max
    ? min.toFixed(2)
    : `${min.toFixed(2)}–${max.toFixed(2)}`;
}

export function renderStudyDMarkdown(report: StudyDEvalReport): string {
  const runTotals = report.acrossRuns.runTotalStats;
  const perReqMean = report.acrossRuns.perRequestMeanAcrossRuns;

  const lines: string[] = [
    "# BriefReady Study D Evaluation Results",
    "",
    `Generated on ${report.generatedDate} (${report.generatedAtIso}).`,
    "",
    `- **Model:** \`${report.model}\``,
    `- **Passes (\`OPENAI_PASSES\`):** ${report.passes}`,
    `- **STUDY_D_RUNS:** ${report.studyDRuns}`,
    `- **Concurrency:** ${report.concurrency}`,
    `- **Stimuli:** ${report.stimulusCount} (\`eval/stimuli.json\`)`,
    `- **Total runs:** ${report.totalRuns}`,
    `- **Failed runs (API error/timeout/unparseable):** ${report.failedRunsTotal}/${report.totalRuns}`,
    `- **Invented Confirmed (total across all runs, target 0):** **${runTotals.inventedConfirmed.total}**`,
    "",
    "## Summary Across Runs (Mean and Range)",
    "",
    "| Metric | Per-Run Total Mean | Per-Run Total Range | Per-Request Mean (across runs) | Per-Request Run-Mean Range | Per-Item Min–Max |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    `| Invented Confirmed | ${runTotals.inventedConfirmed.mean.toFixed(2)} | ${formatRange(runTotals.inventedConfirmed.min, runTotals.inventedConfirmed.max)} | ${perReqMean.inventedConfirmed.mean.toFixed(2)} | ${formatFloatRange(perReqMean.inventedConfirmed.minRunMean, perReqMean.inventedConfirmed.maxRunMean)} | ${formatRange(report.acrossRuns.perRequestRunRange.inventedConfirmed.min, report.acrossRuns.perRequestRunRange.inventedConfirmed.max)} |`,
    `| Client Questions Generated | ${runTotals.questionsCount.mean.toFixed(2)} | ${formatRange(runTotals.questionsCount.min, runTotals.questionsCount.max)} | ${perReqMean.questionsCount.mean.toFixed(2)} | ${formatFloatRange(perReqMean.questionsCount.minRunMean, perReqMean.questionsCount.maxRunMean)} | ${formatRange(report.acrossRuns.perRequestRunRange.questionsCount.min, report.acrossRuns.perRequestRunRange.questionsCount.max)} |`,
    `| Verifier Downgraded (Confirmed→Unclear) | ${runTotals.downgradedCount.mean.toFixed(2)} | ${formatRange(runTotals.downgradedCount.min, runTotals.downgradedCount.max)} | ${perReqMean.downgradedCount.mean.toFixed(2)} | ${formatFloatRange(perReqMean.downgradedCount.minRunMean, perReqMean.downgradedCount.maxRunMean)} | ${formatRange(report.acrossRuns.perRequestRunRange.downgradedCount.min, report.acrossRuns.perRequestRunRange.downgradedCount.max)} |`,
    `| Verifier Dropped | ${runTotals.droppedCount.mean.toFixed(2)} | ${formatRange(runTotals.droppedCount.min, runTotals.droppedCount.max)} | ${perReqMean.droppedCount.mean.toFixed(2)} | ${formatFloatRange(perReqMean.droppedCount.minRunMean, perReqMean.droppedCount.maxRunMean)} | ${formatRange(report.acrossRuns.perRequestRunRange.droppedCount.min, report.acrossRuns.perRequestRunRange.droppedCount.max)} |`,
    `| Downgraded + Dropped (Total) | ${runTotals.downgradedOrDroppedCount.mean.toFixed(2)} | ${formatRange(runTotals.downgradedOrDroppedCount.min, runTotals.downgradedOrDroppedCount.max)} | ${perReqMean.downgradedOrDroppedCount.mean.toFixed(2)} | ${formatFloatRange(perReqMean.downgradedOrDroppedCount.minRunMean, perReqMean.downgradedOrDroppedCount.maxRunMean)} | ${formatRange(report.acrossRuns.perRequestRunRange.downgradedOrDroppedCount.min, report.acrossRuns.perRequestRunRange.downgradedOrDroppedCount.max)} |`,
    `| Failed Runs | ${runTotals.failedRequests.mean.toFixed(2)}/${report.stimulusCount} | ${formatRange(runTotals.failedRequests.min, runTotals.failedRequests.max)}/${report.stimulusCount} | — | — | — |`,
    "",
    "## Per-Run Totals",
    "",
    "| Run | Requests | Failed | Invented Confirmed | Breakdown (C / U / M / NC) | Questions | Downgraded | Dropped | Downgraded+Dropped |",
    "| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |",
    ...report.perRunTotals.map(
      (t) =>
        `| Run #${t.runIndex} | ${t.requestCount} | ${t.failedRequests} | ${t.inventedConfirmed} | ${t.decisionsConfirmed} / ${t.decisionsUnclear} / ${t.decisionsMissing} / ${t.decisionsNotChecked} | ${t.questionsCount} (mean ${t.questionsMean.toFixed(2)}) | ${t.downgradedCount} | ${t.droppedCount} | ${t.downgradedOrDroppedCount} |`,
    ),
    `| **Mean** | ${report.stimulusCount} | ${runTotals.failedRequests.mean.toFixed(2)} | ${runTotals.inventedConfirmed.mean.toFixed(2)} | — | ${runTotals.questionsCount.mean.toFixed(2)} (${perReqMean.questionsCount.mean.toFixed(2)}/req) | ${runTotals.downgradedCount.mean.toFixed(2)} | ${runTotals.droppedCount.mean.toFixed(2)} | ${runTotals.downgradedOrDroppedCount.mean.toFixed(2)} |`,
    `| **Range** | ${report.stimulusCount} | ${formatRange(runTotals.failedRequests.min, runTotals.failedRequests.max)} | ${formatRange(runTotals.inventedConfirmed.min, runTotals.inventedConfirmed.max)} | — | ${formatRange(runTotals.questionsCount.min, runTotals.questionsCount.max)} | ${formatRange(runTotals.downgradedCount.min, runTotals.downgradedCount.max)} | ${formatRange(runTotals.droppedCount.min, runTotals.droppedCount.max)} | ${formatRange(runTotals.downgradedOrDroppedCount.min, runTotals.downgradedOrDroppedCount.max)} |`,
    "",
    "## Per-Request Results (Mean, Range, and Per-Run Values)",
    "",
    "| ID | Source | Type | Failed | Invented Confirmed (Mean, Range) | Extracted C+U /9 (Mean, Range) | Questions (Mean, Range; Runs) | Downgraded (Mean, Range; Runs) | Dropped (Mean, Range; Runs) |",
    "| --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- |",
    ...report.perRequestSummaries.map((row) => {
      const questionRuns = row.perRunQuestions.join(", ");
      const downgradedRuns = row.perRunDowngraded.join(", ");
      const droppedRuns = row.perRunDropped.join(", ");
      return `| ${row.id} | ${row.source_id} | ${escapeCell(row.project_type)} | ${row.failedRuns}/${row.runCount} | ${row.inventedConfirmed.mean.toFixed(2)} (${formatRange(row.inventedConfirmed.min, row.inventedConfirmed.max)}; total ${row.inventedConfirmed.total}) | ${row.decisionsExtracted.mean.toFixed(2)} (${formatRange(row.decisionsExtracted.min, row.decisionsExtracted.max)}) | ${row.questionsCount.mean.toFixed(2)} (${formatRange(row.questionsCount.min, row.questionsCount.max)}; [${questionRuns}]) | ${row.downgradedCount.mean.toFixed(2)} (${formatRange(row.downgradedCount.min, row.downgradedCount.max)}; [${downgradedRuns}]) | ${row.droppedCount.mean.toFixed(2)} (${formatRange(row.droppedCount.min, row.droppedCount.max)}; [${droppedRuns}]) |`;
    }),
    "",
    "## Study D Decision Mapping",
    "",
    "BriefReady's `CHECKLIST_DECISIONS` (`src/core/checklist.ts`) tracks 10 decisions. All 9 Study D decisions map 1-to-1 to checklist IDs; `design_style` is an extra checklist category outside the Study D measures. The tables below report extracted Confirmed + Unclear points and per-status counts, rather than a fixed-schema coverage score.",
    "",
    "| # | Study D Decision | BriefReady Decision ID | BriefReady Checklist Title |",
    "| ---: | --- | --- | --- |",
    ...report.decisionMapping.map(
      (m, idx) =>
        `| ${idx + 1} | ${escapeCell(m.studyDLabel)} | \`${m.briefReadyDecision}\` | ${escapeCell(m.briefReadyTitle)} |`,
    ),
    "",
    "## Verifier Downgrades, Drops, and Run Failures",
    "",
  ];

  const notableRuns = report.runs.filter(
    (r) => !r.ok || r.downgradedCount > 0 || r.droppedCount > 0 || r.inventedConfirmed > 0,
  );

  if (notableRuns.length === 0) {
    lines.push("No downgrades, drops, invented Confirmed points, or run failures recorded.", "");
  } else {
    lines.push(
      "| ID | Run | Status | Downgraded Points (Reasons) | Dropped Points (Reasons) | Invented Confirmed |",
      "| --- | ---: | --- | --- | --- | --- |",
    );
    for (const r of notableRuns) {
      const statusText = r.ok ? "ok" : `FAILED: ${escapeCell(r.error ?? "error")}`;
      const downgradeText =
        r.downgraded.length > 0
          ? escapeCell(
              r.downgraded
                .map((d) => `${d.decision}="${d.value}" (${d.reason})`)
                .join("; "),
            )
          : "—";
      const dropText =
        r.dropped.length > 0
          ? escapeCell(
              r.dropped
                .map((d) => `${d.decision}="${d.value}" [${d.source}] (${d.reason})`)
                .join("; "),
            )
          : "—";
      const inventedText =
        r.inventedDetails.length > 0
          ? escapeCell(r.inventedDetails.join("; "))
          : String(r.inventedConfirmed);
      lines.push(
        `| ${r.id} | #${r.runIndex} | ${statusText} | ${downgradeText} | ${dropText} | ${inventedText} |`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function writeStudyDOutputs(
  report: StudyDEvalReport,
  paths: StudyDOutputPaths = getStudyDOutputPaths(false),
): { markdown: string } {
  const markdown = renderStudyDMarkdown(report);
  writeFileSync(paths.resultsPath, markdown, "utf8");
  writeFileSync(paths.rawJsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return { markdown };
}

function loadStimuli(): StudyDStimulus[] {
  const raw = readFileSync(STIMULI_PATH, "utf8");
  return JSON.parse(raw) as StudyDStimulus[];
}

describe("Study D evaluation harness", () => {
  let liveReport: StudyDEvalReport | null = null;

  it("validates eval/stimuli.json shape (20 Study D requests)", () => {
    expect(existsSync(STIMULI_PATH)).toBe(true);
    const stimuli = loadStimuli();
    expect(Array.isArray(stimuli)).toBe(true);
    expect(stimuli).toHaveLength(20);

    const seenIds = new Set<string>();
    for (const item of stimuli) {
      expect(typeof item.id).toBe("string");
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(seenIds.has(item.id)).toBe(false);
      seenIds.add(item.id);

      expect(typeof item.source_id).toBe("string");
      expect(item.source_id.trim().length).toBeGreaterThan(0);

      expect(typeof item.project_type).toBe("string");
      expect(item.project_type.trim().length).toBeGreaterThan(0);

      expect(typeof item.message).toBe("string");
      expect(item.message.trim().length).toBeGreaterThan(0);
    }
  });

  it("maps all 9 Study D decisions to existing BriefReady checklist IDs", () => {
    expect(STUDY_D_DECISION_MAP).toHaveLength(9);

    const checklistIds = new Set(CHECKLIST_DECISIONS.map((c) => c.decision));
    const mappedStudyDKeys = new Set<string>();
    const mappedBriefReadyIds = new Set<Decision>();

    for (const entry of STUDY_D_DECISION_MAP) {
      expect(checklistIds.has(entry.briefReadyDecision)).toBe(true);
      expect(mappedStudyDKeys.has(entry.studyDKey)).toBe(false);
      expect(mappedBriefReadyIds.has(entry.briefReadyDecision)).toBe(false);
      mappedStudyDKeys.add(entry.studyDKey);
      mappedBriefReadyIds.add(entry.briefReadyDecision);
    }

    const unmappedChecklist = CHECKLIST_DECISIONS.filter(
      (c) => !mappedBriefReadyIds.has(c.decision),
    ).map((c) => c.decision);
    expect(unmappedChecklist).toEqual(["design_style"]);
  });

  it("parses STUDY_D_RUNS with default 3 and clamp 1-5", () => {
    expect(parseStudyDRuns(undefined)).toBe(3);
    expect(parseStudyDRuns("")).toBe(3);
    expect(parseStudyDRuns("abc")).toBe(3);
    expect(parseStudyDRuns("2.5")).toBe(3);
    expect(parseStudyDRuns("0")).toBe(1);
    expect(parseStudyDRuns("-1")).toBe(1);
    expect(parseStudyDRuns("1")).toBe(1);
    expect(parseStudyDRuns("3")).toBe(3);
    expect(parseStudyDRuns("5")).toBe(5);
    expect(parseStudyDRuns("9")).toBe(5);
  });

  it("aggregates, maps decisions, detects invented Confirmed, and renders markdown with fake AI stub without writing live outputs", async () => {
    const fakeStimuli: StudyDStimulus[] = [
      {
        id: "S01",
        source_id: "J01",
        project_type: "website",
        message:
          "Need a 5 page website with contact form. Maybe budget ₹20000. Hosting is already set up.",
      },
      {
        id: "S02",
        source_id: "J02",
        project_type: "website",
        message:
          "Build an online store with checkout by 15 Jan. Budget ₹40000 fixed. We will provide content.",
      },
    ];

    const callCounters = new Map<string, number>();
    const fakeCallModel = async (message: string): Promise<CallOpenAIResult> => {
      const count = (callCounters.get(message) ?? 0) + 1;
      callCounters.set(message, count);

      if (message.includes("5 page website")) {
        // Run 2 simulates an API timeout without silent retries.
        if (count === 2) {
          return { ok: false, error: "AI request timed out." };
        }
        return {
          ok: true,
          points: [
            {
              decision: "pages",
              value: "5 page",
              suggested_label: "confirmed",
              quotes: ["5 page website"],
              note: "",
            },
            {
              decision: "features",
              value: "contact form",
              suggested_label: "confirmed",
              quotes: ["contact form"],
              note: "",
            },
            {
              // Hedged clause -> verifier downgrades confirmed -> unclear
              decision: "budget",
              value: "₹20000",
              suggested_label: "confirmed",
              quotes: ["Maybe budget ₹20000"],
              note: "",
            },
            {
              // Ungrounded quote -> verifier drops
              decision: "revisions",
              value: "3 rounds",
              suggested_label: "confirmed",
              quotes: ["three rounds of revisions included"],
              note: "",
            },
          ],
        };
      }

      return {
        ok: true,
        points: [
          {
            decision: "features",
            value: "checkout",
            suggested_label: "confirmed",
            quotes: ["checkout"],
            note: "",
          },
          {
            decision: "deadline",
            value: "15 Jan",
            suggested_label: "confirmed",
            quotes: ["by 15 Jan"],
            note: "",
          },
          {
            decision: "budget",
            value: "₹40000",
            suggested_label: "confirmed",
            quotes: ["Budget ₹40000 fixed"],
            note: "",
          },
          {
            decision: "content_provider",
            value: "client provides content",
            suggested_label: "confirmed",
            quotes: ["We will provide content"],
            note: "",
          },
        ],
      };
    };

    const report = await evaluateStudyDDataset({
      stimuli: fakeStimuli,
      runsPerRequest: 3,
      concurrency: 2,
      model: "fake-study-d-model",
      passes: 2,
      callModel: fakeCallModel,
      now: new Date("2026-12-11T00:00:00.000Z"),
    });

    expect(report.totalRuns).toBe(6);
    expect(report.failedRunsTotal).toBe(1);
    expect(report.acrossRuns.runTotalStats.inventedConfirmed.total).toBe(0);

    const s01Summary = report.perRequestSummaries.find((s) => s.id === "S01");
    expect(s01Summary).toBeDefined();
    expect(s01Summary!.failedRuns).toBe(1);
    // Run 1 & 3 cover all 9 (confirmed/unclear/missing); Run 2 failed, so only the
    // facts the rules find (dates, amounts, page counts) are covered: 2/9, and the rest are not_checked.
    expect(s01Summary!.perRunCovered).toEqual([9, 2, 9]);
    expect(s01Summary!.perRunDowngraded).toEqual([1, 0, 1]);
    expect(s01Summary!.perRunDropped).toEqual([1, 0, 1]);
    // Rules-only runs still ask the standard questions, so the failed run is no longer 0.
    expect(s01Summary!.questionsCount.min).toBeGreaterThan(0);
    expect(s01Summary!.questionsCount.max).toBeGreaterThan(0);

    const s02Summary = report.perRequestSummaries.find((s) => s.id === "S02");
    expect(s02Summary).toBeDefined();
    expect(s02Summary!.failedRuns).toBe(0);
    expect(s02Summary!.perRunCovered).toEqual([9, 9, 9]);
    expect(s02Summary!.decisionsExtracted.mean).toBe(4);

    // Direct check that independent invented-Confirmed detector catches an unverified Confirmed point
    const syntheticInvented = countInventedConfirmedAgainstText(
      fakeStimuli[0].message,
      [
        {
          id: "fake-1",
          decision: "budget",
          value: "₹99999",
          label: "confirmed",
          quotes: ["Maybe budget ₹20000"],
          spans: [{ start: 40, end: 59 }],
          snapped: false,
        },
      ],
    );
    expect(syntheticInvented.count).toBe(1);

    const tempDir = mkdtempSync(join(tmpdir(), "briefready-studyd-offline-"));
    try {
      const paths: StudyDOutputPaths = {
        resultsPath: join(tempDir, "study-d-results.md"),
        rawJsonPath: join(tempDir, "study-d-raw.json"),
      };
      const { markdown } = writeStudyDOutputs(report, paths);

      expect(existsSync(paths.resultsPath)).toBe(true);
      expect(existsSync(paths.rawJsonPath)).toBe(true);
      expect(markdown).toContain("# BriefReady Study D Evaluation Results");
      expect(markdown).toContain("`fake-study-d-model`");
      expect(markdown).toContain("Passes (`OPENAI_PASSES`)");
      expect(markdown).toContain("2026-12-11");
      expect(markdown).toContain("FAILED: AI request timed out.");
      expect(markdown).toContain("hedged wording");
      expect(markdown).toContain("no evidence in the request");
      expect(markdown).not.toContain("Decisions Covered (of 9)");
      expect(markdown).not.toContain("9.00/9");

      const parsedRaw = JSON.parse(
        readFileSync(paths.rawJsonPath, "utf8"),
      ) as StudyDEvalReport;
      expect(parsedRaw.runs).toHaveLength(6);
      expect(parsedRaw.failedRunsTotal).toBe(1);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  const liveRunsCount = parseStudyDRuns(process.env.STUDY_D_RUNS);

  it("writes live runs separately from the stored baseline files", () => {
    const stored = getStudyDOutputPaths(false);
    const live = getStudyDOutputPaths(true);
    expect(live.resultsPath).toBe(resolve(EVAL_DIR, "study-d-live-results.md"));
    expect(live.rawJsonPath).toBe(resolve(EVAL_DIR, "study-d-live-raw.json"));
    expect(live).not.toEqual(stored);
  });

  it("archives existing live outputs before a later live run replaces them", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "study-d-live-archive-"));
    try {
      const paths = {
        resultsPath: join(tempDir, "study-d-live-results.md"),
        rawJsonPath: join(tempDir, "study-d-live-raw.json"),
      };
      writeFileSync(paths.resultsPath, "previous report", "utf8");
      writeFileSync(paths.rawJsonPath, "previous raw output", "utf8");
      const archived = archiveExistingLiveOutputs(
        paths,
        tempDir,
        new Date("2026-12-14T15:17:28.069Z"),
      );
      expect(archived).not.toBeNull();
      expect(readFileSync(archived!.resultsPath, "utf8")).toBe("previous report");
      expect(readFileSync(archived!.rawJsonPath, "utf8")).toBe("previous raw output");
      expect(readFileSync(paths.resultsPath, "utf8")).toBe("previous report");
      expect(readFileSync(paths.rawJsonPath, "utf8")).toBe("previous raw output");
      const secondArchive = archiveExistingLiveOutputs(
        paths,
        tempDir,
        new Date("2026-12-14T15:17:28.069Z"),
      );
      expect(secondArchive?.resultsPath).not.toBe(archived!.resultsPath);
      expect(readFileSync(archived!.resultsPath, "utf8")).toBe("previous report");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("preserves a lone live output before rewriting a partial pair", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "study-d-live-partial-archive-"));
    try {
      const paths = {
        resultsPath: join(tempDir, "study-d-live-results.md"),
        rawJsonPath: join(tempDir, "study-d-live-raw.json"),
      };
      writeFileSync(paths.resultsPath, "partial previous report", "utf8");
      const archived = archiveExistingLiveOutputs(
        paths,
        tempDir,
        new Date("2026-12-14T15:17:28.069Z"),
      );
      expect(archived).not.toBeNull();
      expect(readFileSync(archived!.resultsPath, "utf8")).toBe("partial previous report");
      expect(existsSync(archived!.rawJsonPath)).toBe(false);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it(
    "evaluates all 20 Study D stimuli live when OPENAI_API_KEY and OPENAI_MODEL are set",
    async () => {
      const liveEnabled =
        process.env.LIVE === "1" || process.env.RUN_LIVE_EVAL === "1";
      const apiKey = process.env.OPENAI_API_KEY?.trim();
      const model = process.env.OPENAI_MODEL?.trim();

      if (!liveEnabled || !apiKey || !model) {
        liveReport = null;
        return;
      }

      const stimuli = loadStimuli();
      const passes = resolvePassCount(process.env.OPENAI_PASSES);

      liveReport = await evaluateStudyDDataset({
        stimuli,
        runsPerRequest: liveRunsCount,
        concurrency: STUDY_D_CONCURRENCY,
        model,
        passes,
        callModel: (message) =>
          callOpenAIMultiPass(message, {
            apiKey,
            model,
            temperature: process.env.OPENAI_TEMPERATURE,
            passes: process.env.OPENAI_PASSES,
          }),
      });

      expect(liveReport.acrossRuns.runTotalStats.inventedConfirmed.total).toBe(
        0,
      );
      expect(liveReport.failedRunsTotal).toBe(0);
    },
    Math.max(300_000, liveRunsCount * 240_000),
  );

  afterAll(() => {
    const liveEnabled =
      process.env.LIVE === "1" || process.env.RUN_LIVE_EVAL === "1";
    if (!liveEnabled || !liveReport) {
      return;
    }
    const livePaths = getStudyDOutputPaths(true);
    archiveExistingLiveOutputs(livePaths, EVAL_DIR);
    writeStudyDOutputs(liveReport, livePaths);
    console.log(
      `\n[Study D] model=${liveReport.model} passes=${liveReport.passes} runs=${liveReport.studyDRuns} total=${liveReport.totalRuns} failed=${liveReport.failedRunsTotal} inventedConfirmed=${liveReport.acrossRuns.runTotalStats.inventedConfirmed.total}`,
    );
  });
});
