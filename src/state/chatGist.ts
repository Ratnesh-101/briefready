import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { maskAllPersonalInfo } from "../core/mask";
import { detectExclusions } from "../core/exclusions";
import { PROJECT_KIND_LABELS, normalizeProjectKind, projectKindOf } from "../core/projectKind";

const POINT_LABELS: Record<string, string> = {
  features: "Features", design_style: "Design", platform: "Platform", pages: "Pages",
  budget: "Budget", deadline: "Deadline", payment_terms: "Payment",
  content_provider: "Content", revisions: "Revisions", hosting_domain: "Hosting", maintenance: "Support",
};

/** Prepositions, time words and conjunctions that terminate a context noun phrase. */
const CONTEXT_STOP_WORDS = new Set([
  "in", "at", "on", "near", "from", "to", "by", "within", "next", "this", "last",
  "before", "after", "for", "with", "and", "that", "which", "where", "who", "something",
]);

const MASKED_PLACEHOLDER = /\s*\[(?:name|phone|email|address|private|link)\]/gi;

function cleanText(value: string): string { return value.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, ""); }
function titleCase(value: string): string {
  return value.split(/\s+/).filter(Boolean).map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" ");
}
function stripMaskedPlaceholders(value: string): string {
  return value.replace(MASKED_PLACEHOLDER, "").replace(/\s+/g, " ").trim();
}
function getContextNoun(request: string): string | null {
  const match = request.match(/\bfor\s+(?:my|our|the|a|an)\s+([a-z][a-z0-9&'\-\s]*)/i);
  if (!match?.[1]) return null;
  const words: string[] = [];
  for (const word of cleanText(match[1]).split(/\s+/)) {
    if (CONTEXT_STOP_WORDS.has(word.toLocaleLowerCase())) break;
    words.push(word);
  }
  const value = words.join(" ").replace(/\s*&\s*$/, "").replace(/\s+/g, " ").trim();
  return value.length > 1 ? value : null;
}
function getFallbackTitle(request: string): string {
  const clean = request.replace(/^(?:hi|hello|hey|good morning|good afternoon)[,!\s.]*/i, "")
    .replace(/^(?:i|we)\s+(?:need|want|would like|am looking for|are looking for)\s+/i, "")
    .replace(/^(?:please\s+)?(?:make|build|create|design)\s+(?:me\s+)?/i, "");
  const title = titleCase(stripMaskedPlaceholders(cleanText(clean.split(/[.!?\n]/, 1)[0] ?? "")))
    .replace(/^A\s+/i, "").replace(/\s+For Me$/i, "").trim();
  return title.slice(0, 56) || "Untitled request";
}
export type ChatMetadata = { title: string; summary: string };
/** Stable, privacy-safe metadata from the masked request and existing AI extraction. */
export function buildChatMetadata(snapshot: BriefStateSnapshot): ChatMetadata {
  const request = cleanText(maskAllPersonalInfo(snapshot.persisted.requestText));
  const kind = normalizeProjectKind(snapshot.persisted.projectKind) ?? projectKindOf(request);
  const kindLabel = PROJECT_KIND_LABELS[kind];
  const context = getContextNoun(request);
  const aiInput = snapshot.persisted.aiInput;
  const deliverable = aiInput?.ok
    ? aiInput.points.find((point) => point.decision === "deliverable")?.value : undefined;
  let title = context ? `${titleCase(context)} ${titleCase(kindLabel)}`
    : deliverable ? `${titleCase(cleanText(deliverable))} brief` : getFallbackTitle(request);
  title = cleanText(stripMaskedPlaceholders(title)).slice(0, 56) || "Untitled request";
  const grouped = new Map<string, string[]>();
  // A client who rules something out ("no need for a mobile app") must not see it listed as a requirement.
  const excluded = detectExclusions(request).map((e) => ({ decision: e.decision, value: e.value.toLocaleLowerCase() }));
  if (aiInput?.ok) {
    for (const point of aiInput.points) {
      const pointValue = point.value.toLocaleLowerCase();
      if (excluded.some((e) => e.decision === point.decision && (pointValue.includes(e.value) || e.value.includes(pointValue)))) continue;
      const label = POINT_LABELS[point.decision], value = cleanText(maskAllPersonalInfo(point.value));
      if (!label || !value || /^\[(?:name|phone|email|address|private|link)\]$/i.test(value)) continue;
      const values = grouped.get(label) ?? [];
      if (!values.some((existing) => existing.toLocaleLowerCase() === value.toLocaleLowerCase())) {
        values.push(value.slice(0, 48)); grouped.set(label, values);
      }
    }
  }
  const details = Array.from(grouped.entries()).slice(0, 3)
    .map(([label, values]) => `${label}: ${values.slice(0, 2).join(", ")}`);
  const summary = details.length > 0 ? [kindLabel, ...details].join(" • ").slice(0, 180)
    : request.slice(0, 180) || "Saved project request";
  return { title, summary };
}
