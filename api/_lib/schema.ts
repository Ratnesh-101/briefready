export const DECISION_TYPES = [
  "deliverable",
  "pages",
  "features",
  "content_provider",
  "deadline",
  "budget",
  "revisions",
  "hosting_domain",
  "maintenance",
  "payment_terms",
  "design_style",
  "platform",
  "concept_count",
  "usage_rights",
  "other",
] as const;

export const SUGGESTED_LABELS = ["confirmed", "unclear"] as const;

export type DecisionType = (typeof DECISION_TYPES)[number];
export type SuggestedLabel = (typeof SUGGESTED_LABELS)[number];

export interface AnalysePoint {
  decision: string;
  value: string;
  suggested_label: SuggestedLabel;
  quotes: string[];
  note: string;
}

/**
 * JSON Schema for OpenAI strict structured outputs (`strict: true`).
 * Every property is required and `additionalProperties` is false at every object level.
 */
export const ANALYSE_SCHEMA = {
  type: "object",
  properties: {
    points: {
      type: "array",
      items: {
        type: "object",
        properties: {
          decision: {
            type: "string",
            enum: [...DECISION_TYPES],
          },
          value: {
            type: "string",
          },
          suggested_label: {
            type: "string",
            enum: [...SUGGESTED_LABELS],
          },
          quotes: {
            type: "array",
            items: {
              type: "string",
            },
          },
          note: {
            type: "string",
          },
        },
        required: ["decision", "value", "suggested_label", "quotes", "note"],
        additionalProperties: false,
      },
    },
  },
  required: ["points"],
  additionalProperties: false,
} as const;
