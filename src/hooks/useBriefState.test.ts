import { afterEach, describe, expect, it, vi } from "vitest";
import type { Question } from "../core/questions";
import type { Decision } from "../core/verifier";
import {
  PARSE_REPLY_TIMEOUT_MS,
  resolveClientReply,
} from "./useBriefState";

const QUESTIONS: Question[] = [
  {
    decision: "pages",
    text: "How many pages?",
    options: [
      { letter: "a", label: "1–2" },
      { letter: "b", label: "3–5" },
      { letter: "c", label: "6–8" },
      { letter: "d", label: "More" },
    ],
  },
  {
    decision: "features",
    text: "How should people order or pay?",
    options: [
      { letter: "a", label: "WhatsApp button" },
      { letter: "b", label: "Order request form" },
      { letter: "c", label: "Online payment" },
      { letter: "d", label: "Other" },
    ],
  },
  {
    decision: "content_provider",
    text: "Who will provide the text and photos?",
    options: [
      { letter: "a", label: "You'll send them" },
      { letter: "b", label: "I write them" },
      { letter: "c", label: "A mix" },
    ],
  },
  {
    decision: "budget",
    text: "What budget range?",
    options: [
      { letter: "a", label: "under ₹10k" },
      { letter: "b", label: "₹10–20k" },
      { letter: "c", label: "₹20–40k" },
      { letter: "d", label: "above ₹40k" },
    ],
  },
  {
    decision: "payment_terms",
    text: "How would you like to pay?",
    options: [
      { letter: "a", label: "50% advance, 50% on delivery" },
      { letter: "b", label: "100% on delivery" },
      { letter: "c", label: "Milestones" },
      { letter: "d", label: "Other" },
    ],
  },
  {
    decision: "deadline",
    text: "What date do you need it by?",
    options: [],
  },
];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("resolveClientReply (UNIT R-06)", () => {
  it("(a) makes 0 fetches for coded replies, positional replies, and replies with no remaining open questions", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const coded = await resolveClientReply({
      rawReply: "1b 2a",
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(coded.calledApi).toBe(false);
    expect(coded.fallbackNotice).toBeUndefined();
    expect(coded.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
      [2, "a"],
    ]);
    expect(coded.replyPoints.map((p) => p.decision)).toEqual([
      "pages",
      "features",
    ]);

    const fillerCoded = await resolveClientReply({
      rawReply: "ok 1b thanks 2a 👍",
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fillerCoded.calledApi).toBe(false);
    expect(fillerCoded.parseResult.answers).toHaveLength(2);

    const positional = await resolveClientReply({
      rawReply: "b a c d a",
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(positional.calledApi).toBe(false);
    expect(positional.parseResult.answers).toHaveLength(5);

    // When all remaining open questions are already answered, extra prose goes straight to unused with 0 fetches.
    const alreadyAnswered = new Set<Decision>([
      "features",
      "content_provider",
      "budget",
      "payment_terms",
      "deadline",
    ]);
    const allDone = await resolveClientReply({
      rawReply: "1b, also need GST invoice",
      activeQuestions: QUESTIONS,
      answeredDecisions: alreadyAnswered,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(allDone.calledApi).toBe(false);
    expect(allDone.parseResult.answers).toHaveLength(1);
    expect(allDone.filteredUnused).toEqual(["also need GST invoice"]);
  });

  it("(b) masks personal info (phone number) before calling /api/parse-reply and verifies proposals before applying", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          proposals: [
            {
              questionNumber: 1,
              option: "b",
              value: "3–5",
              quote: "3-5 pages chahiye",
            },
          ],
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await resolveClientReply({
      rawReply: "call 9876543210, 3-5 pages chahiye",
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/parse-reply");
    expect(init?.method).toBe("POST");

    const sentBody = JSON.parse(String(init?.body)) as {
      reply: string;
      questions: Array<{
        decision: string;
        text: string;
        options: Array<{ letter: string; label: string }>;
      }>;
    };
    expect(sentBody.reply).not.toContain("9876543210");
    expect(sentBody.reply).toBe("call [phone], 3-5 pages chahiye");
    expect(sentBody.questions).toHaveLength(QUESTIONS.length);
    expect(sentBody.questions[0]).toEqual({
      decision: "pages",
      text: "How many pages?",
      options: QUESTIONS[0].options,
    });

    expect(result.usedAi).toBe(true);
    expect(result.calledApi).toBe(true);
    expect(result.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);
    expect(result.replyPoints).toHaveLength(1);
    expect(result.replyPoints[0]).toMatchObject({
      decision: "pages",
      value: "3–5",
      quotes: ["3-5 pages chahiye"],
    });
    expect(result.filteredUnused).toEqual(["call [phone]"]);
  });

  it("(c) falls back immediately on 500, 429 (with Retry-After cooldown), timeout, and network/abort errors while applying deterministic answers", async () => {
    const replyWithDetAndFreeText = "1b, payment delivery pe hi";

    // 1. 500 response falls back and keeps deterministic 1b answer.
    const fetch500 = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, error: "Server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const res500 = await resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetch500,
    });
    expect(fetch500).toHaveBeenCalledTimes(1);
    expect(res500.usedAi).toBe(false);
    expect(res500.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);
    expect(res500.replyPoints.map((p) => p.decision)).toEqual(["pages"]);
    expect(res500.filteredUnused).toEqual(["payment delivery pe hi"]);
    expect(res500.fallbackNotice).toBeTruthy();

    // 2. 429 response honours Retry-After with cooldown (skips fetch during cooldown, resumes after).
    const now = 1_700_000_000_000;
    const fetch429 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: "Too many requests." }), {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "45",
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            proposals: [
              {
                questionNumber: 5,
                option: "b",
                value: "100% on delivery",
                quote: "payment delivery pe hi",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const res429 = await resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      nowMs: now,
      fetchImpl: fetch429,
    });
    expect(fetch429).toHaveBeenCalledTimes(1);
    expect(res429.usedAi).toBe(false);
    expect(res429.nextCooldownUntil).toBe(now + 45_000);
    expect(res429.fallbackNotice).toContain("45s");
    expect(res429.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);
    expect(res429.filteredUnused).toEqual(["payment delivery pe hi"]);

    // During cooldown: 0 additional fetches, immediate deterministic fallback + notice.
    const duringCooldown = await resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      cooldownUntil: res429.nextCooldownUntil,
      nowMs: now + 10_000,
      fetchImpl: fetch429,
    });
    expect(fetch429).toHaveBeenCalledTimes(1);
    expect(duringCooldown.calledApi).toBe(false);
    expect(duringCooldown.fallbackNotice).toContain("35s");
    expect(duringCooldown.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);

    // After cooldown expires: calls /api/parse-reply again and clears cooldown.
    const afterCooldown = await resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      cooldownUntil: res429.nextCooldownUntil,
      nowMs: now + 45_000,
      fetchImpl: fetch429,
    });
    expect(fetch429).toHaveBeenCalledTimes(2);
    expect(afterCooldown.usedAi).toBe(true);
    expect(afterCooldown.nextCooldownUntil).toBeNull();
    expect(afterCooldown.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
      [5, "b"],
    ]);

    // 3. Timeout aborts via AbortController and falls back with deterministic answers.
    vi.useFakeTimers();
    const abortSignals: AbortSignal[] = [];
    const hangingFetch = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        if (init?.signal) {
          abortSignals.push(init.signal);
          init.signal.addEventListener(
            "abort",
            () => {
              reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            },
            { once: true },
          );
        }
      });
    });

    const timeoutPromise = resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: hangingFetch,
    });
    await vi.advanceTimersByTimeAsync(PARSE_REPLY_TIMEOUT_MS);
    const resTimeout = await timeoutPromise;

    expect(abortSignals[0]?.aborted).toBe(true);
    expect(resTimeout.usedAi).toBe(false);
    expect(resTimeout.abortedByCaller).toBe(false);
    expect(resTimeout.fallbackNotice?.toLowerCase()).toContain("timed out");
    expect(resTimeout.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);
    expect(resTimeout.filteredUnused).toEqual(["payment delivery pe hi"]);
    vi.useRealTimers();

    // 4. Network/offline failure falls back and applies deterministic answers.
    const offlineFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const resOffline = await resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: offlineFetch,
    });
    expect(resOffline.usedAi).toBe(false);
    expect(resOffline.fallbackNotice).toBeTruthy();
    expect(resOffline.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);

    // 5. Caller AbortController aborts the fetch and reports abortedByCaller.
    const callerController = new AbortController();
    const callerAbortSignals: AbortSignal[] = [];
    const slowFetch = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        if (init?.signal) {
          callerAbortSignals.push(init.signal);
          init.signal.addEventListener(
            "abort",
            () => {
              reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            },
            { once: true },
          );
        }
      });
    });
    const abortedPromise = resolveClientReply({
      rawReply: replyWithDetAndFreeText,
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: slowFetch,
      signal: callerController.signal,
    });
    callerController.abort();
    const resAborted = await abortedPromise;
    expect(callerAbortSignals[0]?.aborted).toBe(true);
    expect(resAborted.abortedByCaller).toBe(true);
    expect(resAborted.parseResult.answers.map((a) => [a.questionNumber, a.letter])).toEqual([
      [1, "b"],
    ]);
  });

  it("(e) does not apply ungrounded or negated AI proposals and leaves them in unused", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          proposals: [
            {
              questionNumber: 1,
              option: "c",
              value: "6–8",
              quote: "6-8 pages",
            },
            {
              questionNumber: 2,
              option: "c",
              value: "Online payment",
              quote: "online payment nahi chahiye",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await resolveClientReply({
      rawReply: "3-5 pages chahiye, online payment nahi chahiye",
      activeQuestions: QUESTIONS,
      existingReplyPoints: [],
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.parseResult.answers).toEqual([]);
    expect(result.replyPoints).toEqual([]);
    expect(result.unresolved).toEqual([
      { token: "online payment nahi chahiye", reason: "negated answer" },
    ]);
    expect(result.filteredUnused).toEqual([
      "3-5 pages chahiye, online payment nahi chahiye",
    ]);
  });
});
