import { it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { BAKERY_REQUEST } from "../src/examples";
import { getRecordedBakeryAiInput } from "../src/demo/bakeryRecorded";
import { runPipeline } from "../src/pipeline";
import { parseReply } from "../src/core/replyparser";
import { parseApprovalCommand } from "../src/core/scopePack";
import { projectKindOf } from "../src/core/projectKind";
import { maskAllPersonalInfo } from "../src/core/mask";
// ASI1-drafted adversarial cases (AI-written expectations, not human-reviewed; some expectations are arguable).
// This run REPORTS mismatches to eval/asi-adversarial.md and never asserts a score.
const D = "eval/asi-adversarial/";
const load = (n: string): any[] => { try { return JSON.parse(readFileSync(D + n + ".json", "utf8")); } catch (e) { return []; } };
it("asi adversarial", () => {
  const out: string[] = [];
  const kind = load("kind"); let k = 0;
  for (const c of kind) { const got = projectKindOf(c.text); if (got === c.kind) k++; else out.push(`KIND want ${c.kind} got ${got} :: ${c.text}`); }
  out.push(`KIND ${k}/${kind.length}`);
  const ap = load("approve"); let a = 0;
  for (const c of ap) { const r = parseApprovalCommand(c.text, "BR-1A2B", "BR-0001").kind; if (r === c.expect) a++; else out.push(`APPROVE want ${c.expect} got ${r} :: ${JSON.stringify(c.text)}`); }
  out.push(`APPROVE ${a}/${ap.length}`);
  const q = runPipeline(BAKERY_REQUEST, getRecordedBakeryAiInput(BAKERY_REQUEST)!).questions;
  const rp = load("reply"); let r = 0;
  for (const c of rp) {
    const got = parseReply(c.text, q).answers.map((x: any) => `${x.questionNumber}${x.letter ?? x.optionLetter ?? ""}`).sort().join(",");
    const want = (c.answers ?? []).map((x: any) => `${x[0]}${String(x[1]).toLowerCase()}`).sort().join(",");
    if (got === want) r++; else out.push(`REPLY want [${want}] got [${got}] :: ${JSON.stringify(c.text)}`);
  }
  out.push(`REPLY ${r}/${rp.length}`);
  const mk = load("mask"); let m = 0;
  for (const c of mk) { const res = maskAllPersonalInfo(c.text); const leaked = (c.secrets ?? []).filter((s: string) => res.includes(s)); if (leaked.length === 0) m++; else out.push(`MASK leaked ${JSON.stringify(leaked)} :: ${JSON.stringify(c.text)} => ${JSON.stringify(res)}`); }
  out.push(`MASK ${m}/${mk.length}`);
  writeFileSync("eval/asi-adversarial.md", out.join("\n"));
});
