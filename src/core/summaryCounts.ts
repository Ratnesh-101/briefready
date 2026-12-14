import { missingDecisionItems, type ChecklistItem } from "./checklist";
import type { VerifiedPoint } from "./verifier";

export type SummaryTileCounts = {
  confirmed: number;
  unclear: number;
  excluded: number;
  missing: number;
};

/**
 * Counts the summary strip tiles from the same data the cards show:
 * Confirmed, Unclear (incl. hedged and conflict) and Excluded are counted per
 * evidence point, using the same badge rule as the Evidence list; Missing is
 * the number of decisions in the "Missing decisions" list. Superseded points
 * are hidden from the open picture, so they are not counted.
 */
export function countSummaryTiles(
  points: readonly (VerifiedPoint & { superseded?: boolean })[],
  checklist: readonly ChecklistItem[],
  aiAvailable = true,
): SummaryTileCounts {
  let confirmed = 0;
  let unclear = 0;
  let excluded = 0;
  for (const point of points) {
    if (point.superseded) {
      continue;
    }
    if (point.subLabel === "excluded") {
      excluded += 1;
    } else if (point.subLabel === "conflict" || point.subLabel === "hedged") {
      unclear += 1;
    } else if (point.label === "confirmed") {
      confirmed += 1;
    } else {
      unclear += 1;
    }
  }
  const missing = missingDecisionItems([...checklist], aiAvailable).length;
  return { confirmed, unclear, excluded, missing };
}
