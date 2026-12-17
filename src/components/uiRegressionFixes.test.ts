import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { filterIgnoredReplyParts } from "../core/replyUnused";
import { addReplyNote, type PipelinePoint } from "../pipeline";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");

describe("New from client idempotency", () => {
  it("filterIgnoredReplyParts deduplicates by normalized text and ignores prior normalized items", () => {
    const unused = [
      "Design   rakho, pink aur brown",
      "design rakho, pink aur brown",
      "Need GST invoice",
    ];
    expect(filterIgnoredReplyParts(unused, ["NEED GST INVOICE"])).toEqual([
      "Design   rakho, pink aur brown",
    ]);
  });

  it("addReplyNote is idempotent for normalized duplicate note text", () => {
    const first: PipelinePoint[] = addReplyNote([], "Add a gallery", "features");
    const second: PipelinePoint[] = addReplyNote(first, "  add   a gallery ", "features");
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
  });
});

describe("Live-region and layout regression guards", () => {
  it("QuestionsView clears copyStatus on statusResetKey/message change and App skips duplicate reply approval toast", () => {
    const qvSource = readFileSync(resolve(ROOT, "src/components/QuestionsView.tsx"), "utf8");
    expect(qvSource).toContain("statusResetKey");
    expect(qvSource).toMatch(/useEffect\(\(\) => \{\s*setExpanded\(false\);\s*setCopyStatus\(""\);/);

    const appSource = readFileSync(resolve(ROOT, "src/App.tsx"), "utf8");
    expect(appSource).toContain('brief.packApproval.source === "reply"');
  });

  it("ResultsLayout places Evidence outside .results-layout-grid and workspace.css wraps project-type chips on mobile", () => {
    const layoutSource = readFileSync(
      resolve(ROOT, "src/components/layout/ResultsLayout.tsx"),
      "utf8",
    );
    const gridIdx = layoutSource.indexOf('className="results-layout-grid"');
    const questionsIdx = layoutSource.indexOf('className="results-panel results-panel-questions"');
    const evidenceIdx = layoutSource.indexOf('className="results-source-details"');
    expect(gridIdx).toBeGreaterThan(-1);
    expect(questionsIdx).toBeGreaterThan(gridIdx);
    expect(evidenceIdx).toBeGreaterThan(questionsIdx);
    // Evidence <details> must appear after the closing </div> of .results-layout-grid.
    const betweenQuestionsAndEvidence = layoutSource.slice(questionsIdx, evidenceIdx);
    expect(betweenQuestionsAndEvidence).toMatch(/<\/div>\s*<\/div>/);

    const cssSource = readFileSync(resolve(ROOT, "src/styles/workspace.css"), "utf8");
    expect(cssSource).toMatch(
      /\.summary-strip\s+\.summary-project-kind-chips\s*\{[\s\S]*?flex-wrap:\s*wrap;\s*overflow-x:\s*visible;/,
    );
  });
});
