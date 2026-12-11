import { BAKERY_REQUEST } from "../examples";
import { parseAnalyseResponse, type AiInput } from "../pipeline";

export const DEMO_LIVE_TIMEOUT_MS = 8_000;
export const DEMO_RECORDED_FALLBACK_LABEL =
  "Recorded response - used because the live call was slow";

/**
 * Recorded real-model (`gpt-6-luna`) `/api/analyse` payload for `BAKERY_REQUEST`
 * from `eval/live-trace.md`, used ONLY as an offline/slow-network safety
 * fallback during the guided bakery demo tour.
 */
export const BAKERY_RECORDED_RAW_RESPONSE = {
  ok: true,
  points: [
    {
      decision: "deliverable",
      value: "website",
      suggested_label: "confirmed",
      quotes: ["I need a website for my bakery"],
    },
    {
      decision: "design_style",
      value: "modern and simple",
      suggested_label: "confirmed",
      quotes: ["something modern and simple"],
    },
    {
      decision: "features",
      value: "menu",
      suggested_label: "confirmed",
      quotes: ["Should have our menu"],
    },
    {
      decision: "features",
      value: "order cakes",
      suggested_label: "confirmed",
      quotes: ["a way for people to order cakes"],
    },
    {
      decision: "features",
      value: "blog",
      suggested_label: "unclear",
      quotes: ["Maybe a blog later."],
    },
    {
      decision: "features",
      value: "mobile app",
      suggested_label: "confirmed",
      quotes: ["No need for a mobile app."],
    },
    {
      decision: "deadline",
      value: "15 Jan",
      suggested_label: "confirmed",
      quotes: ["Can you finish before our launch on 15 Jan?"],
    },
    {
      decision: "budget",
      value: "flexible",
      suggested_label: "unclear",
      quotes: ["Budget is flexible."],
    },
  ],
} as const;

/**
 * Returns the parsed recorded bakery AI response ONLY when `requestText` matches
 * `BAKERY_REQUEST`. Returns `null` for any other input so user messages never
 * receive canned demo output.
 */
export function getRecordedBakeryAiInput(requestText: string): AiInput | null {
  if (requestText !== BAKERY_REQUEST) {
    return null;
  }
  return parseAnalyseResponse(BAKERY_RECORDED_RAW_RESPONSE);
}
