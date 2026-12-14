/**
 * Offline Confirmed precision / recall against eval/gold.json.
 *
 * No API calls: the stored rawAiPoints from eval/study-d-raw.json (20 requests x 3 runs)
 * are re-run through runPipeline (verifier + rules). The gold labels were drafted and
 * reviewed by AI and have NOT been reviewed by a human.
 *
 * Unit of measure: one cell = (request, decision, run). 20 x 9 x 3 = 540 cells.
 * Every run is counted separately (runs are pooled, not majority-voted).
 *   precision = cells the pipeline marks confirmed AND gold is confirmed
 *               / cells the pipeline marks confirmed
 *   recall    = cells the pipeline marks confirmed AND gold is confirmed
 *               / cells gold marks confirmed
 * Status only: a confirmed cell counts as correct even if the pipeline cites a
 * different quote than the gold quote.
 *
 * PRECISION_REPORT=<output file> additionally writes the before/after table, where "before" is
 * src/ at git commit 3d7a70e, extracted to a temp dir with `git archive`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { AiPoint } from "../src/core/verifier";
import { runPipeline } from "../src/pipeline";

const EVAL_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_DIR = resolve(EVAL_DIR, "..");

/**
 * CI floor for pooled offline Confirmed precision. Measured value is in eval/precision.md.
 * Never lower this to make the test pass, and never edit gold.json to fit the pipeline.
 */
export const CONFIRMED_PRECISION_FLOOR = 0.9;

type GoldStatus = "confirmed" | "unclear" | "missing";
interface GoldCell {
  status: GoldStatus;
  quote: string;
  borderline?: boolean;
}
interface GoldFile {
  provenance: string;
  decisions: string[];
  requests: Record<string, Record<string, GoldCell>>;
}
interface RawRun {
  id: string;
  runIndex: number;
  message: string;
  ok: boolean;
  rawAiPoints: AiPoint[];
}
type Pipeline = (
  request: string,
  ai: { ok: true; points: AiPoint[] } | { ok: false; error: string },
) => { checklist: ReadonlyArray<{ decision: string; status: string }> };

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
}
export interface PrecisionReport {
  perDecision: Record<string, Counts>;
  total: Counts;
  totalNonBorderline: Counts;
  errors: string[];
}

export function loadGold(): GoldFile {
  return JSON.parse(readFileSync(join(EVAL_DIR, "gold.json"), "utf8")) as GoldFile;
}

export function loadRuns(): RawRun[] {
  const raw = JSON.parse(
    readFileSync(join(EVAL_DIR, "study-d-raw.json"), "utf8"),
  ) as { runs: RawRun[] };
  return raw.runs;
}

export function loadLiveRuns(): RawRun[] {
  const raw = JSON.parse(
    readFileSync(join(EVAL_DIR, "study-d-live-raw.json"), "utf8"),
  ) as { runs: RawRun[] };
  return raw.runs;
}

/**
 * Cross-run flips: a (request, decision) cell flips when its runs do not all get the same
 * checklist status. `confirmedOnly` counts a flip only when the runs disagree on Confirmed vs
 * not Confirmed (what moves precision and recall).
 */
export function countFlips(
  pipeline: Pipeline,
  runs: readonly RawRun[],
  decisions: readonly string[],
  confirmedOnly: boolean,
): { flips: number; cells: number } {
  const byCell = new Map<string, Set<string>>();
  for (const run of runs) {
    const ai = run.ok
      ? { ok: true as const, points: run.rawAiPoints }
      : { ok: false as const, error: "failed run" };
    const statuses = new Map(
      pipeline(run.message, ai).checklist.map((i) => [i.decision, i.status]),
    );
    for (const d of decisions) {
      const status = statuses.get(d) ?? "absent";
      const key = `${run.id}/${d}`;
      const set = byCell.get(key) ?? new Set<string>();
      set.add(confirmedOnly ? String(status === "confirmed") : status);
      byCell.set(key, set);
    }
  }
  const flips = [...byCell.values()].filter((s) => s.size > 1).length;
  return { flips, cells: byCell.size };
}

export function evaluatePrecision(
  pipeline: Pipeline,
  gold: GoldFile,
  runs: readonly RawRun[],
): PrecisionReport {
  const perDecision: Record<string, Counts> = {};
  for (const d of gold.decisions) perDecision[d] = { tp: 0, fp: 0, fn: 0 };
  const total: Counts = { tp: 0, fp: 0, fn: 0 };
  const totalNonBorderline: Counts = { tp: 0, fp: 0, fn: 0 };
  const errors: string[] = [];

  for (const run of runs) {
    const ai = run.ok
      ? { ok: true as const, points: run.rawAiPoints }
      : { ok: false as const, error: "failed run" };
    const statuses = new Map(
      pipeline(run.message, ai).checklist.map((i) => [i.decision, i.status]),
    );
    for (const d of gold.decisions) {
      const cell = gold.requests[run.id]?.[d];
      if (!cell) throw new Error(`gold.json has no cell for ${run.id}/${d}`);
      const predicted = statuses.get(d) === "confirmed";
      const actual = cell.status === "confirmed";
      const key: keyof Counts | null =
        predicted && actual ? "tp" : predicted ? "fp" : actual ? "fn" : null;
      if (!key) continue;
      perDecision[d][key] += 1;
      total[key] += 1;
      if (!cell.borderline) totalNonBorderline[key] += 1;
      if (key !== "tp") {
        errors.push(
          `${key.toUpperCase()} ${run.id} run${run.runIndex} ${d}: pipeline=${statuses.get(d)} gold=${cell.status}`,
        );
      }
    }
  }
  return { perDecision, total, totalNonBorderline, errors };
}

export const precisionOf = (c: Counts): number =>
  c.tp + c.fp === 0 ? Number.NaN : c.tp / (c.tp + c.fp);
export const recallOf = (c: Counts): number =>
  c.tp + c.fn === 0 ? Number.NaN : c.tp / (c.tp + c.fn);

/** Truncates (never rounds up) to one decimal place of a percentage. */
export function pctFloor(numerator: number, denominator: number): string {
  if (denominator === 0) return "n/a";
  return `${(Math.floor((1000 * numerator) / denominator) / 10).toFixed(1)}%`;
}

function formatRow(name: string, b: Counts, a: Counts): string {
  const p = (c: Counts) => `${pctFloor(c.tp, c.tp + c.fp)} (${c.tp}/${c.tp + c.fp})`;
  const r = (c: Counts) => `${pctFloor(c.tp, c.tp + c.fn)} (${c.tp}/${c.tp + c.fn})`;
  return `| ${name} | ${p(b)} | ${r(b)} | ${p(a)} | ${r(a)} |`;
}

describe("offline Confirmed precision vs AI-reviewed gold set", () => {
  const gold = loadGold();
  const runs = loadRuns();

  it("gold.json covers all 20 x 9 cells with verbatim quotes and AI-only provenance", () => {
    expect(gold.provenance).toBe(
      "drafted and reviewed by AI; not yet reviewed by a human",
    );
    const messages = new Map(runs.map((r) => [r.id, r.message]));
    expect(Object.keys(gold.requests).sort()).toEqual([...messages.keys()].sort());
    expect(gold.decisions).toHaveLength(9);
    for (const [id, cells] of Object.entries(gold.requests)) {
      for (const d of gold.decisions) {
        const cell = cells[d];
        expect(cell, `${id}/${d}`).toBeDefined();
        if (cell.status === "missing") expect(cell.quote).toBe("");
        else expect(messages.get(id)).toContain(cell.quote);
      }
    }
  });

  it(`keeps pooled Confirmed precision at or above ${CONFIRMED_PRECISION_FLOOR}`, () => {
    const report = evaluatePrecision(runPipeline, gold, runs);
    const precision = precisionOf(report.total);
    expect(
      precision,
      `precision ${report.total.tp}/${report.total.tp + report.total.fp}\n${report.errors.join("\n")}`,
    ).toBeGreaterThanOrEqual(CONFIRMED_PRECISION_FLOOR);
  });

  it.runIf(Boolean(process.env.PRECISION_REPORT))(
    "writes the before (3d7a70e) / after (HEAD working tree) table",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "briefready-before-"));
      try {
        const zip = join(dir, "src.zip");
        execFileSync("git", ["archive", "--format=zip", "-o", zip, "3d7a70e", "src"], {
          cwd: REPO_DIR,
        });
        execFileSync("tar", ["-xf", zip, "-C", dir]);
        const before = (await import(
          pathToFileURL(join(dir, "src", "pipeline.ts")).href
        )) as { runPipeline: Pipeline };
        const b = evaluatePrecision(before.runPipeline, gold, runs);
        const a = evaluatePrecision(runPipeline, gold, runs);
        const lines = [
          "| Decision | Before precision | Before recall | After precision | After recall |",
          "|---|---|---|---|---|",
          ...gold.decisions.map((d) => formatRow(d, b.perDecision[d], a.perDecision[d])),
          formatRow("**All (pooled)**", b.total, a.total),
          formatRow("All, borderline gold cells excluded", b.totalNonBorderline, a.totalNonBorderline),
        ];
        const live = loadLiveRuns();
        const l = evaluatePrecision(runPipeline, gold, live);
        const ten = [...gold.decisions, "design_style"];
        const flipLines = (
          [
            ["original run", runs],
            ["live run", live],
          ] as const
        ).map(([name, rs]) => {
          const f = (ds: readonly string[], c: boolean) => {
            const r = countFlips(runPipeline, rs, ds, c);
            return `${r.flips}/${r.cells}`;
          };
          return `| ${name} | ${f(gold.decisions, false)} | ${f(gold.decisions, true)} | ${f(ten, false)} |`;
        });
        const liveLines = [
          "| Decision | Live precision | Live recall |",
          "|---|---|---|",
          ...[...gold.decisions.map((d) => [d, l.perDecision[d]] as const), ["**All (pooled)**", l.total] as const, ["All, borderline gold cells excluded", l.totalNonBorderline] as const].map(
            ([name, c]) =>
              `| ${name} | ${pctFloor(c.tp, c.tp + c.fp)} (${c.tp}/${c.tp + c.fp}) | ${pctFloor(c.tp, c.tp + c.fn)} (${c.tp}/${c.tp + c.fn}) |`,
          ),
          "",
          "| Runs (current code) | Any status flip, 9 gold decisions | Confirmed vs not flip, 9 gold decisions | Any status flip, 10 checklist decisions |",
          "|---|---|---|---|",
          ...flipLines,
        ];
        writeFileSync(
          process.env.PRECISION_REPORT as string,
          `${lines.join("\n")}\n\nLIVE:\n${liveLines.join("\n")}\n\nBEFORE errors:\n${b.errors.join("\n")}\n\nAFTER errors:\n${a.errors.join("\n")}\n\nLIVE errors:\n${l.errors.join("\n")}`,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
