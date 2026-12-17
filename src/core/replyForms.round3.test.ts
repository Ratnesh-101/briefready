import { describe, expect, it } from "vitest";
import { BAKERY_REQUEST } from "../examples";
import { getRecordedBakeryAiInput } from "../demo/bakeryRecorded";
import { runPipeline } from "../pipeline";
import { parseReply } from "./replyparser";

// Round 3, improvement 2: reply forms. The code parser reads coded answers
// ("1b 2a"). Anything it cannot place (Hinglish ordinals, bare yes/no) must
// come back as unused text, which the UI shows under Add to brief / Ignore.
// It must never turn into an answer on its own.
const questions = runPipeline(BAKERY_REQUEST, getRecordedBakeryAiInput(BAKERY_REQUEST)!).questions;
const pairs = (reply: string) =>
  parseReply(reply, questions).answers.map((a) => [a.questionNumber, a.decision]);

describe("reply forms (deterministic parser)", () => {
  it("reads '1b 2a'", () => {
    expect(pairs("1b 2a")).toEqual([[1, "pages"], [2, "features"]]);
  });
  it("reads '1 b, 2-a' (spaces, comma, dash)", () => {
    expect(pairs("1 b, 2-a")).toEqual([[1, "pages"], [2, "features"]]);
  });
  it.each(["pehla wala", "dusra option", "haan 3 chahiye", "4 nahi"])(
    "'%s' invents no answer and is kept as unused text",
    (reply) => {
      const parsed = parseReply(reply, questions);
      expect(parsed.answers).toEqual([]);
      expect(parsed.unused.join(" ")).toContain(reply);
    },
  );
  it("mixes coded answers with free text: the code is read, the text stays unused", () => {
    const parsed = parseReply("1a, we also need a gallery", questions);
    expect(parsed.answers.map((a) => a.questionNumber)).toEqual([1]);
    expect(parsed.unused.join(" ")).toContain("we also need a gallery");
  });
  it("a reply with no matches adds nothing", () => {
    expect(parseReply("hello thanks", questions).answers).toEqual([]);
  });
});

describe("negation spanning 'but' (Round 3 adversarial run)", () => {
  it("'anything but 2d' is a refusal, not the answer 2d", () => {
    expect(parseReply("anything but 2d", questions).answers).toEqual([]);
  });
});

describe("Hinglish ordinals directly before a letter", () => {
  it.each([
    ["pehla b, dusra a", [[1, "pages"], [2, "features"]]],
    ["pehla c, teesra b", [[1, "pages"], [3, "content_provider"]]],
  ])("%s", (reply, expected) => {
    expect(parseReply(reply as string, questions).answers.map((a) => [a.questionNumber, a.decision])).toEqual(expected);
  });
  it("an ordinal with no letter still invents nothing", () => {
    expect(parseReply("pehla wala", questions).answers).toEqual([]);
  });
});
