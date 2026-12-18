import { afterEach, describe, expect, it, vi } from "vitest";
import { callOpenAI } from "./openai.js";
import { ANALYSE_SCHEMA, DECISION_TYPES, SUGGESTED_LABELS } from "./schema.js";

const TEST_API_KEY = "sk-test-regression-key";

function makeOpenAIResponse(content: unknown): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content:
              typeof content === "string" ? content : JSON.stringify(content),
          },
        },
      ],
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("openai & schema regressions (API #7 [MED])", () => {
  it("preserves OpenAI strict JSON schema contract", () => {
    expect(ANALYSE_SCHEMA.additionalProperties).toBe(false);
    expect(ANALYSE_SCHEMA.required).toEqual(["points"]);

    const itemSchema = ANALYSE_SCHEMA.properties.points.items;
    expect(itemSchema.additionalProperties).toBe(false);
    expect(itemSchema.required).toEqual(Object.keys(itemSchema.properties));
    expect(itemSchema.properties.decision.enum).toEqual([...DECISION_TYPES]);
    expect(itemSchema.properties.suggested_label.enum).toEqual([
      ...SUGGESTED_LABELS,
    ]);
  });

  it("accepts all valid DECISION_TYPES and rejects unknown or blank-quote points", async () => {
    const validPoints = DECISION_TYPES.map((decision) => ({
      decision,
      value: `${decision} val`,
      suggested_label: "confirmed",
      quotes: [`quote for ${decision}`],
      note: "",
    }));

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeOpenAIResponse({
        points: [
          ...validPoints,
          {
            decision: "not_a_real_decision",
            value: "ignored",
            suggested_label: "confirmed",
            quotes: ["ignored"],
            note: "",
          },
          {
            decision: "features",
            value: "empty string quote",
            suggested_label: "confirmed",
            quotes: [""],
            note: "",
          },
          {
            decision: "features",
            value: "whitespace only quotes",
            suggested_label: "confirmed",
            quotes: ["   ", "\t\n"],
            note: "",
          },
          {
            decision: "features",
            value: "mixed blank and real quote",
            suggested_label: "confirmed",
            quotes: ["   ", "real quote", ""],
            note: "",
          },
        ],
      }),
    );

    const result = await callOpenAI(
      "test request",
      { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.points).toHaveLength(DECISION_TYPES.length + 1);
      expect(result.points.at(-1)).toEqual({
        decision: "features",
        value: "mixed blank and real quote",
        suggested_label: "confirmed",
        quotes: ["real quote"],
        note: "",
      });
    }
  });

  it("passes valid temperatures in [0, 2] (normalizing -0 to 0) and omits invalid ones", async () => {
    for (const [raw, expected] of [
      ["0", 0],
      ["-0", 0],
      ["2", 2],
      ["0.7", 0.7],
    ] as const) {
      vi.stubEnv("OPENAI_TEMPERATURE", raw);
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(makeOpenAIResponse({ points: [] }));

      await callOpenAI(
        "Need a website",
        { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
        fetchMock,
      );

      const sentBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as Record<string, unknown>;
      expect(sentBody.temperature).toBe(expected);
      expect(Object.is(sentBody.temperature, -0)).toBe(false);
    }

    for (const raw of ["-0.1", "2.1", "NaN", "Infinity", "abc"]) {
      vi.stubEnv("OPENAI_TEMPERATURE", raw);
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(makeOpenAIResponse({ points: [] }));

      await callOpenAI(
        "Need a website",
        { apiKey: TEST_API_KEY, model: "gpt-4o-mini" },
        fetchMock,
      );

      const sentBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body),
      ) as Record<string, unknown>;
      expect(sentBody).not.toHaveProperty("temperature");
    }
  });

  it("sets reasoning_effort to none when custom temperature is used with GPT-6 Luna", async () => {
    vi.stubEnv("OPENAI_TEMPERATURE", "0");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeOpenAIResponse({ points: [] }));

    await callOpenAI(
      "Need a website",
      { apiKey: TEST_API_KEY, model: "gpt-6-luna" },
      fetchMock,
    );

    const sentBody = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body),
    ) as Record<string, unknown>;
    expect(sentBody.temperature).toBe(0);
    expect(sentBody.reasoning_effort).toBe("none");
  });
});
