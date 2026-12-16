export interface ReplyProposal {
  questionNumber: number;
  option: string;
  value: string;
  quote: string;
}

/**
 * JSON Schema for OpenAI strict structured outputs (`strict: true`) when parsing
 * free-text client replies against numbered follow-up questions.
 * Every property is required and `additionalProperties` is false at every object level.
 */
export const REPLY_SCHEMA = {
  type: "object",
  properties: {
    proposals: {
      type: "array",
      items: {
        type: "object",
        properties: {
          questionNumber: {
            type: "integer",
          },
          option: {
            type: "string",
          },
          value: {
            type: "string",
          },
          quote: {
            type: "string",
          },
        },
        required: ["questionNumber", "option", "value", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["proposals"],
  additionalProperties: false,
} as const;

export const REPLY_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "reply_proposals",
    strict: true,
    schema: REPLY_SCHEMA,
  },
} as const;
