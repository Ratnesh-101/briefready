import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import { getRecordedBakeryAiInput } from "../demo/bakeryRecorded";
import { parsePersistedReplyPoints } from "../state/persistence";
import { addReplyNote, mergeReplyAnswers, recomputeFromPoints, runPipeline } from "../pipeline";
import { OPTIONS, type Question } from "./questions";
import { parseReply } from "./replyparser";

const DECISIONS = [
  "pages",
  "features",
  "content_provider",
  "budget",
  "revisions",
  "hosting_domain",
] as const;

// Six questions in the order the client sees them, with the real option labels.
const SIX_QUESTIONS: Question[] = DECISIONS.map((decision) => {
  const entry = OPTIONS[decision]!;
  return {
    decision,
    text: entry.question,
    options: entry.options.map((label, index) => ({
      letter: String.fromCharCode(97 + index),
      label,
    })),
  };
});

const MIXED_REPLY = "1b 2c 3a 4b 5 2 rounds 6a. Also need payment 50% advance";

describe("A4: no reply text is dropped silently", () => {
  it("reports the unused part of the mixed reply instead of losing it", () => {
    const result = parseReply(MIXED_REPLY, SIX_QUESTIONS);

    expect(result.answers.map((a) => a.token)).toEqual(["1b", "2c", "3a", "4b", "6a"]);
    // The bare numbers stay reported as unresolved, as before.
    expect(result.unresolved.map((u) => u.token)).toEqual(["5", "2"]);
    // "50% advance" used to vanish after the skipped "50"; now it is an addable part.
    expect(result.unused).toEqual(["Also need payment 50% advance"]);
  });

  it("reports text that matched nothing as unused, and drops filler", () => {
    const result = parseReply("Can you also add a logo? Thanks", SIX_QUESTIONS);
    expect(result.answers).toEqual([]);
    expect(result.unused).toEqual(["Can you also add a logo"]);
  });
});

describe("A4: hedged answers are understood but left open", () => {
  it("reports 1b with the hedge word, not as an ordinary unresolved code", () => {
    const result = parseReply("1b maybe 2c", SIX_QUESTIONS);

    expect(result.answers.map((answer) => answer.token)).toEqual(["1b"]);
    expect(result.unresolved).toEqual([
      { token: "2c", reason: "hedged answer", hedge: "maybe" },
    ]);
    expect(result.unused).toEqual([]);
  });

  it("does not hedge an answer that has no hedge cue", () => {
    const result = parseReply("1b 2c", SIX_QUESTIONS);
    expect(result.unresolved).toEqual([]);
    expect(result.answers).toHaveLength(2);
  });
});

describe("A4: Add to brief keeps the reply part as a Confirmed line", () => {
  it("adds a Confirmed requirement quoting the reply, and it survives persistence", () => {
    const ai = getRecordedBakeryAiInput(BAKERY_REQUEST);
    const v1 = runPipeline(BAKERY_REQUEST, ai!);
    const replyPoints = addReplyNote([], "Also need payment 50% advance");

    const recomputed = recomputeFromPoints(
      BAKERY_REQUEST,
      [...v1.verified.points, ...replyPoints],
      v1.aiAvailable,
    );
    const requirements = recomputed.brief.sections.find(
      (section) => section.heading === "Confirmed requirements",
    );
    expect(requirements?.lines).toContain("Also need payment 50% advance");

    const reloaded = parsePersistedReplyPoints(
      JSON.parse(JSON.stringify(replyPoints)),
    );
    expect(reloaded).toEqual(replyPoints);
  });

  it("files unmatched text under its selected decision and closes that decision", () => {
    const ai = getRecordedBakeryAiInput(BAKERY_REQUEST);
    const v1 = runPipeline(BAKERY_REQUEST, ai!);
    const paymentNote = addReplyNote([], "50% advance", "payment_terms");
    const recomputed = recomputeFromPoints(
      BAKERY_REQUEST,
      [...v1.verified.points, ...paymentNote],
      v1.aiAvailable,
    );
    expect(recomputed.checklist.find((item) => item.decision === "payment_terms")?.status).toBe("confirmed");
    expect(recomputed.questions.map((question) => question.decision)).not.toContain("payment_terms");
    expect(recomputed.brief.sections.find((section) => section.heading === "Your terms")?.lines)
      .not.toContain("Payment terms: add to your quote");
    expect(recomputed.brief.sections.find((section) => section.heading === "Confirmed requirements")?.lines)
      .toContain("Payment terms: 50% advance");
  });

  it("numbers each added note uniquely", () => {
    const first = addReplyNote([], "one");
    const second = addReplyNote(first, "two");
    expect(second.map((p) => p.id)).toEqual(["reply-note-1", "reply-note-2"]);
  });

  it("keeps both Add to brief notes when a later numbered reply is applied", () => {
    const questions = runPipeline(BAKERY_REQUEST, getRecordedBakeryAiInput(BAKERY_REQUEST)!).questions;
    const notes = addReplyNote(
      addReplyNote([], "please add a photo gallery."),
      "instagram link",
    );
    const parsed = parseReply("2a", questions);
    const merged = mergeReplyAnswers(notes, parsed.answers, "2a");
    expect(merged.filter((point) => point.id.startsWith("reply-note-")).map((point) => [point.id, point.value]))
      .toEqual([
        ["reply-note-1", "please add a photo gallery."],
        ["reply-note-2", "instagram link"],
      ]);
    expect(merged.some((point) => point.id === "reply-features")).toBe(true);
  });

  it("chooses the next note id from the highest existing suffix after one note is removed", () => {
    const notes = addReplyNote(addReplyNote(addReplyNote([], "one"), "two"), "three")
      .filter((point) => point.id !== "reply-note-2");
    expect(addReplyNote(notes, "four").at(-1)?.id).toBe("reply-note-4");
  });
});
