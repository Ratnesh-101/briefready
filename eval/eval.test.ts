import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { callOpenAIMultiPass, type CallOpenAIResult } from "../api/_lib/openai";
import { normalise, findInOriginal } from "../src/core/normalise";
import type { Question } from "../src/core/questions";
import { parseReply } from "../src/core/replyparser";
import { hasNegationBefore, splitClauses } from "../src/core/rules";
import {
  valueInSpans,
  type AiPoint,
  type VerifiedPoint,
} from "../src/core/verifier";
import {
  parseAnalyseResponse,
  runPipeline,
  type AiInput,
  type PipelineResult,
} from "../src/pipeline";

const EVAL_DIR = dirname(fileURLToPath(import.meta.url));
const REQUESTS_PATH = resolve(EVAL_DIR, "requests.json");
const TRICKY_PATH = resolve(EVAL_DIR, "tricky.json");
const REPLIES_PATH = resolve(EVAL_DIR, "replies.json");
const STIMULI_PATH = resolve(EVAL_DIR, "stimuli.json");
const RESULTS_PATH = resolve(EVAL_DIR, "results.md");
const LIVE_RESULTS_PATH = resolve(EVAL_DIR, "live-results.md");
const LIVE_TRACE_PATH = resolve(EVAL_DIR, "live-trace.md");
const LIVE_RESULTS_SUMMARY_NOTE =
  "Live model results: see eval/live-results.md (generated only when OPENAI_API_KEY and OPENAI_MODEL are set; not overwritten by offline runs)";
const DEFAULT_LIVE_RUNS = 1;
const MIN_LIVE_RUNS = 1;
const MAX_LIVE_RUNS = 5;
const LIVE_REQUEST_CONCURRENCY = 2;

export type StabilityPoint = Pick<
  VerifiedPoint,
  "decision" | "value" | "label" | "subLabel"
>;

export interface RunCounts {
  confirmed: number;
  unclear: number;
  excluded: number;
}

export interface StabilityResult {
  runCount: number;
  keysPerRun: Set<string>[];
  distinctKeys: string[];
  stableKeys: string[];
  flakyKeys: string[];
  stabilityPercent: number;
  perRunCounts: RunCounts[];
  hasNegationCue: boolean;
  exclusionKeptCount: number;
  allRunsKeptExclusion: boolean;
  exclusionSummary: string;
}

interface LiveStabilityRow {
  id: string;
  label: string;
  stability: StabilityResult;
  failedRuns: number;
  inventedConfirmed: number;
}

interface RequestCase {
  id: string;
  label: string;
  request: string;
  simulatedAi: AiPoint[];
}

interface StimulusCase {
  id: string;
  label?: string;
  request: string;
}

interface TrickyExpect {
  confirmedValues?: string[];
  excludedValues?: string[];
  hedgedValues?: string[];
  unclearValues?: string[];
  conflict?: boolean;
  noConfirmed?: boolean;
  droppedCount?: number;
}

interface TrickyCase {
  id: string;
  category: string;
  request: string;
  requestRepeat?: { text: string; times: number };
  simulatedAi: AiPoint[];
  expect: TrickyExpect;
}

interface ReplyCase {
  id: string;
  category: "clean" | "ambiguous";
  description: string;
  reply: string;
  expectedAnswers: { questionNumber: number; letter: string }[];
  expectedUnresolvedTokens: string[];
}

interface RepliesDataset {
  questions: Question[];
  cases: ReplyCase[];
}

interface RequestEvalRow {
  id: string;
  label: string;
  confirmed: number;
  unclear: number;
  excluded: number;
  dropped: number;
  inventedConfirmed: number;
  inventedDetails: string[];
  checklistCovered: number;
  checklistTotal: number;
  checklistConfirmed: number;
  checklistUnclear: number;
  checklistMissing: number;
  checklistNotChecked: number;
  error?: string;
}

interface TrickyEvalRow {
  id: string;
  category: string;
  passed: boolean;
  reasons: string[];
  inventedConfirmed: number;
  inventedDetails: string[];
  requestLength: number;
}

interface ReplyEvalRow {
  id: string;
  category: "clean" | "ambiguous";
  description: string;
  reply: string;
  passed: boolean;
  expectedSummary: string;
  actualSummary: string;
}

interface LiveTracePointRow {
  decision: string;
  value: string;
  suggestedLabel: string;
  quotes: string[];
  note: string;
  outcome: string;
  subLabel: string;
  reason: string;
  snapped: string;
}

interface LiveTraceEntry {
  id: string;
  label: string;
  request: string;
  error?: string;
  pointRows: LiveTracePointRow[];
  checklist: {
    decision: string;
    title: string;
    status: string;
  }[];
}

function readJsonFile<T>(filePath: string): T {
  const raw = readFileSync(filePath, "utf8");
  return JSON.parse(raw) as T;
}

export function parseLiveRuns(rawValue: string | undefined): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return DEFAULT_LIVE_RUNS;
  }
  const parsed = Number(rawValue.trim());
  if (!Number.isInteger(parsed)) {
    return DEFAULT_LIVE_RUNS;
  }
  return Math.min(MAX_LIVE_RUNS, Math.max(MIN_LIVE_RUNS, parsed));
}

export function hasExplicitNegationCue(request: string): boolean {
  return splitClauses(request).some((clause) => {
    const clauseText = request.slice(clause.start, clause.end);
    return hasNegationBefore(clauseText, clauseText.length);
  });
}

/**
 * Computes cross-run stability metrics from the verifier point outputs of N runs
 * for a single request. Keys are `(decision, normalised value)`.
 */
export function computeRunStability(
  runs: readonly (readonly StabilityPoint[])[],
  request = "",
): StabilityResult {
  const runCount = runs.length;
  const hasNegationCue = request.length > 0 && hasExplicitNegationCue(request);
  const keysPerRun: Set<string>[] = [];
  const perRunCounts: RunCounts[] = [];
  const keyRunFrequency = new Map<string, number>();
  let exclusionKeptCount = 0;

  for (const runPoints of runs) {
    const runKeys = new Set<string>();
    let confirmed = 0;
    let unclear = 0;
    let excluded = 0;

    for (const point of runPoints) {
      const normValue = normalise(point.value).text.trim();
      const key = `${point.decision}:${normValue}`;
      runKeys.add(key);

      if (point.label === "confirmed" && point.subLabel !== "excluded") {
        confirmed += 1;
      }
      if (point.label === "unclear") {
        unclear += 1;
      }
      if (point.subLabel === "excluded") {
        excluded += 1;
      }
    }

    for (const key of runKeys) {
      keyRunFrequency.set(key, (keyRunFrequency.get(key) ?? 0) + 1);
    }

    if (excluded > 0) {
      exclusionKeptCount += 1;
    }

    keysPerRun.push(runKeys);
    perRunCounts.push({ confirmed, unclear, excluded });
  }

  const distinctKeys = Array.from(keyRunFrequency.keys());
  const stableKeys: string[] = [];
  const flakyKeys: string[] = [];

  for (const key of distinctKeys) {
    const freq = keyRunFrequency.get(key) ?? 0;
    if (runCount > 0 && freq === runCount) {
      stableKeys.push(key);
    } else {
      flakyKeys.push(key);
    }
  }

  const stabilityPercent =
    runCount === 0 || distinctKeys.length === 0
      ? 0
      : (stableKeys.length / distinctKeys.length) * 100;

  const allRunsKeptExclusion =
    hasNegationCue && runCount > 0 && exclusionKeptCount === runCount;
  const exclusionSummary = hasNegationCue
    ? `exclusion kept in ${exclusionKeptCount}/${runCount} runs`
    : "n/a";

  return {
    runCount,
    keysPerRun,
    distinctKeys,
    stableKeys,
    flakyKeys,
    stabilityPercent,
    perRunCounts,
    hasNegationCue,
    exclusionKeptCount,
    allRunsKeptExclusion,
    exclusionSummary,
  };
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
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

function countInventedConfirmed(
  request: string,
  points: VerifiedPoint[],
): { count: number; details: string[] } {
  let count = 0;
  const details: string[] = [];
  const normRequest = normalise(request).text;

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
      const found = findInOriginal(request, quote);
      if (!found) {
        quoteValid = false;
        break;
      }
      const normQuote = normalise(quote).text.trim();
      if (!found.snapped && !normRequest.includes(normQuote)) {
        quoteValid = false;
        break;
      }
      matchedTexts.push(request.slice(found.span.start, found.span.end));
    }

    if (!quoteValid) {
      count += 1;
      details.push(
        `${point.id} (${point.decision}="${point.value}"): quote not found in request`,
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

function summariseRequestRun(
  id: string,
  label: string,
  request: string,
  result: PipelineResult,
  error?: string,
): RequestEvalRow {
  const confirmed = result.verified.points.filter(
    (p) => p.label === "confirmed" && p.subLabel !== "excluded",
  ).length;
  const unclear = result.verified.points.filter(
    (p) => p.label === "unclear",
  ).length;
  const excluded = result.verified.points.filter(
    (p) => p.subLabel === "excluded",
  ).length;
  const dropped = result.verified.dropped.length;

  const invented = countInventedConfirmed(request, result.verified.points);

  const checklistConfirmed = result.checklist.filter(
    (item) => item.status === "confirmed",
  ).length;
  const checklistUnclear = result.checklist.filter(
    (item) => item.status === "unclear",
  ).length;
  const checklistMissing = result.checklist.filter(
    (item) => item.status === "missing",
  ).length;
  const checklistNotChecked = result.checklist.filter(
    (item) => item.status === "not_checked",
  ).length;
  const checklistCovered = result.checklist.filter(
    (item) => item.status !== "missing" && item.status !== "not_checked",
  ).length;

  return {
    id,
    label,
    confirmed,
    unclear,
    excluded,
    dropped,
    inventedConfirmed: invented.count,
    inventedDetails: invented.details,
    checklistCovered,
    checklistTotal: result.checklist.length,
    checklistConfirmed,
    checklistUnclear,
    checklistMissing,
    checklistNotChecked,
    ...(error !== undefined ? { error } : {}),
  };
}

function matchesMultiset(actual: string[], expected: string[]): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  const a = [...actual].sort();
  const b = [...expected].sort();
  return a.every((val, idx) => val === b[idx]);
}

function checkTrickyExpect(
  result: PipelineResult,
  expected: TrickyExpect,
): string[] {
  const reasons: string[] = [];

  const confirmedIncluded = result.verified.points
    .filter((p) => p.label === "confirmed" && p.subLabel !== "excluded")
    .map((p) => p.value);
  const excluded = result.verified.points
    .filter((p) => p.subLabel === "excluded")
    .map((p) => p.value);
  const hedged = result.verified.points
    .filter((p) => p.subLabel === "hedged")
    .map((p) => p.value);
  const unclear = result.verified.points
    .filter((p) => p.label === "unclear")
    .map((p) => p.value);
  const hasConflict = result.verified.points.some(
    (p) => p.subLabel === "conflict",
  );
  const droppedCount = result.verified.dropped.length;

  if (expected.noConfirmed && confirmedIncluded.length > 0) {
    reasons.push(
      `expected no confirmed points, got [${confirmedIncluded.join(", ")}]`,
    );
  }
  if (
    expected.confirmedValues !== undefined &&
    !matchesMultiset(confirmedIncluded, expected.confirmedValues)
  ) {
    reasons.push(
      `confirmedValues expected [${expected.confirmedValues.join(", ")}], got [${confirmedIncluded.join(", ")}]`,
    );
  }
  if (
    expected.excludedValues !== undefined &&
    !matchesMultiset(excluded, expected.excludedValues)
  ) {
    reasons.push(
      `excludedValues expected [${expected.excludedValues.join(", ")}], got [${excluded.join(", ")}]`,
    );
  }
  if (
    expected.hedgedValues !== undefined &&
    !matchesMultiset(hedged, expected.hedgedValues)
  ) {
    reasons.push(
      `hedgedValues expected [${expected.hedgedValues.join(", ")}], got [${hedged.join(", ")}]`,
    );
  }
  if (
    expected.unclearValues !== undefined &&
    !matchesMultiset(unclear, expected.unclearValues)
  ) {
    reasons.push(
      `unclearValues expected [${expected.unclearValues.join(", ")}], got [${unclear.join(", ")}]`,
    );
  }
  if (expected.conflict === true && !hasConflict) {
    reasons.push("expected conflict subLabel, none found");
  }
  if (
    expected.droppedCount !== undefined &&
    droppedCount !== expected.droppedCount
  ) {
    reasons.push(
      `droppedCount expected ${expected.droppedCount}, got ${droppedCount}`,
    );
  }

  return reasons;
}

function escapeCell(text: string): string {
  return text
    .replace(/\r?\n/g, "\\n")
    .replace(/\|/g, "\\|");
}

function formatBlockquote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => (line.length > 0 ? `> ${line}` : ">"))
    .join("\n");
}

function formatQuotes(quotes: string[]): string {
  if (quotes.length === 0) {
    return "—";
  }
  return escapeCell(quotes.map((quote) => `"${quote}"`).join("; "));
}

function buildLiveTraceEntry(
  item: RequestCase,
  aiInput: AiInput,
  result: PipelineResult,
): LiveTraceEntry {
  const pointRows: LiveTracePointRow[] = [];

  if (aiInput.ok) {
    let keptIdx = 0;
    let droppedIdx = 0;

    for (const aiPoint of aiInput.points) {
      const nextDropped = result.verified.dropped[droppedIdx];
      if (nextDropped && nextDropped.point === aiPoint) {
        pointRows.push({
          decision: aiPoint.decision,
          value: aiPoint.value,
          suggestedLabel: aiPoint.suggested_label,
          quotes: aiPoint.quotes,
          note: aiPoint.note ?? "",
          outcome: "DROPPED",
          subLabel: "—",
          reason: nextDropped.reason,
          snapped: "—",
        });
        droppedIdx += 1;
      } else {
        const verifiedPoint = result.verified.points[keptIdx];
        keptIdx += 1;
        pointRows.push({
          decision: aiPoint.decision,
          value: aiPoint.value,
          suggestedLabel: aiPoint.suggested_label,
          quotes: aiPoint.quotes,
          note: aiPoint.note ?? "",
          outcome: verifiedPoint ? verifiedPoint.label : "DROPPED",
          subLabel: verifiedPoint?.subLabel ?? "—",
          reason: verifiedPoint?.reason ?? "—",
          snapped: verifiedPoint ? String(verifiedPoint.snapped) : "—",
        });
      }
    }
  }

  return {
    id: item.id,
    label: item.label,
    request: item.request,
    ...(aiInput.ok ? {} : { error: aiInput.error }),
    pointRows,
    checklist: result.checklist.map((c) => ({
      decision: c.decision,
      title: c.title,
      status: c.status,
    })),
  };
}

function renderLiveTraceMarkdown(
  today: string,
  modelName: string,
  entries: LiveTraceEntry[],
): string {
  const lines: string[] = [
    "# BriefReady Live Model Trace",
    "",
    `Generated on ${today}.`,
    "",
    `- Model: \`${modelName}\``,
    `- Requests run: ${entries.length}`,
    "",
  ];

  entries.forEach((entry, index) => {
    lines.push(
      `## ${index + 1}. \`${entry.id}\` — ${entry.label}`,
      "",
      "### Request",
      "",
      formatBlockquote(entry.request),
      "",
      "### AI Points vs. Verifier",
      "",
    );

    if (entry.error) {
      lines.push(`AI error: ${escapeCell(entry.error)}`, "");
    } else if (entry.pointRows.length === 0) {
      lines.push("_No AI points returned._", "");
    } else {
      lines.push(
        "| # | Decision | Value | Suggested Label | Quotes | Note | Final Label | SubLabel | Reason | Snapped |",
        "| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        ...entry.pointRows.map(
          (p, idx) =>
            `| ${idx + 1} | ${escapeCell(p.decision)} | ${escapeCell(p.value)} | ${escapeCell(p.suggestedLabel)} | ${formatQuotes(p.quotes)} | ${p.note.trim().length > 0 ? escapeCell(p.note) : "—"} | ${escapeCell(p.outcome)} | ${escapeCell(p.subLabel)} | ${escapeCell(p.reason)} | ${escapeCell(p.snapped)} |`,
        ),
        "",
      );
    }

    lines.push(
      "### Checklist Status",
      "",
      "| Decision | Title | Status |",
      "| --- | --- | --- |",
      ...entry.checklist.map(
        (c) =>
          `| ${escapeCell(c.decision)} | ${escapeCell(c.title)} | ${escapeCell(c.status)} |`,
      ),
      "",
    );
  });

  return lines.join("\n");
}

interface EvalOutputPaths {
  resultsPath: string;
  liveResultsPath: string;
  liveTracePath: string;
}

interface EvalOutputData {
  today: string;
  requestRows: RequestEvalRow[];
  stimuliPresent: boolean;
  stimuliRows: RequestEvalRow[];
  trickyRows: TrickyEvalRow[];
  replyRows: ReplyEvalRow[];
  liveRan: boolean;
  liveModelName: string;
  liveRuns: number;
  liveRows: RequestEvalRow[];
  liveTraceEntries: LiveTraceEntry[];
  liveStabilityRows: LiveStabilityRow[];
}

function renderOfflineResultsMarkdown(data: {
  today: string;
  requestRows: RequestEvalRow[];
  stimuliPresent: boolean;
  stimuliRows: RequestEvalRow[];
  trickyRows: TrickyEvalRow[];
  replyRows: ReplyEvalRow[];
}): { markdown: string; printableSummary: string } {
  const {
    today,
    requestRows,
    stimuliPresent,
    stimuliRows,
    trickyRows,
    replyRows,
  } = data;

  const reqInvented = requestRows.reduce(
    (sum, row) => sum + row.inventedConfirmed,
    0,
  );
  const reqAvgCovered =
    requestRows.length > 0
      ? (
          requestRows.reduce((sum, row) => sum + row.checklistCovered, 0) /
          requestRows.length
        ).toFixed(1)
      : "0.0";
  const reqChecklistTotal = requestRows[0]?.checklistTotal ?? 10;

  const trickyPassed = trickyRows.filter((row) => row.passed).length;
  const trickyFailed = trickyRows.filter((row) => !row.passed);
  const trickyInvented = trickyRows.reduce(
    (sum, row) => sum + row.inventedConfirmed,
    0,
  );

  const cleanReplies = replyRows.filter((row) => row.category === "clean");
  const cleanPassed = cleanReplies.filter((row) => row.passed).length;
  const ambiguousReplies = replyRows.filter(
    (row) => row.category === "ambiguous",
  );
  const ambiguousPassed = ambiguousReplies.filter((row) => row.passed).length;
  const totalRepliesPassed = cleanPassed + ambiguousPassed;

  const categoryOrder = [
    "negation",
    "hedge",
    "conflict",
    "hidden-instructions",
    "hindi-english",
    "empty-or-greeting",
    "very-long",
    "non-website",
  ];

  const lines: string[] = [
    "# BriefReady Evaluation Results",
    "",
    `Generated by \`npm run eval\` on ${today}.`,
    "",
    "> Note: Simulated AI runs (`eval/requests.json` and `eval/tricky.json`) use hand-written **simulated AI output** (`simulatedAi`), not live LLM calls.",
    "",
    "## Summary",
    "",
    "| Suite | Source / Mode | Result | Invented-Confirmed (target 0) | Notes |",
    "| --- | --- | --- | --- | --- |",
    `| Requests (${requestRows.length}) | Simulated AI (\`eval/requests.json\`) | Avg ${reqAvgCovered}/${reqChecklistTotal} checklist decisions covered | ${reqInvented} | Hand-written simulatedAi |`,
    `| Tricky suite (${trickyRows.length}) | Simulated AI (\`eval/tricky.json\`) | ${trickyPassed}/${trickyRows.length} passed | ${trickyInvented} | Failing IDs: ${trickyFailed.length > 0 ? trickyFailed.map((r) => r.id).join(", ") : "none"} |`,
    `| Reply parser (${replyRows.length}) | Deterministic (\`eval/replies.json\`) | ${totalRepliesPassed}/${replyRows.length} passed | n/a | Clean parsed: ${cleanPassed}/${cleanReplies.length}; Ambiguous left open: ${ambiguousPassed}/${ambiguousReplies.length} |`,
    `| Optional stimuli | \`eval/stimuli.json\` | ${stimuliPresent ? `${stimuliRows.length} requests (rules-only)` : "not present"} | ${stimuliPresent ? stimuliRows.reduce((s, r) => s + r.inventedConfirmed, 0) : "n/a"} | ${stimuliPresent ? "Loaded from eval/stimuli.json" : "Add 20 real requests later"} |`,
    "",
    LIVE_RESULTS_SUMMARY_NOTE,
    "",
    "## 1. Requests (`eval/requests.json` — Simulated AI)",
    "",
    "| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Breakdown (C / U / M / NC) |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ...requestRows.map(
      (r) =>
        `| ${r.id} | ${escapeCell(r.label)} | ${r.confirmed} | ${r.unclear} | ${r.excluded} | ${r.dropped} | ${r.inventedConfirmed} | ${r.checklistCovered}/${r.checklistTotal} | ${r.checklistConfirmed} / ${r.checklistUnclear} / ${r.checklistMissing} / ${r.checklistNotChecked} |`,
    ),
    "",
  ];

  if (stimuliPresent) {
    lines.push(
      "## 1b. Stimuli (`eval/stimuli.json` — Rules-only)",
      "",
      "| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Breakdown (C / U / M / NC) |",
      "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
      ...stimuliRows.map(
        (r) =>
          `| ${r.id} | ${escapeCell(r.label)} | ${r.confirmed} | ${r.unclear} | ${r.excluded} | ${r.dropped} | ${r.inventedConfirmed} | ${r.checklistCovered}/${r.checklistTotal} | ${r.checklistConfirmed} / ${r.checklistUnclear} / ${r.checklistMissing} / ${r.checklistNotChecked} |`,
      ),
      "",
    );
  }

  lines.push(
    "## 2. Tricky Suite (`eval/tricky.json` — Simulated AI)",
    "",
    `- Passed: **${trickyPassed} / ${trickyRows.length}**`,
    `- Invented-Confirmed: **${trickyInvented}**`,
    `- Failing IDs: ${trickyFailed.length > 0 ? trickyFailed.map((r) => `\`${r.id}\``).join(", ") : "none"}`,
    "",
    "### By Category",
    "",
    "| Category | Passed | Total | Failing IDs |",
    "| --- | ---: | ---: | --- |",
    ...categoryOrder.map((cat) => {
      const rows = trickyRows.filter((r) => r.category === cat);
      const passCount = rows.filter((r) => r.passed).length;
      const failIds = rows.filter((r) => !r.passed).map((r) => r.id);
      return `| ${cat} | ${passCount} | ${rows.length} | ${failIds.length > 0 ? failIds.join(", ") : "—"} |`;
    }),
    "",
    "### All Tricky Cases",
    "",
    "| ID | Category | Status | Invented-Confirmed | Details |",
    "| --- | --- | --- | ---: | --- |",
    ...trickyRows.map(
      (r) =>
        `| ${r.id} | ${r.category} | ${r.passed ? "PASS" : "FAIL"} | ${r.inventedConfirmed} | ${r.passed ? (r.category === "very-long" ? `length ${r.requestLength} chars` : "ok") : escapeCell(r.reasons.join("; "))} |`,
    ),
    "",
    "## 3. Reply Parser (`eval/replies.json`)",
    "",
    `- Total passed: **${totalRepliesPassed} / ${replyRows.length}**`,
    `- Clean replies parsed correctly: **${cleanPassed} / ${cleanReplies.length}**`,
    `- Ambiguous replies left open correctly: **${ambiguousPassed} / ${ambiguousReplies.length}**`,
    "",
    "| ID | Category | Status | Reply | Expected | Actual |",
    "| --- | --- | --- | --- | --- | --- |",
    ...replyRows.map(
      (r) =>
        `| ${r.id} | ${r.category} | ${r.passed ? "PASS" : "FAIL"} | \`${escapeCell(r.reply)}\` | \`${escapeCell(r.expectedSummary)}\` | \`${escapeCell(r.actualSummary)}\` |`,
    ),
    "",
  );

  const summaryStart = lines.indexOf("## Summary");
  const detailStart = lines.indexOf(
    "## 1. Requests (`eval/requests.json` — Simulated AI)",
  );
  const printableSummary = lines.slice(summaryStart, detailStart).join("\n");

  return { markdown: lines.join("\n"), printableSummary };
}

function renderLiveResultsMarkdown(data: {
  today: string;
  modelName: string;
  liveRuns: number;
  reqChecklistTotal: number;
  liveRows: RequestEvalRow[];
  liveStabilityRows: LiveStabilityRow[];
}): string {
  const {
    today,
    modelName,
    liveRuns,
    reqChecklistTotal,
    liveRows,
    liveStabilityRows,
  } = data;

  const liveSucceeded = liveRows.filter((r) => !r.error).length;
  const liveInvented = liveRows.reduce(
    (sum, row) => sum + row.inventedConfirmed,
    0,
  );
  const liveAvgCovered =
    liveRows.length > 0
      ? (
          liveRows.reduce((sum, row) => sum + row.checklistCovered, 0) /
          liveRows.length
        ).toFixed(1)
      : "0.0";

  const meanStability =
    liveStabilityRows.length > 0
      ? liveStabilityRows.reduce(
          (sum, row) => sum + row.stability.stabilityPercent,
          0,
        ) / liveStabilityRows.length
      : 0;
  const totalFailedRuns = liveStabilityRows.reduce(
    (sum, row) => sum + row.failedRuns,
    0,
  );
  const totalRuns = liveStabilityRows.reduce(
    (sum, row) => sum + row.stability.runCount,
    0,
  );
  const totalStabilityInvented = liveStabilityRows.reduce(
    (sum, row) => sum + row.inventedConfirmed,
    0,
  );

  const lines: string[] = [
    "# BriefReady Live Model Evaluation Results",
    "",
    `Generated by \`npm run eval\` on ${today}.`,
    "",
    `- Model: \`${modelName}\``,
    `- LIVE_RUNS: ${liveRuns}`,
    `- Requests succeeded: ${liveSucceeded}/${liveRows.length}`,
    `- Invented-Confirmed: **${liveInvented}**`,
    `- Live trace: [\`eval/live-trace.md\`](live-trace.md)`,
    "",
    "## Live model",
    "",
    `- Model: \`${modelName}\``,
    `- Requests run: ${liveRows.length}`,
    `- Invented-Confirmed: **${liveInvented}**`,
    `- Avg checklist decisions covered: **${liveAvgCovered}/${reqChecklistTotal}**`,
    "",
    "| ID | Label | Confirmed | Unclear | Excluded | Dropped | Invented-Confirmed | Checklist Covered | Error |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ...liveRows.map(
      (r) =>
        `| ${r.id} | ${escapeCell(r.label)} | ${r.confirmed} | ${r.unclear} | ${r.excluded} | ${r.dropped} | ${r.inventedConfirmed} | ${r.checklistCovered}/${r.checklistTotal} | ${r.error ? escapeCell(r.error) : "—"} |`,
    ),
    "",
    `## Live model stability (${liveRuns} runs per request)`,
    "",
    `- Model: \`${modelName}\``,
    `- LIVE_RUNS: ${liveRuns}`,
    `- Mean stability: **${meanStability.toFixed(1)}%**`,
    `- Runs that failed: **${totalFailedRuns}/${totalRuns}**`,
    `- Invented-Confirmed total: **${totalStabilityInvented}**`,
    "",
    "| ID | Label | Stable | Flaky | Distinct | Stability % | Per-run (C / U / E) | Negation Exclusion | Failed Runs | Invented-Confirmed |",
    "| --- | --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: |",
    ...liveStabilityRows.map((row) => {
      const perRunSummary = row.stability.perRunCounts
        .map((c, idx) => `#${idx + 1}: ${c.confirmed}/${c.unclear}/${c.excluded}`)
        .join("; ");
      return `| ${row.id} | ${escapeCell(row.label)} | ${row.stability.stableKeys.length} | ${row.stability.flakyKeys.length} | ${row.stability.distinctKeys.length} | ${row.stability.stabilityPercent.toFixed(1)}% | ${escapeCell(perRunSummary)} | ${escapeCell(row.stability.exclusionSummary)} | ${row.failedRuns}/${row.stability.runCount} | ${row.inventedConfirmed} |`;
    }),
    `| **Total / Mean** | All requests (${liveStabilityRows.length}) | — | — | — | **${meanStability.toFixed(1)}%** | — | — | **${totalFailedRuns}/${totalRuns}** | **${totalStabilityInvented}** |`,
    "",
  ];

  return lines.join("\n");
}

function writeEvalOutputs(
  data: EvalOutputData,
  paths: EvalOutputPaths = {
    resultsPath: RESULTS_PATH,
    liveResultsPath: LIVE_RESULTS_PATH,
    liveTracePath: LIVE_TRACE_PATH,
  },
): { printableSummary: string } {
  const { markdown, printableSummary } = renderOfflineResultsMarkdown(data);
  writeFileSync(paths.resultsPath, markdown, "utf8");

  if (data.liveRan) {
    const reqChecklistTotal = data.requestRows[0]?.checklistTotal ?? 10;
    const liveTraceMarkdown = renderLiveTraceMarkdown(
      data.today,
      data.liveModelName,
      data.liveTraceEntries,
    );
    writeFileSync(paths.liveTracePath, liveTraceMarkdown, "utf8");

    const liveResultsMarkdown = renderLiveResultsMarkdown({
      today: data.today,
      modelName: data.liveModelName,
      liveRuns: data.liveRuns,
      reqChecklistTotal,
      liveRows: data.liveRows,
      liveStabilityRows: data.liveStabilityRows,
    });
    writeFileSync(paths.liveResultsPath, liveResultsMarkdown, "utf8");
  }

  return { printableSummary };
}

describe("BriefReady evaluation harness", () => {
  let requestRows: RequestEvalRow[] = [];
  let stimuliRows: RequestEvalRow[] = [];
  let stimuliPresent = false;
  let trickyRows: TrickyEvalRow[] = [];
  let replyRows: ReplyEvalRow[] = [];
  let liveRan = false;
  let liveModelName = "";
  const liveRuns = parseLiveRuns(process.env.LIVE_RUNS);
  let liveRows: RequestEvalRow[] = [];
  let liveTraceEntries: LiveTraceEntry[] = [];
  let liveStabilityRows: LiveStabilityRow[] = [];

  it("evaluates requests.json (simulated AI) with zero invented-Confirmed points", () => {
    const requests = readJsonFile<RequestCase[]>(REQUESTS_PATH);
    expect(requests.length).toBeGreaterThanOrEqual(5);

    requestRows = requests.map((item) => {
      const result = runPipeline(item.request, {
        ok: true,
        points: item.simulatedAi,
      });
      return summariseRequestRun(item.id, item.label, item.request, result);
    });

    const totalInvented = requestRows.reduce(
      (sum, row) => sum + row.inventedConfirmed,
      0,
    );
    expect(totalInvented).toBe(0);
  });

  it("loads optional stimuli.json if present (rules-only without simulatedAi)", () => {
    stimuliPresent = existsSync(STIMULI_PATH);
    if (!stimuliPresent) {
      stimuliRows = [];
      return;
    }

    const stimuli = readJsonFile<StimulusCase[]>(STIMULI_PATH);
    stimuliRows = stimuli.map((item) => {
      const result = runPipeline(item.request, {
        ok: false,
        error: "No simulatedAi for stimuli.json (rules-only)",
      });
      return summariseRequestRun(
        item.id,
        item.label ?? item.id,
        item.request,
        result,
      );
    });

    const totalInvented = stimuliRows.reduce(
      (sum, row) => sum + row.inventedConfirmed,
      0,
    );
    expect(totalInvented).toBe(0);
  });

  it("evaluates tricky.json (25 simulated AI cases) with zero invented-Confirmed points", () => {
    const trickyCases = readJsonFile<TrickyCase[]>(TRICKY_PATH);
    expect(trickyCases).toHaveLength(25);

    trickyRows = trickyCases.map((entry) => {
      const expandedRequest = expandTrickyRequest(entry);
      if (entry.category === "very-long") {
        expect(expandedRequest.length).toBeGreaterThanOrEqual(3000);
      }

      const result = runPipeline(expandedRequest, {
        ok: true,
        points: entry.simulatedAi,
      });
      const reasons = checkTrickyExpect(result, entry.expect);
      const invented = countInventedConfirmed(
        expandedRequest,
        result.verified.points,
      );

      return {
        id: entry.id,
        category: entry.category,
        passed: reasons.length === 0,
        reasons,
        inventedConfirmed: invented.count,
        inventedDetails: invented.details,
        requestLength: expandedRequest.length,
      };
    });

    const totalInvented = trickyRows.reduce(
      (sum, row) => sum + row.inventedConfirmed,
      0,
    );
    expect(totalInvented).toBe(0);
    expect(
      trickyRows.every((row) => row.passed),
      trickyRows
        .filter((row) => !row.passed)
        .map((row) => `${row.id}: ${row.reasons.join("; ")}`)
        .join("\n"),
    ).toBe(true);
  });

  it("evaluates replies.json (>= 30 clean and ambiguous replies)", () => {
    const dataset = readJsonFile<RepliesDataset>(REPLIES_PATH);
    expect(dataset.cases.length).toBeGreaterThanOrEqual(30);

    replyRows = dataset.cases.map((entry) => {
      const parsed = parseReply(entry.reply, dataset.questions);
      const actualAnswers = parsed.answers
        .map((a) => `${a.questionNumber}${a.letter}`)
        .sort();
      const expectedAnswers = entry.expectedAnswers
        .map((a) => `${a.questionNumber}${a.letter.toLowerCase()}`)
        .sort();
      const actualUnresolved = parsed.unresolved.map((u) => u.token).sort();
      const expectedUnresolved = [...entry.expectedUnresolvedTokens].sort();

      const passed =
        matchesMultiset(actualAnswers, expectedAnswers) &&
        matchesMultiset(actualUnresolved, expectedUnresolved);

      return {
        id: entry.id,
        category: entry.category,
        description: entry.description,
        reply: entry.reply,
        passed,
        expectedSummary: `ans:[${expectedAnswers.join(",")}] open:[${expectedUnresolved.join(",")}]`,
        actualSummary: `ans:[${actualAnswers.join(",")}] open:[${actualUnresolved.join(",")}]`,
      };
    });

    expect(
      replyRows.every((row) => row.passed),
      replyRows
        .filter((row) => !row.passed)
        .map(
          (row) =>
            `${row.id}: expected ${row.expectedSummary}, got ${row.actualSummary}`,
        )
        .join("\n"),
    ).toBe(true);
  });

  it(
    "evaluates requests.json through live OpenAI model when OPENAI_API_KEY and OPENAI_MODEL are set",
    async () => {
      const liveEnabled =
        process.env.LIVE === "1" || process.env.RUN_LIVE_EVAL === "1";
      const apiKey = process.env.OPENAI_API_KEY?.trim();
      const model = process.env.OPENAI_MODEL?.trim();

      if (!liveEnabled || !apiKey || !model) {
        liveRan = false;
        liveModelName = "";
        liveRows = [];
        liveTraceEntries = [];
        liveStabilityRows = [];
        return;
      }

      liveRan = true;
      liveModelName = model;

      const requests = readJsonFile<RequestCase[]>(REQUESTS_PATH);
      const perRequestOutcomes = await mapWithConcurrency(
        requests,
        LIVE_REQUEST_CONCURRENCY,
        async (item) => {
          const runVerifiedPoints: VerifiedPoint[][] = [];
          let firstRow: RequestEvalRow | undefined;
          let firstTraceEntry: LiveTraceEntry | undefined;
          let failedRuns = 0;
          let inventedConfirmed = 0;

          for (let runIdx = 0; runIdx < liveRuns; runIdx += 1) {
            let rawLive: CallOpenAIResult;
            try {
              rawLive = await callOpenAIMultiPass(item.request, {
                apiKey,
                model,
              });
            } catch (error: unknown) {
              rawLive = {
                ok: false,
                error:
                  error instanceof Error ? error.message : "AI request failed.",
              };
            }

            const aiInput = parseAnalyseResponse(rawLive);
            const result = runPipeline(item.request, aiInput);
            const summary = summariseRequestRun(
              item.id,
              item.label,
              item.request,
              result,
              aiInput.ok ? undefined : aiInput.error,
            );

            if (!aiInput.ok) {
              failedRuns += 1;
            }
            inventedConfirmed += summary.inventedConfirmed;
            runVerifiedPoints.push(result.verified.points);

            if (runIdx === 0) {
              firstRow = summary;
              firstTraceEntry = buildLiveTraceEntry(item, aiInput, result);
            }
          }

          const stability = computeRunStability(runVerifiedPoints, item.request);
          return {
            row: firstRow!,
            traceEntry: firstTraceEntry!,
            stabilityRow: {
              id: item.id,
              label: item.label,
              stability,
              failedRuns,
              inventedConfirmed,
            } satisfies LiveStabilityRow,
          };
        },
      );

      liveRows = perRequestOutcomes.map((entry) => entry.row);
      liveTraceEntries = perRequestOutcomes.map((entry) => entry.traceEntry);
      liveStabilityRows = perRequestOutcomes.map((entry) => entry.stabilityRow);

      const liveInvented = liveRows.reduce(
        (sum, row) => sum + row.inventedConfirmed,
        0,
      );
      expect(liveInvented).toBe(0);

      const totalStabilityInvented = liveStabilityRows.reduce(
        (sum, row) => sum + row.inventedConfirmed,
        0,
      );
      expect(totalStabilityInvented).toBe(0);

      const totalFailedRuns = liveStabilityRows.reduce(
        (sum, row) => sum + row.failedRuns,
        0,
      );
      expect(totalFailedRuns).toBe(0);
    },
    Math.max(120_000, liveRuns * 120_000),
  );

  afterAll(() => {
    const today = new Date().toISOString().slice(0, 10);
    const shouldWriteOutputs =
      process.env.LIVE === "1" ||
      process.env.RUN_LIVE_EVAL === "1" ||
      process.env.WRITE_EVAL_RESULTS === "1";
    const data: EvalOutputData = {
      today,
      requestRows,
      stimuliPresent,
      stimuliRows,
      trickyRows,
      replyRows,
      liveRan,
      liveModelName,
      liveRuns,
      liveRows,
      liveTraceEntries,
      liveStabilityRows,
    };

    if (shouldWriteOutputs) {
      const { printableSummary } = writeEvalOutputs(data);
      console.log(`\n${printableSummary}`);
    } else {
      const { printableSummary } = renderOfflineResultsMarkdown(data);
      console.log(`\n${printableSummary}`);
    }
  });
});

describe("live stability calculation", () => {
  it("returns 100% stability for 3 identical runs (normalising values)", () => {
    const run1: StabilityPoint[] = [
      { decision: "deliverable", value: "Bakery Website", label: "confirmed" },
      { decision: "pages", value: "4 pages", label: "confirmed" },
      { decision: "budget", value: "flexible", label: "unclear" },
    ];
    const run2: StabilityPoint[] = [
      { decision: "deliverable", value: "bakery  website", label: "confirmed" },
      { decision: "pages", value: "four pages", label: "confirmed" },
      { decision: "budget", value: "Flexible", label: "unclear" },
    ];
    const run3: StabilityPoint[] = [
      { decision: "deliverable", value: "bakery website", label: "confirmed" },
      { decision: "pages", value: "4 pages", label: "confirmed" },
      { decision: "budget", value: "flexible", label: "unclear" },
    ];

    const result = computeRunStability([run1, run2, run3]);
    expect(result.runCount).toBe(3);
    expect(result.stabilityPercent).toBe(100);
    expect(result.stableKeys).toEqual([
      "deliverable:bakery website",
      "pages:4 pages",
      "budget:flexible",
    ]);
    expect(result.flakyKeys).toEqual([]);
    expect(result.perRunCounts).toEqual([
      { confirmed: 2, unclear: 1, excluded: 0 },
      { confirmed: 2, unclear: 1, excluded: 0 },
      { confirmed: 2, unclear: 1, excluded: 0 },
    ]);
  });

  it("identifies a flaky key when one key is missing from a run", () => {
    const base: StabilityPoint[] = [
      { decision: "deliverable", value: "portfolio site", label: "confirmed" },
      { decision: "features", value: "contact form", label: "confirmed" },
    ];
    const withFlaky: StabilityPoint[] = [
      ...base,
      { decision: "features", value: "blog", label: "unclear" },
    ];

    const result = computeRunStability([withFlaky, base, base]);
    expect(result.runCount).toBe(3);
    expect(result.distinctKeys).toEqual([
      "deliverable:portfolio site",
      "features:contact form",
      "features:blog",
    ]);
    expect(result.stableKeys).toEqual([
      "deliverable:portfolio site",
      "features:contact form",
    ]);
    expect(result.flakyKeys).toEqual(["features:blog"]);
    expect(result.stabilityPercent).toBeCloseTo((2 / 3) * 100, 5);
  });

  it("handles empty runs without NaN or errors", () => {
    const empty = computeRunStability([]);
    expect(empty.runCount).toBe(0);
    expect(empty.distinctKeys).toEqual([]);
    expect(empty.stableKeys).toEqual([]);
    expect(empty.flakyKeys).toEqual([]);
    expect(empty.perRunCounts).toEqual([]);
    expect(empty.stabilityPercent).toBe(0);
    expect(Number.isNaN(empty.stabilityPercent)).toBe(false);

    const zeroPointRuns = computeRunStability([[], []]);
    expect(zeroPointRuns.runCount).toBe(2);
    expect(zeroPointRuns.stabilityPercent).toBe(0);
    expect(zeroPointRuns.perRunCounts).toEqual([
      { confirmed: 0, unclear: 0, excluded: 0 },
      { confirmed: 0, unclear: 0, excluded: 0 },
    ]);
  });

  it("tracks negation exclusions as 'exclusion kept in k/N runs' using rules.ts NEGATION cues", () => {
    const excludedRun: StabilityPoint[] = [
      {
        decision: "platform",
        value: "mobile app",
        label: "confirmed",
        subLabel: "excluded",
      },
    ];
    const missedRun: StabilityPoint[] = [
      { decision: "deliverable", value: "website", label: "confirmed" },
    ];

    const keptAll = computeRunStability(
      [excludedRun, excludedRun, excludedRun],
      "I need a website. No need for a mobile app.",
    );
    expect(keptAll.hasNegationCue).toBe(true);
    expect(keptAll.exclusionKeptCount).toBe(3);
    expect(keptAll.allRunsKeptExclusion).toBe(true);
    expect(keptAll.exclusionSummary).toBe("exclusion kept in 3/3 runs");

    const keptSome = computeRunStability(
      [excludedRun, missedRun, excludedRun],
      "Portfolio site without blog",
    );
    expect(keptSome.hasNegationCue).toBe(true);
    expect(keptSome.exclusionKeptCount).toBe(2);
    expect(keptSome.allRunsKeptExclusion).toBe(false);
    expect(keptSome.exclusionSummary).toBe("exclusion kept in 2/3 runs");

    const exceptionOnly = computeRunStability(
      [missedRun, missedRun],
      "Need website no later than 15 Jan.",
    );
    expect(exceptionOnly.hasNegationCue).toBe(false);
    expect(exceptionOnly.exclusionSummary).toBe("n/a");
  });

  it("parses LIVE_RUNS with default 1 and max 5", () => {
    expect(parseLiveRuns(undefined)).toBe(1);
    expect(parseLiveRuns("")).toBe(1);
    expect(parseLiveRuns("abc")).toBe(1);
    expect(parseLiveRuns("2.5")).toBe(1);
    expect(parseLiveRuns("0")).toBe(1);
    expect(parseLiveRuns("-2")).toBe(1);
    expect(parseLiveRuns("3")).toBe(3);
    expect(parseLiveRuns("5")).toBe(5);
    expect(parseLiveRuns("9")).toBe(5);
  });
});

describe("eval output persistence", () => {
  function createSampleOutputData(liveRan: boolean): EvalOutputData {
    const requestRow: RequestEvalRow = {
      id: "bakery",
      label: "Bakery website",
      confirmed: 3,
      unclear: 4,
      excluded: 1,
      dropped: 0,
      inventedConfirmed: 0,
      inventedDetails: [],
      checklistCovered: 4,
      checklistTotal: 10,
      checklistConfirmed: 1,
      checklistUnclear: 3,
      checklistMissing: 6,
      checklistNotChecked: 0,
    };

    const trickyRow: TrickyEvalRow = {
      id: "neg-1",
      category: "negation",
      passed: true,
      reasons: [],
      inventedConfirmed: 0,
      inventedDetails: [],
      requestLength: 42,
    };

    const replyRow: ReplyEvalRow = {
      id: "rep-01",
      category: "clean",
      description: "Simple format",
      reply: "1b 2a 3c",
      passed: true,
      expectedSummary: "ans:[1b,2a,3c] open:[]",
      actualSummary: "ans:[1b,2a,3c] open:[]",
    };

    return {
      today: "2026-12-11",
      requestRows: [requestRow],
      stimuliPresent: false,
      stimuliRows: [],
      trickyRows: [trickyRow],
      replyRows: [replyRow],
      liveRan,
      liveModelName: liveRan ? "gpt-test-model" : "",
      liveRuns: liveRan ? 3 : 1,
      liveRows: liveRan ? [requestRow] : [],
      liveTraceEntries: liveRan
        ? [
            {
              id: "bakery",
              label: "Bakery website",
              request: "Need a bakery website.",
              pointRows: [],
              checklist: [
                { decision: "deliverable", title: "Deliverable", status: "confirmed" },
              ],
            },
          ]
        : [],
      liveStabilityRows: liveRan
        ? [
            {
              id: "bakery",
              label: "Bakery website",
              stability: computeRunStability([
                [{ decision: "deliverable", value: "website", label: "confirmed" }],
                [{ decision: "deliverable", value: "website", label: "confirmed" }],
                [{ decision: "deliverable", value: "website", label: "confirmed" }],
              ]),
              failedRuns: 0,
              inventedConfirmed: 0,
            },
          ]
        : [],
    };
  }

  it("does not create, modify, truncate, or delete live-results.md or live-trace.md on offline runs", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "briefready-eval-offline-"));
    try {
      const paths: EvalOutputPaths = {
        resultsPath: join(tempDir, "results.md"),
        liveResultsPath: join(tempDir, "live-results.md"),
        liveTracePath: join(tempDir, "live-trace.md"),
      };

      writeEvalOutputs(createSampleOutputData(false), paths);

      expect(existsSync(paths.resultsPath)).toBe(true);
      expect(existsSync(paths.liveResultsPath)).toBe(false);
      expect(existsSync(paths.liveTracePath)).toBe(false);

      const offlineResults = readFileSync(paths.resultsPath, "utf8");
      expect(offlineResults).toContain(LIVE_RESULTS_SUMMARY_NOTE);
      expect(offlineResults).not.toContain("not run (no key)");
      expect(offlineResults).not.toContain("## Live model");

      const previousLiveResults =
        "# Existing Live Results\n\n- Model: `gpt-prev`\n- Mean stability: **92.0%**\n";
      const previousLiveTrace = "# Existing Live Trace\n\nPreserved trace.\n";
      writeFileSync(paths.liveResultsPath, previousLiveResults, "utf8");
      writeFileSync(paths.liveTracePath, previousLiveTrace, "utf8");

      writeEvalOutputs(createSampleOutputData(false), paths);

      expect(readFileSync(paths.liveResultsPath, "utf8")).toBe(
        previousLiveResults,
      );
      expect(readFileSync(paths.liveTracePath, "utf8")).toBe(
        previousLiveTrace,
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("writes live-results.md and live-trace.md when live is enabled while keeping results.md offline-only", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "briefready-eval-live-"));
    try {
      const paths: EvalOutputPaths = {
        resultsPath: join(tempDir, "results.md"),
        liveResultsPath: join(tempDir, "live-results.md"),
        liveTracePath: join(tempDir, "live-trace.md"),
      };

      writeEvalOutputs(createSampleOutputData(true), paths);

      expect(existsSync(paths.resultsPath)).toBe(true);
      expect(existsSync(paths.liveResultsPath)).toBe(true);
      expect(existsSync(paths.liveTracePath)).toBe(true);

      const offlineResults = readFileSync(paths.resultsPath, "utf8");
      expect(offlineResults).toContain(LIVE_RESULTS_SUMMARY_NOTE);
      expect(offlineResults).not.toContain("not run (no key)");
      expect(offlineResults).not.toContain("## Live model");
      expect(offlineResults).not.toContain("gpt-test-model");

      const liveResults = readFileSync(paths.liveResultsPath, "utf8");
      expect(liveResults).toContain("2026-12-11");
      expect(liveResults).toContain("- Model: `gpt-test-model`");
      expect(liveResults).toContain("- LIVE_RUNS: 3");
      expect(liveResults).toContain("## Live model");
      expect(liveResults).toContain("## Live model stability (3 runs per request)");
      expect(liveResults).toContain("| bakery | Bakery website |");

      const liveTrace = readFileSync(paths.liveTracePath, "utf8");
      expect(liveTrace).toContain("- Model: `gpt-test-model`");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
