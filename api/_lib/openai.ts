import { buildMessages } from "./prompt.js";
import { ANALYSE_SCHEMA, DECISION_TYPES, type AnalysePoint } from "./schema.js";

const OPENAI_CHAT_COMPLETIONS_URL =
  "https://api.openai.com/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 20_000;
const TRANSIENT_RETRY_DELAY_MS = 250;
const DEFAULT_PASSES = 2;
const MIN_PASSES = 1;
const MAX_PASSES = 3;
const MAX_MERGED_POINTS = 40;
const MAX_NOTE_CHARS = 200;
const VALID_DECISION_SET: ReadonlySet<string> = new Set(DECISION_TYPES);

export interface OpenAIEnv {
  apiKey?: string;
  model?: string;
  temperature?: string;
  passes?: string;
}

export type CallOpenAIResult =
  | {
      ok: true;
      points: AnalysePoint[];
      /** Set by the multi-pass call: how many passes succeeded out of how many ran. */
      passesOk?: number;
      passesTotal?: number;
    }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePoint(raw: unknown): AnalysePoint | null {
  if (!isRecord(raw)) {
    return null;
  }

  const { decision, value, suggested_label, quotes, note } = raw;

  if (typeof decision !== "string" || !VALID_DECISION_SET.has(decision)) {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  if (
    !Array.isArray(quotes) ||
    !quotes.every((quote): quote is string => typeof quote === "string")
  ) {
    return null;
  }
  // Drop blank quote strings; if the model returned only blank quotes, reject the point.
  // Empty `quotes: []` remains allowed for existing multi-pass dedupe tests and is dropped by verify().
  const nonEmptyQuotes = quotes.filter((quote) => quote.trim().length > 0);
  if (quotes.length > 0 && nonEmptyQuotes.length === 0) {
    return null;
  }

  const trimmedNote = typeof note === "string" ? note.trim() : "";

  return {
    decision,
    value,
    suggested_label:
      suggested_label === "confirmed" || suggested_label === "unclear"
        ? suggested_label
        : "unclear",
    quotes: nonEmptyQuotes,
    note:
      trimmedNote.length > MAX_NOTE_CHARS
        ? trimmedNote.slice(0, MAX_NOTE_CHARS)
        : trimmedNote,
  };
}

function parseOptionalTemperature(rawValue: string | undefined): number | null {
  if (rawValue === undefined || rawValue.trim() === "") {
    return null;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 2) {
    return null;
  }
  return Object.is(parsed, -0) ? 0 : parsed;
}

function parsePassCount(rawValue: string | undefined): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return DEFAULT_PASSES;
  }
  const parsed = Number(rawValue.trim());
  if (!Number.isInteger(parsed)) {
    return DEFAULT_PASSES;
  }
  return Math.min(MAX_PASSES, Math.max(MIN_PASSES, parsed));
}

function normaliseText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}₹%.\-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsWholeValue(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

function hasLeadingNegation(value: string): boolean {
  return /^(?:no|not|never|without|dont|doesnt|isnt|arent|cannot|cant|wont)\b/.test(
    value,
  );
}

interface NormalisedPointEntry {
  point: AnalysePoint;
  normValue: string;
}

function isDuplicatePoint(
  candidate: NormalisedPointEntry,
  kept: NormalisedPointEntry,
): boolean {
  if (candidate.point.decision !== kept.point.decision) {
    return false;
  }
  if (candidate.normValue === kept.normValue) {
    return true;
  }
  if (candidate.normValue.length === 0 || kept.normValue.length === 0) {
    return false;
  }
  const contained =
    containsWholeValue(candidate.normValue, kept.normValue) ||
    containsWholeValue(kept.normValue, candidate.normValue);
  return (
    contained &&
    hasLeadingNegation(candidate.normValue) ===
      hasLeadingNegation(kept.normValue)
  );
}

export function mergePassPoints(passResults: CallOpenAIResult[]): AnalysePoint[] {
  const kept: NormalisedPointEntry[] = [];

  for (const result of passResults) {
    if (!result.ok) {
      continue;
    }
    for (const point of result.points) {
      const entry: NormalisedPointEntry = {
        point,
        normValue: normaliseText(point.value),
      };
      const existing = kept.find((item) => isDuplicatePoint(entry, item));

      if (existing) {
        const labelsConflict =
          existing.point.suggested_label !== entry.point.suggested_label;
        const moreSpecific =
          entry.normValue.length > existing.normValue.length ? entry : existing;
        existing.point = {
          ...existing.point,
          value: moreSpecific.point.value,
          suggested_label: labelsConflict
            ? "unclear"
            : existing.point.suggested_label,
          quotes: Array.from(
            new Set([...existing.point.quotes, ...entry.point.quotes]),
          ),
          note: existing.point.note,
        };
        existing.normValue = moreSpecific.normValue;
        continue;
      }

      kept.push(entry);
      if (kept.length >= MAX_MERGED_POINTS) {
        return kept.map((item) => item.point);
      }
    }
  }

  return kept.map((item) => item.point);
}

async function readJsonWithAbort(
  response: Response,
  signal: AbortSignal,
): Promise<unknown> {
  if (signal.aborted) {
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    throw abortError;
  }
  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_, reject) => {
    onAbort = () => {
      const abortError = new Error("Aborted");
      abortError.name = "AbortError";
      reject(abortError);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
  abortPromise.catch(() => {});

  const jsonPromise = response.json();
  jsonPromise.catch(() => {});

  try {
    return await Promise.race([jsonPromise, abortPromise]);
  } finally {
    if (onAbort) {
      signal.removeEventListener("abort", onAbort);
    }
  }
}

async function callOpenAISinglePass(
  request: string,
  env: OpenAIEnv,
  fetchImpl: typeof fetch,
  pass: number,
): Promise<CallOpenAIResult> {
  const apiKey = env.apiKey?.trim();
  if (!apiKey) {
    return { ok: false, error: "OpenAI API key is not configured." };
  }

  const model = env.model?.trim();
  if (!model) {
    return { ok: false, error: "OpenAI model is not configured." };
  }

  const payload: Record<string, unknown> = {
    model,
    messages: buildMessages(request, pass),
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "brief_points",
        strict: true,
        schema: ANALYSE_SCHEMA,
      },
    },
  };

  const temperature = parseOptionalTemperature(
    env.temperature ?? process.env.OPENAI_TEMPERATURE,
  );
  if (temperature !== null) {
    payload.temperature = temperature;
    // GPT-6 Luna accepts custom sampling parameters only with reasoning disabled.
    // Keep the model's default reasoning effort unless a custom temperature is set.
    if (model === "gpt-6-luna") {
      payload.reasoning_effort = "none";
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let data: unknown;
  try {
    const init: RequestInit = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    };
    let response = await fetchImpl(OPENAI_CHAT_COMPLETIONS_URL, init);
    if (response.status === 429 || (response.status >= 500 && response.status <= 599)) {
      await new Promise<void>((resolve) => setTimeout(resolve, TRANSIENT_RETRY_DELAY_MS));
      if (!controller.signal.aborted) {
        response = await fetchImpl(OPENAI_CHAT_COMPLETIONS_URL, init);
      }
    }

    if (!response.ok) {
      return { ok: false, error: `AI service error (${response.status}).` };
    }

    try {
      data = await readJsonWithAbort(response, controller.signal);
    } catch (error: unknown) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        return { ok: false, error: "AI request timed out." };
      }
      return { ok: false, error: "Invalid response from AI service." };
    }
  } catch (error: unknown) {
    if (
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { ok: false, error: "AI request timed out." };
    }
    return { ok: false, error: "AI request failed." };
  } finally {
    clearTimeout(timeoutId);
  }

  if (!isRecord(data) || !Array.isArray(data.choices) || data.choices.length === 0) {
    return { ok: false, error: "Unexpected response from AI service." };
  }

  const firstChoice = data.choices[0];
  const message = isRecord(firstChoice) ? firstChoice.message : undefined;
  if (!isRecord(message)) {
    return { ok: false, error: "Missing message in AI response." };
  }

  if (typeof message.refusal === "string" && message.refusal.trim().length > 0) {
    return { ok: false, error: "AI request was refused." };
  }

  if (typeof message.content !== "string" || message.content.trim().length === 0) {
    return { ok: false, error: "Empty response from AI service." };
  }

  let parsedContent: unknown;
  try {
    parsedContent = JSON.parse(message.content);
  } catch {
    return { ok: false, error: "Invalid JSON in AI response." };
  }

  if (!isRecord(parsedContent) || !Array.isArray(parsedContent.points)) {
    return { ok: false, error: "Unexpected response shape from AI service." };
  }

  const points: AnalysePoint[] = [];
  for (const item of parsedContent.points) {
    const validPoint = parsePoint(item);
    if (validPoint !== null) {
      points.push(validPoint);
    }
  }

  return { ok: true, points };
}

/**
 * Calls the OpenAI Chat Completions API with strict JSON schema output and
 * returns validated brief points or a short, safe error message.
 */
export async function callOpenAI(
  request: string,
  env: OpenAIEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<CallOpenAIResult> {
  return callOpenAISinglePass(request, env, fetchImpl, 1);
}

/**
 * Runs N parallel extraction passes (default 2, min 1, max 3 from OPENAI_PASSES)
 * with recall-focused instructions on passes 2 and 3, then union-merges and
 * deduplicates points from successful passes (capped at 40 points).
 */
export async function callOpenAIMultiPass(
  request: string,
  env: OpenAIEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<CallOpenAIResult> {
  const apiKey = env.apiKey?.trim();
  if (!apiKey) {
    return { ok: false, error: "OpenAI API key is not configured." };
  }

  const model = env.model?.trim();
  if (!model) {
    return { ok: false, error: "OpenAI model is not configured." };
  }

  const passCount = parsePassCount(env.passes ?? process.env.OPENAI_PASSES);
  const results = await Promise.all(
    Array.from({ length: passCount }, (_, index) =>
      callOpenAISinglePass(
        request,
        { ...env, apiKey, model },
        fetchImpl,
        index + 1,
      ),
    ),
  );

  const passesOk = results.filter((result) => result.ok).length;
  if (passesOk > 0) {
    // Only a partial analysis reports the pass counts, so the UI can offer a retry.
    return {
      ok: true,
      points: mergePassPoints(results),
      ...(passesOk < passCount ? { passesOk, passesTotal: passCount } : {}),
    };
  }

  const firstFailure = results.find((result) => !result.ok);
  return firstFailure ?? { ok: false, error: "AI request failed." };
}
