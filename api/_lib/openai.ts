import { buildMessages } from "./prompt.js";
import { ANALYSE_SCHEMA, type AnalysePoint } from "./schema.js";

const OPENAI_CHAT_COMPLETIONS_URL =
  "https://api.openai.com/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 20_000;

export interface OpenAIEnv {
  apiKey?: string;
  model?: string;
  temperature?: string;
}

export type CallOpenAIResult =
  | { ok: true; points: AnalysePoint[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePoint(raw: unknown): AnalysePoint | null {
  if (!isRecord(raw)) {
    return null;
  }

  const { decision, value, suggested_label, quotes, note } = raw;

  if (typeof decision !== "string" || decision.trim().length === 0) {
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

  return {
    decision,
    value,
    suggested_label:
      suggested_label === "confirmed" || suggested_label === "unclear"
        ? suggested_label
        : "unclear",
    quotes,
    note: typeof note === "string" ? note : "",
  };
}

function parseOptionalTemperature(rawValue: string | undefined): number | null {
  if (rawValue === undefined || rawValue.trim() === "") {
    return null;
  }
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : null;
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
    messages: buildMessages(request),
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
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetchImpl(OPENAI_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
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

  if (!response.ok) {
    return { ok: false, error: `AI service error (${response.status}).` };
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false, error: "Invalid response from AI service." };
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
