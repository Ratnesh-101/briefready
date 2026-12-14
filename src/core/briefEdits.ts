import type { Brief, BriefSection } from "./brief";

/**
 * The user's edited line text, keyed by stable line id (see `BriefSection.keys`).
 */
export type BriefEdits = Record<string, string>;

/** Key format used before line ids existed: "sectionIndex:lineIndex". */
const POSITIONAL_KEY = /^(\d+):(\d+)$/;

export function briefLineKey(section: BriefSection, lineIndex: number): string {
  return section.keys?.[lineIndex] ?? `${section.heading}#${lineIndex}`;
}

export function briefLineKeys(brief: Brief): string[] {
  return brief.sections.flatMap((section) =>
    section.lines.map((_, lineIndex) => briefLineKey(section, lineIndex)),
  );
}

/**
 * Returns the brief with each edited line replaced by the user's text.
 * Edits whose key is not on the brief are ignored here; see `reconcileBriefEdits`.
 */
export function applyBriefEdits(brief: Brief, edits: BriefEdits): Brief {
  return {
    sections: brief.sections.map((section) => ({
      ...section,
      lines: section.lines.map(
        (line, lineIndex) => edits[briefLineKey(section, lineIndex)] ?? line,
      ),
    })),
  };
}

export type ReconciledEdits = {
  /** Edits that still have a line on the brief, under their current keys. */
  edits: BriefEdits;
  /** Edits whose line no longer exists. */
  removed: BriefEdits;
};

/**
 * Re-keys edits against a recomputed brief. Edits are kept when their line
 * still exists. Old positional keys are moved to the line now at that position.
 * Anything else is reported as removed.
 */
export function reconcileBriefEdits(
  edits: BriefEdits,
  brief: Brief,
): ReconciledEdits {
  const live = new Set(briefLineKeys(brief));
  const kept: BriefEdits = {};
  const removed: BriefEdits = {};

  for (const [key, value] of Object.entries(edits)) {
    if (live.has(key)) {
      kept[key] = value;
      continue;
    }
    const match = POSITIONAL_KEY.exec(key);
    const section = match ? brief.sections[Number(match[1])] : undefined;
    const lineIndex = match ? Number(match[2]) : -1;
    if (section && lineIndex < section.lines.length) {
      const target = briefLineKey(section, lineIndex);
      if (kept[target] === undefined) {
        kept[target] = value;
        continue;
      }
    }
    removed[key] = value;
  }

  return { edits: kept, removed };
}

export function removedEditsMessage(count: number): string {
  const noun = count === 1 ? "edit" : "edits";
  return `${count} ${noun} removed because the line changed`;
}
