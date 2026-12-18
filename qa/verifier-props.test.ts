import { describe, expect, it } from "vitest";
import { findInOriginal, normalise } from "../src/core/normalise";
import { findDates, findVagueTerms, splitClauses } from "../src/core/rules";
import {
  valueInSpans,
  verify,
  type AiPoint,
  type Decision,
} from "../src/core/verifier";

// Seeded PRNG (Mulberry32) — deterministic, zero dependencies.
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

const SAMPLE_CLAUSES = [
  "I need a 4 page bakery website",
  "with an online menu",
  "and a contact form",
  "budget is 20000",
  "deliver by 15 Jan",
  "maybe a blog later",
  "no need for a mobile app",
  "2 rounds of revisions",
  "hosting and domain already bought",
  "something modern and simple",
  "online payment nahi chahiye",
  "deliver no later than Friday",
  "four pages for our clinic",
  "twenty products in catalog",
  "budget is flexible",
];

const SAMPLE_VALUES = [
  "bakery website",
  "4",
  "20",
  "online menu",
  "contact form",
  "20000",
  "15 Jan",
  "blog",
  "mobile app",
  "modern and simple",
  "admin dashboard",
  "50000",
  "Friday",
  "flexible",
  "twenty",
  "2",
  "a",
  "",
];

const DECISIONS: Decision[] = [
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
  "other",
];

describe("verifier & normalise property-style tests (seeded PRNG)", () => {
  it("invariant: Confirmed points always have non-empty spans in the request and value supported by quote", () => {
    const rng = createRng(20261210);

    for (let trial = 0; trial < 200; trial += 1) {
      const clauseCount = 1 + Math.floor(rng() * 5);
      const parts: string[] = [];
      for (let i = 0; i < clauseCount; i += 1) {
        parts.push(pick(rng, SAMPLE_CLAUSES));
      }
      const sep = pick(rng, [". ", ", ", "; ", "\n", " but "]);
      const request = parts.join(sep);

      const pointCount = Math.floor(rng() * 8);
      const aiPoints: AiPoint[] = [];
      for (let i = 0; i < pointCount; i += 1) {
        const decision = pick(rng, DECISIONS);
        const value = pick(rng, SAMPLE_VALUES);
        const suggested_label = rng() < 0.7 ? "confirmed" : "unclear";
        const quoteMode = rng();
        let quotes: string[] = [];
        if (quoteMode < 0.2) {
          quotes = [];
        } else if (quoteMode < 0.5) {
          quotes = [pick(rng, SAMPLE_CLAUSES)];
        } else if (quoteMode < 0.8) {
          const sliceSource = pick(rng, parts);
          const words = sliceSource.split(" ");
          const s = Math.floor(rng() * words.length);
          const e = Math.min(words.length, s + 1 + Math.floor(rng() * 3));
          quotes = [words.slice(s, e).join(" ")];
        } else {
          quotes = ["hallucinated quote not present in request"];
        }

        aiPoints.push({ decision, value, suggested_label, quotes });
      }

      const result = verify(request, aiPoints);

      for (const point of result.points) {
        if (point.label === "confirmed") {
          expect(point.spans.length).toBeGreaterThan(0);
          for (const span of point.spans) {
            expect(span.start).toBeGreaterThanOrEqual(0);
            expect(span.end).toBeGreaterThan(span.start);
            expect(span.end).toBeLessThanOrEqual(request.length);
            expect(request.slice(span.start, span.end).length).toBeGreaterThan(
              0,
            );
          }

          expect(
            point.spans.some((span) =>
              valueInSpans(
                point.value,
                request.slice(span.start, span.end),
                point.decision,
              ),
            ),
            `Confirmed value ${JSON.stringify(point.value)} in ${point.decision} needs support in one quote span; request=${JSON.stringify(request)}; spans=${JSON.stringify(point.spans.map((span) => request.slice(span.start, span.end)))}; subLabel=${point.subLabel}`,
          ).toBe(true);
        }
      }
    }
  });

  it("invariant: no Confirmed point ever exists without a span in the request (adversarial quotes)", () => {
    const requests = [
      "",
      "   ",
      "Hello!",
      "Need a 4 page website.",
      "Budget 10000.",
    ];
    const adversarialQuotes: string[][] = [
      [],
      [""],
      ["   "],
      ["not in request"],
      ["---"],
      ["😀"],
    ];

    for (const req of requests) {
      for (const quotes of adversarialQuotes) {
        for (const decision of DECISIONS) {
          const res = verify(req, [
            {
              decision,
              value: "4",
              suggested_label: "confirmed",
              quotes,
            },
          ]);
          const confirmed = res.points.filter((p) => p.label === "confirmed");
          for (const p of confirmed) {
            expect(p.spans.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("never throws on random garbage, emoji, very long strings, RTL, or zero-width characters", () => {
    const rng = createRng(99887766);
    const alphabet =
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \n\t.,;!?-'\"₹$()[]{}<>/@#%^&*";
    const exoticFragments = [
      "🔥🚀🙏🏽👨‍👩‍👧‍👦",
      "مرحبا بكم في موقعنا الإلكتروني",
      "שלום עולם אתר אינטרנט",
      "\u200B\u200C\u200D\uFEFF",
      "\u202Ereversed-bidi\u202C",
      "e\u0301\u0302\u0303",
      "\uD83D\uDE00",
      "<<<REQUEST>>>",
    ];

    const inputs: string[] = [
      "",
      "\u200B\u200C\u200D\uFEFF",
      "😀".repeat(2000),
      "אבגדהוזחטיךכלםמןנסעףפץצקרשת \u200F website 15 Jan \u200E",
      "Need a website. ".repeat(1500), // >20,000 chars
    ];

    for (let i = 0; i < 60; i += 1) {
      const len = Math.floor(rng() * 300);
      let s = "";
      for (let j = 0; j < len; j += 1) {
        if (rng() < 0.15) {
          s += pick(rng, exoticFragments);
        } else {
          s += alphabet[Math.floor(rng() * alphabet.length)];
        }
      }
      inputs.push(s);
    }

    for (const req of inputs) {
      expect(() => normalise(req)).not.toThrow();
      expect(() => splitClauses(req)).not.toThrow();
      expect(() => findVagueTerms(req)).not.toThrow();
      expect(() => findDates(req)).not.toThrow();
      expect(() => findInOriginal(req, req.slice(0, 15))).not.toThrow();
      expect(() =>
        verify(req, [
          {
            decision: "deliverable",
            value: "website",
            suggested_label: "confirmed",
            quotes: [req.slice(0, 20)],
          },
          {
            decision: "deadline",
            value: "15 Jan",
            suggested_label: "confirmed",
            quotes: ["15 Jan"],
          },
        ]),
      ).not.toThrow();
    }
  }, 20_000);

  it("findInOriginal offsets slice a non-empty string on generated phrases without partial-expansion queries", () => {
    const rng = createRng(13579);
    const corpus = [
      "Hi!   Need\t4   pages\u2014modern\u2018design\u2019 & \u201Cmenu\u201D for 15 Jan.",
      "We want   four   simple landing pages and twenty products.",
      "Budget is 25,000   and no mobile app needed.",
    ];

    for (let i = 0; i < 150; i += 1) {
      const req = pick(rng, corpus);
      const words = req.split(/\s+/).filter(Boolean);
      const startW = Math.floor(rng() * words.length);
      const endW = Math.min(words.length, startW + 1 + Math.floor(rng() * 4));
      const phrase = words.slice(startW, endW).join(" ");

      const hit = findInOriginal(req, phrase);
      if (hit !== null) {
        expect(hit.span.start).toBeGreaterThanOrEqual(0);
        expect(hit.span.end).toBeGreaterThan(hit.span.start);
        expect(hit.span.end).toBeLessThanOrEqual(req.length);
        const sliced = req.slice(hit.span.start, hit.span.end);
        expect(sliced.length).toBeGreaterThan(0);
      }
    }
  });

  it(
    "findInOriginal returns non-empty span extending to whole token when matching first digit of expanded number word ('2' in 'twenty')",
    () => {
      const req = "twenty pages";
      const hit = findInOriginal(req, "2");
      if (hit !== null) {
        expect(hit.span.end).toBeGreaterThan(hit.span.start);
        expect(req.slice(hit.span.start, hit.span.end).length).toBeGreaterThan(
          0,
        );
      }
    },
  );

  it(
    "findInOriginal returns non-empty span when matching expanded Unicode lowercase char ('i' in 'İstanbul')",
    () => {
      const req = "İstanbul bakery";
      const hit = findInOriginal(req, "i");
      if (hit !== null) {
        expect(hit.span.end).toBeGreaterThan(hit.span.start);
        expect(req.slice(hit.span.start, hit.span.end).length).toBeGreaterThan(
          0,
        );
      }
    },
  );
});
