import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  getClientIp,
  hasAllowedContentType,
  isPlainObject,
  isBodyTooLarge,
  parseBody,
} from "./_lib/http.js";
import { checkRateAsync } from "./_lib/ratelimit.js";
import {
  buildReplyMessages,
  type ReplyQuestion,
  type ReplyQuestionOption,
} from "./_lib/replyPrompt.js";
import {
  REPLY_RESPONSE_FORMAT,
  type ReplyProposal,
} from "./_lib/replySchema.js";

const OPENAI_CHAT_COMPLETIONS_URL =
  "https://api.openai.com/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 18_000;
const MAX_DECISION_CHARS = 64;
const MAX_QUESTION_TEXT_CHARS = 300;
const MAX_OPTION_LETTER_CHARS = 8;
const MAX_OPTION_LABEL_CHARS = 200;
const MAX_PROPOSALS = 30;
const GENERIC_AI_UNAVAILABLE_ERROR = "AI service is temporarily unavailable.";

export const MAX_REPLY_CHARS = 4_000;
export const MAX_QUESTIONS = 20;
export const MAX_OPTIONS_PER_QUESTION = 10;

export interface ParseReplyOpenAIEnv {
  apiKey?: string;
  model?: string;
  temperature?: string;
}

export type CallOpenAIParseReplyResult =
  | { ok: true; proposals: ReplyProposal[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function parseQuestionOption(raw: unknown): ReplyQuestionOption | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const { letter, label } = raw;
  if (
    typeof letter !== "string" ||
    letter.trim().length === 0 ||
    letter.length > MAX_OPTION_LETTER_CHARS
  ) {
    return null;
  }
  if (
    typeof label !== "string" ||
    label.trim().length === 0 ||
    label.length > MAX_OPTION_LABEL_CHARS
  ) {
    return null;
  }
  return {
    letter: letter.trim(),
    label: label.trim(),
  };
}

function parseQuestion(raw: unknown): ReplyQuestion | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const { decision, text, options } = raw;
  if (
    typeof decision !== "string" ||
    decision.trim().length === 0 ||
    decision.length > MAX_DECISION_CHARS
  ) {
    return null;
  }
  if (
    typeof text !== "string" ||
    text.trim().length === 0 ||
    text.length > MAX_QUESTION_TEXT_CHARS
  ) {
    return null;
  }
  if (!Array.isArray(options) || options.length > MAX_OPTIONS_PER_QUESTION) {
    return null;
  }

  const validOptions: ReplyQuestionOption[] = [];
  for (const item of options) {
    const validOption = parseQuestionOption(item);
    if (!validOption) {
      return null;
    }
    validOptions.push(validOption);
  }

  return {
    decision: decision.trim(),
    text: text.trim(),
    options: validOptions,
  };
}

function parseQuestions(raw: unknown): ReplyQuestion[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_QUESTIONS) {
    return null;
  }

  const questions: ReplyQuestion[] = [];
  for (const item of raw) {
    const validQuestion = parseQuestion(item);
    if (!validQuestion) {
      return null;
    }
    questions.push(validQuestion);
  }
  return questions;
}

function parseProposal(raw: unknown): ReplyProposal | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { questionNumber, option, value, quote } = raw;
  if (
    typeof questionNumber !== "number" ||
    !Number.isInteger(questionNumber) ||
    questionNumber < 1
  ) {
    return null;
  }
  if (typeof option !== "string") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  if (typeof quote !== "string" || quote.trim().length === 0) {
    return null;
  }

  return {
    questionNumber,
    option: option.trim().toLowerCase(),
    value: value.trim(),
    quote,
  };
}

/**
 * Calls OpenAI Chat Completions single-pass with strict JSON schema output
 * to map a browser-masked client reply to numbered follow-up questions.
 */
export async function callOpenAIParseReply(
  maskedReply: string,
  questions: readonly ReplyQuestion[],
  env: ParseReplyOpenAIEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<CallOpenAIParseReplyResult> {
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
    messages: buildReplyMessages(maskedReply, questions),
    response_format: REPLY_RESPONSE_FORMAT,
  };

  const temperature = parseOptionalTemperature(
    env.temperature ?? process.env.OPENAI_TEMPERATURE,
  );
  if (temperature !== null) {
    payload.temperature = temperature;
    if (model === "gpt-6-luna") {
      payload.reasoning_effort = "none";
    }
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
    clearTimeout(timeoutId);
    if (
      controller.signal.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { ok: false, error: "AI request timed out." };
    }
    return { ok: false, error: "AI request failed." };
  }

  if (!response.ok) {
    clearTimeout(timeoutId);
    return { ok: false, error: `AI service error (${response.status}).` };
  }

  // The timer stays armed until the body has been read, so a stalled body cannot hang the request.
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (controller.signal.aborted) {
      return { ok: false, error: "AI request timed out." };
    }
    return { ok: false, error: "Invalid response from AI service." };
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

  if (!isRecord(parsedContent) || !Array.isArray(parsedContent.proposals)) {
    return { ok: false, error: "Unexpected response shape from AI service." };
  }

  const proposals: ReplyProposal[] = [];
  for (const item of parsedContent.proposals) {
    const validProposal = parseProposal(item);
    if (validProposal !== null) {
      proposals.push(validProposal);
      if (proposals.length >= MAX_PROPOSALS) {
        break;
      }
    }
  }

  return { ok: true, proposals };
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ ok: false, error: "Method not allowed." });
      return;
    }

    const ip = getClientIp(req);
    const rate = await checkRateAsync(ip);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      res.status(429).json({ ok: false, error: "Too many requests." });
      return;
    }

    if (!hasAllowedContentType(req)) {
      res.status(415).json({
        ok: false,
        error: "Content-Type must be application/json.",
      });
      return;
    }

    if (isBodyTooLarge(req.body)) {
      res.status(413).json({
        ok: false,
        error: "Request body exceeds maximum allowed size.",
      });
      return;
    }

    const body = parseBody(req.body);
    if (!body) {
      res.status(400).json({
        ok: false,
        error: "Request body must be a valid JSON object.",
      });
      return;
    }

    const reply = body.reply;
    if (typeof reply !== "string" || reply.trim().length === 0) {
      res.status(400).json({ ok: false, error: "Reply must be a non-empty string." });
      return;
    }

    if (reply.length > MAX_REPLY_CHARS) {
      res.status(400).json({
        ok: false,
        error: `Reply exceeds maximum length of ${MAX_REPLY_CHARS} characters.`,
      });
      return;
    }

    const questions = parseQuestions(body.questions);
    if (!questions) {
      res.status(400).json({
        ok: false,
        error: "Questions must be a non-empty array of valid questions.",
      });
      return;
    }

    const result = await callOpenAIParseReply(reply, questions, {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL,
      temperature: process.env.OPENAI_TEMPERATURE,
    });

    if (!result.ok) {
      console.error("[parse-reply] AI unavailable:", result.error);
      res.status(200).json({ ok: false, error: GENERIC_AI_UNAVAILABLE_ERROR });
      return;
    }

    res.status(200).json({ ok: true, proposals: result.proposals });
  } catch {
    console.error("[parse-reply] Unhandled error processing request.");
    res.status(500).json({ ok: false, error: GENERIC_AI_UNAVAILABLE_ERROR });
  }
}
