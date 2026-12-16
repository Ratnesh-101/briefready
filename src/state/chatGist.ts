import type { BriefStateSnapshot } from "../hooks/useBriefState";
import { maskAllPersonalInfo } from "../core/mask";
import { PROJECT_KIND_LABELS, normalizeProjectKind, projectKindOf } from "../core/projectKind";
const POINT_LABELS: Record<string, string> = {
  features: "Features", design_style: "Design", platform: "Platform", pages: "Pages",
  budget: "Budget", deadline: "Deadline", payment_terms: "Payment",
  content_provider: "Content", revisions: "Revisions", hosting_domain: "Hosting", maintenance: "Support",
};
function cleanText(value: string): string { return value.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, ""); }
function titleCase(value: string): string {
  return value.split(/\s+/).filter(Boolean).map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" ");
}
function getContextNoun(request: string): string | null {
  const match = request.match(/\bfor\s+(?:my|our|the|a|an)\s+([a-z][a-z0-9&'-]*(?:\s+[a-z][a-z0-9&'-]*)?)/i);
  if (!match?.[1]) return null;
  const value = cleanText(match[1]).split(/\b(?:with|and|that|which|something|where|who)\b/i)[0] ?? "";
  return value.length > 1 ? value : null;
}
function getFallbackTitle(request: string): string {
  const clean = request.replace(/^(?:hi|hello|hey|good morning|good afternoon)[,!\s.]*/i, "")
    .replace(/^(?:i|we)\s+(?:need|want|would like|am looking for|are looking for)\s+/i, "")
    .replace(/^(?:please\s+)?(?:make|build|create|design)\s+(?:me\s+)?/i, "");
  return titleCase(cleanText(clean.split(/[.!?\n]/, 1)[0] ?? "").slice(0, 56)) || "Untitled request";
}
export type ChatMetadata = { title: string; summary: string };
/** Stable, privacy-safe metadata from the masked request and existing AI extraction. */
export function buildChatMetadata(snapshot: BriefStateSnapshot): ChatMetadata {
  const request = cleanText(maskAllPersonalInfo(snapshot.persisted.requestText));
  const kind = normalizeProjectKind(snapshot.persisted.projectKind) ?? projectKindOf(request);
  const kindLabel = PROJECT_KIND_LABELS[kind];
  const context = getContextNoun(request);
  const deliverable = snapshot.persisted.aiInput.ok
    ? snapshot.persisted.aiInput.points.find((point) => point.decision === "deliverable")?.value : undefined;
  let title = context ? `${titleCase(context)} ${kindLabel}`
    : deliverable ? `${titleCase(cleanText(deliverable))} brief` : getFallbackTitle(request);
  title = cleanText(title).slice(0, 56) || "Untitled request";
  const grouped = new Map<string, string[]>();
  if (snapshot.persisted.aiInput.ok) {
    for (const point of snapshot.persisted.aiInput.points) {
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
  const summary = details.length > 0 ? [kindLabel, ...details].join(" · ").slice(0, 180)
    : request.slice(0, 180) || "Saved project request";
  return { title, summary };
}
