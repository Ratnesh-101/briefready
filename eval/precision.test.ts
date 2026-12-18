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
 * src/ at git commit cc323b9, extracted to a temp dir with `git archive`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
// B3 intentionally trades some recall for the required policy that any vague
// term in a candidate value prevents that point from being Confirmed.
export const STORED_RECALL_FLOOR = 0.89;
export const LIVE_RECALL_FLOOR = 0.95;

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
) => {
  checklist: ReadonlyArray<{
    decision: string;
    status: string;
    notApplicable?: boolean;
  }>;
};

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
}
export interface PrecisionReport {
  perDecision: Record<string, Counts>;
  total: Counts;
  totalNonBorderline: Counts;
  visibleCells: number;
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
      pipeline(run.message, ai).checklist.map((i) => [i.decision, i]),
    );
    for (const d of decisions) {
      const row = statuses.get(d);
      if (row?.notApplicable) continue;
      const status = row?.status ?? "absent";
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
  let visibleCells = 0;
  const errors: string[] = [];

  for (const run of runs) {
    const ai = run.ok
      ? { ok: true as const, points: run.rawAiPoints }
      : { ok: false as const, error: "failed run" };
    const rows = new Map(
      pipeline(run.message, ai).checklist.map((i) => [i.decision, i]),
    );
    for (const d of gold.decisions) {
      const cell = gold.requests[run.id]?.[d];
      if (!cell) throw new Error(`gold.json has no cell for ${run.id}/${d}`);
      const row = rows.get(d);
      if (row?.notApplicable) continue;
      visibleCells += 1;
      const predicted = row?.status === "confirmed";
      const actual = cell.status === "confirmed";
      const key: keyof Counts | null =
        predicted && actual ? "tp" : predicted ? "fp" : actual ? "fn" : null;
      if (!key) continue;
      perDecision[d][key] += 1;
      total[key] += 1;
      if (!cell.borderline) totalNonBorderline[key] += 1;
      if (key !== "tp") {
        errors.push(
          `${key.toUpperCase()} ${run.id} run${run.runIndex} ${d}: pipeline=${row?.status} gold=${cell.status}`,
        );
      }
    }
  }
  return { perDecision, total, totalNonBorderline, visibleCells, errors };
}

export function visibleStatusSnapshot(
  pipeline: Pipeline,
  gold: GoldFile,
  runs: readonly RawRun[],
) {
  return runs
    .flatMap((run) => {
      const ai = run.ok
        ? { ok: true as const, points: run.rawAiPoints }
        : { ok: false as const, error: "failed run" };
      const rows = new Map(
        pipeline(run.message, ai).checklist.map((row) => [row.decision, row]),
      );
      return gold.decisions.flatMap((decision) => {
        const row = rows.get(decision);
        if (row?.notApplicable) return [];
        return [{
          run: run.id,
          runIndex: run.runIndex,
          decision,
          status: row?.status ?? "absent",
        }];
      });
    })
    .sort((a, b) => a.run.localeCompare(b.run) || a.runIndex - b.runIndex || a.decision.localeCompare(b.decision));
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

describe("offline Confirmed precision vs human-reviewed Study D gold", () => {
  const gold = loadGold();
  const runs = loadRuns();
  const liveRuns = loadLiveRuns();

  it("gold.json covers all 20 x 9 cells with verbatim quotes and reviewed provenance", () => {
    expect(gold.provenance).toBe(
      "AI-drafted; reviewed and accepted by Ratnesh Singh on 2026-12-18",
    );
    const messages = new Map(runs.map((r) => [r.id, r.message]));
    expect(Object.keys(gold.requests).sort()).toEqual([...messages.keys()].sort());
    expect(gold.decisions).toHaveLength(9);
    const cells = Object.values(gold.requests).flatMap((request) =>
      gold.decisions.map((decision) => request[decision]),
    );
    expect(cells.reduce<Record<string, number>>((counts, cell) => {
      counts[cell.status] = (counts[cell.status] ?? 0) + 1;
      return counts;
    }, {})).toEqual({ confirmed: 30, unclear: 10, missing: 140 });
    expect(cells.filter((cell) => cell.borderline).length).toBe(17);
    for (const [id, cells] of Object.entries(gold.requests)) {
      for (const d of gold.decisions) {
        const cell = cells[d];
        expect(cell, `${id}/${d}`).toBeDefined();
        if (cell.status === "missing") expect(cell.quote).toBe("");
        else expect(messages.get(id)).toContain(cell.quote);
      }
    }
  });

  it("keeps the requested gold corrections explicit", () => {
    expect(gold.requests.R07.features.status).toBe("unclear");
    expect(gold.requests.R07.features.borderline).toBe(true);
    expect(gold.requests.R08.pages.status).toBe("unclear");
    expect(gold.requests.R08.pages.borderline).toBe(true);
    expect(gold.requests.R02.hosting_domain.borderline).toBe(true);
    expect(gold.requests.R03.hosting_domain.borderline).toBe(true);
    expect(gold.requests.R13.content_provider).toMatchObject({ status: "missing", quote: "", borderline: true });
  });

  it("reports precision/recall under both owner and alternative R07/R08/R13 readings", () => {
    expect(evaluatePrecision(runPipeline, gold, runs).total).toEqual({ tp: 62, fp: 0, fn: 7 });
    expect(evaluatePrecision(runPipeline, gold, liveRuns).total).toEqual({ tp: 66, fp: 0, fn: 3 });
    const alt = structuredClone(gold);
    alt.requests.R07.features.status = "confirmed";
    alt.requests.R08.pages.status = "confirmed";
    alt.requests.R13.content_provider.status = "unclear";
    const s = evaluatePrecision(runPipeline, alt, runs).total;
    const l = evaluatePrecision(runPipeline, alt, liveRuns).total;
    expect(s).toEqual({ tp: 62, fp: 0, fn: 10 });
    expect(l).toEqual({ tp: 66, fp: 0, fn: 6 });
  }, 30_000);

  it("does not confirm the quality-only R10 feature set or promote the R18 goal", () => {
    for (const run of [...runs, ...liveRuns].filter((item) => ["R10", "R18"].includes(item.id))) {
      const result = runPipeline(run.message, {
        ok: true,
        points: run.rawAiPoints,
      });
      const featureStatus = result.checklist.find((row) => row.decision === "features")?.status;
      const features = result.verified.points
        .filter((point) => point.decision === "features")
        .map((point) => ({ value: point.value, label: point.label, reason: point.reason, quote: point.quotes }));
      if (run.id === "R10") expect(featureStatus, `${run.id} run ${run.runIndex}: ${JSON.stringify(features)}`).not.toBe("confirmed");
      if (run.id === "R18") expect(featureStatus, `${run.id} run ${run.runIndex}: ${JSON.stringify(features)}`).not.toBe("confirmed");
    }
  });

  it("keeps Confirmed precision and policy-specific recall floors on both run files", () => {
    for (const [name, sample, recallFloor] of [
      ["stored", runs, STORED_RECALL_FLOOR],
      ["live", liveRuns, LIVE_RECALL_FLOOR],
    ] as const) {
      const report = evaluatePrecision(runPipeline, gold, sample);
      const precision = precisionOf(report.total);
      const recall = recallOf(report.total);
      const detail = `${name}: precision ${report.total.tp}/${report.total.tp + report.total.fp}; recall ${report.total.tp}/${report.total.tp + report.total.fn}\n${report.errors.join("\n")}`;
      expect(precision, detail).toBeGreaterThanOrEqual(CONFIRMED_PRECISION_FLOOR);
      expect(recall, detail).toBeGreaterThanOrEqual(recallFloor);
    }
  });

  it("scores only visible checklist rows and records a current-code per-cell snapshot for both runs", () => {
    const snapshotPath = join(EVAL_DIR, "status-snapshot.json");
    const current = {
      original: visibleStatusSnapshot(runPipeline, gold, runs),
      live: visibleStatusSnapshot(runPipeline, gold, liveRuns),
    };
    if (process.env.WRITE_STATUS_SNAPSHOT === "1") {
      writeFileSync(snapshotPath, `${JSON.stringify(current, null, 2)}\n`);
    }
    const expected = JSON.parse(readFileSync(snapshotPath, "utf8")) as unknown;
    expect(current).toEqual(expected);
  });

  it.runIf(Boolean(process.env.PRECISION_REPORT))(
    "writes the before (cc323b9) / after (HEAD working tree) table for both run files",
    async () => {
      const dir = mkdtempSync(join(REPO_DIR, ".precision-before-"));
      try {
        const zip = join(dir, "src.zip");
        execFileSync("git", ["archive", "--format=zip", "-o", zip, "cc323b9", "src"], {
          cwd: REPO_DIR,
        });
        execFileSync("tar", ["-xf", zip, "-C", dir]);
        const before = (await import(
          pathToFileURL(join(dir, "src", "pipeline.ts")).href
        )) as { runPipeline: Pipeline };
        const beforeStored = evaluatePrecision(before.runPipeline, gold, runs);
        const afterStored = evaluatePrecision(runPipeline, gold, runs);
        const beforeLive = evaluatePrecision(before.runPipeline, gold, liveRuns);
        const afterLive = evaluatePrecision(runPipeline, gold, liveRuns);
        const reportLines = (
          runName: string,
          b: PrecisionReport,
          a: PrecisionReport,
        ) => [
          `## ${runName} (visible rows; ${a.visibleCells} cells)`,
          "| Decision | Before precision | Before recall | After precision | After recall |",
          "|---|---|---|---|---|",
          ...gold.decisions.map((d) => formatRow(d, b.perDecision[d], a.perDecision[d])),
          formatRow("**All (pooled)**", b.total, a.total),
          formatRow("All, borderline gold cells excluded", b.totalNonBorderline, a.totalNonBorderline),
        ];
        const ten = [...gold.decisions, "design_style"];
        const flipRows = (
          [
            ["original run", runs],
            ["live run", liveRuns],
          ] as const
        ).map(([name, rs]) => {
          const f = (ds: readonly string[], c: boolean) => {
            const r = countFlips(runPipeline, rs, ds, c);
            return `${r.flips}/${r.cells}`;
          };
          return `| ${name} | ${f(gold.decisions, false)} | ${f(gold.decisions, true)} | ${f(ten, false)} |`;
        });
        const flipLines = [
          "| Runs (current code) | Any status flip, 9 gold decisions | Confirmed vs not flip, 9 gold decisions | Any status flip, 10 checklist decisions |",
          "|---|---|---|---|",
          ...flipRows,
        ];
        const snapshot = {
          original: visibleStatusSnapshot(runPipeline, gold, runs),
          live: visibleStatusSnapshot(runPipeline, gold, liveRuns),
        };
        writeFileSync(
          process.env.PRECISION_REPORT as string,
          `${[...reportLines("Stored run", beforeStored, afterStored), "", ...reportLines("Live run", beforeLive, afterLive), "", ...flipLines].join("\n")}\n\nSTORED BEFORE errors:\n${beforeStored.errors.join("\n")}\n\nSTORED AFTER errors:\n${afterStored.errors.join("\n")}\n\nLIVE BEFORE errors:\n${beforeLive.errors.join("\n")}\n\nLIVE AFTER errors:\n${afterLive.errors.join("\n")}\n\nSNAPSHOT_JSON:\n${JSON.stringify(snapshot, null, 2)}`,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
