import { describe, expect, it } from "vitest";
import {
  addReplyNote,
  applyReplyPoints,
  mergeReplyAnswers,
  recomputeFromPoints,
  runPipeline,
} from "../pipeline";
import { findStaleBriefEdits } from "./briefEdits";
import { OPTIONS, type Question } from "./questions";
import { parseReply } from "./replyparser";

const SIX_WITH_DEADLINE: Question[] = [
  "pages",
  "features",
  "content_provider",
  "budget",
  "revisions",
  "deadline",
].map((decision) => {
  const entry = OPTIONS[decision as keyof typeof OPTIONS]!;
  return {
    decision: decision as Question["decision"],
    text: entry.question,
    options: entry.options.map((label, index) => ({
      letter: String.fromCharCode(97 + index),
      label,
    })),
  };
});

describe("R3 reply parser, brief edits, and brief deadline bug reproductions", () => {
  it.fails("R3-BUG-reply-2: stale-edit detection matches the new reply line instead of an earlier features point", () => {
    const request = "Need a bakery website with our menu and order cakes.";
    const v1 = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "features",
          value: "menu",
          suggested_label: "confirmed",
          quotes: ["menu"],
        },
        {
          decision: "features",
          value: "order cakes",
          suggested_label: "unclear",
          quotes: ["order cakes"],
        },
      ],
    });

    const unclearPoint = v1.verified.points.find(
      (p) => p.decision === "features" && p.label === "unclear",
    )!;
    const edits = { [`features:${unclearPoint.id}`]: "Maybe WhatsApp ordering" };
    const qNum = v1.questions.findIndex((q) => q.decision === "features") + 1;
    const parsed = parseReply(`${qNum}a`, v1.questions);
    const merged = mergeReplyAnswers([], parsed.answers, `${qNum}a`);
    const applied = applyReplyPoints(v1.verified.points, merged);
    const v2 = recomputeFromPoints(request, applied.activePoints, true);

    const stale = findStaleBriefEdits(v1.brief, v2.brief, edits);
    expect(stale).toHaveLength(1);
    expect(stale[0]?.newKey).toBe("features:reply-features");
    expect(stale[0]?.reply).toBe("Ordering: WhatsApp button");
  });

  it.fails('R3-BUG-reply-3: free-text deadline does not split "6) by 2025-01-15", duration ranges, or trailing years with periods', () => {
    const isoDate = parseReply("6) by 2025-01-15", SIX_WITH_DEADLINE);
    expect(isoDate.answers).toHaveLength(1);
    expect(isoDate.answers[0]?.decision).toBe("deadline");
    expect(isoDate.answers[0]?.optionLabel).toContain("2025-01-15");
    expect(isoDate.unresolved).toEqual([]);
    expect(isoDate.unused).toEqual([]);

    const rangeWeeks = parseReply("6) in 2-3 weeks", SIX_WITH_DEADLINE);
    expect(rangeWeeks.answers).toHaveLength(1);
    expect(rangeWeeks.answers[0]?.optionLabel).toContain("2-3 weeks");
    expect(rangeWeeks.unresolved).toEqual([]);

    const decimalWeeks = parseReply("6) in 1.5 weeks", SIX_WITH_DEADLINE);
    expect(decimalWeeks.answers).toHaveLength(1);
    expect(decimalWeeks.answers[0]?.optionLabel).toContain("1.5 weeks");
    expect(decimalWeeks.unresolved).toEqual([]);

    const trailingYearDot = parseReply("6) 15 Jan 2025.", SIX_WITH_DEADLINE);
    expect(trailingYearDot.answers).toHaveLength(1);
    expect(trailingYearDot.answers[0]?.optionLabel).toContain("2025");
    expect(trailingYearDot.unresolved).toEqual([]);
  });

  it.fails('R3-BUG-reply-4: "1b? maybe 2c" leaves 1b open as hedged instead of confirming it', () => {
    const result = parseReply("1b? maybe 2c", SIX_WITH_DEADLINE);
    expect(result.answers).toEqual([]);
    expect(result.unresolved).toEqual([
      { token: "1b", reason: "hedged answer", hedge: "?" },
      { token: "2c", reason: "hedged answer", hedge: "maybe" },
    ]);
  });

  it.fails("R3-BUG-reply-7: filing a reply note under Timeline renders in the brief even when a deadline already exists", () => {
    const request = "Need a bakery website by 15 Jan.";
    const v1 = runPipeline(request, {
      ok: true,
      points: [
        {
          decision: "deadline",
          value: "15 Jan",
          suggested_label: "confirmed",
          quotes: ["15 Jan"],
        },
      ],
    });
    const note = addReplyNote([], "soft launch on 10 Jan", "deadline");
    const v2 = recomputeFromPoints(
      request,
      [...v1.verified.points, ...note],
      true,
    );
    const allLines = v2.brief.sections.flatMap((s) => s.lines).join("\n");
    expect(allLines).toContain("15 Jan");
    expect(allLines).toContain("soft launch on 10 Jan");
  });

  it.fails('R3-BUG-reply-8: "1b and a call tomorrow" accepts 1b instead of chaining "a" as a second option', () => {
    const result = parseReply("1b and a call tomorrow", SIX_WITH_DEADLINE);
    expect(result.answers.map((a) => a.token)).toEqual(["1b"]);
    expect(result.unresolved).toEqual([]);
  });

  it.fails('R3-BUG-reply-9: contrastive conjunctions ("lekin", "but") isolate negation and hedging from the preceding answer', () => {
    const lekinNeg = parseReply("1b lekin 2a nahi", SIX_WITH_DEADLINE);
    expect(lekinNeg.answers.map((a) => a.token)).toEqual(["1b"]);
    expect(lekinNeg.unresolved.map((u) => u.token)).toEqual(["2a"]);

    const butNeg = parseReply("1b but 2a nahi", SIX_WITH_DEADLINE);
    expect(butNeg.answers.map((a) => a.token)).toEqual(["1b"]);
    expect(butNeg.unresolved.map((u) => u.token)).toEqual(["2a"]);

    const lekinHedge = parseReply("1b lekin 2a shayad", SIX_WITH_DEADLINE);
    expect(lekinHedge.answers.map((a) => a.token)).toEqual(["1b"]);
    expect(lekinHedge.unresolved.map((u) => u.token)).toEqual(["2a"]);
  });
});
