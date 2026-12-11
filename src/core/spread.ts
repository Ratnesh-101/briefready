/**
 * Scope Spread (Improvement 3): min-max effort and cost estimate for the freelancer.
 *
 * IMPORTANT: Spread figures (days and money) are "your estimate" for internal
 * planning and question prioritisation. They must NEVER go into client messages.
 */

export type RatePreset = {
  name: string;
  setupDays: number;
  perPageDays: number;
  contentPerPageDays: number;
  orders: { whatsapp: number; form: number; payment: number };
  hostingSetupDays: number;
  dayRate?: number;
};

/**
 * Editable default presets for different experience/pricing tiers.
 * Users should feel free to adjust any of these numbers to match their own pace and rates.
 */
export const PRESETS: Record<"student" | "mid" | "studio", RatePreset> = {
  // Editable default: lower daily rate, slower per-page pace
  student: {
    name: "Student (editable default)",
    setupDays: 1,
    perPageDays: 1,
    contentPerPageDays: 0.35,
    orders: { whatsapp: 0.5, form: 0.75, payment: 5 },
    hostingSetupDays: 0.5,
    dayRate: 1500,
  },
  // Editable default: mid-level freelancer preset
  mid: {
    name: "Mid (editable default)",
    setupDays: 0.75,
    perPageDays: 0.75,
    contentPerPageDays: 0.25,
    orders: { whatsapp: 0.25, form: 0.5, payment: 4 },
    hostingSetupDays: 0.25,
    dayRate: 4000,
  },
  // Editable default: higher daily rate, slightly faster build pace
  studio: {
    name: "Studio (editable default)",
    setupDays: 1,
    perPageDays: 0.6,
    contentPerPageDays: 0.25,
    orders: { whatsapp: 0.25, form: 0.5, payment: 3.5 },
    hostingSetupDays: 0.25,
    dayRate: 8000,
  },
};

export type SpreadInput = {
  pages: number | "1-2" | "3-5" | "6-8" | "more" | null;
  orders: "whatsapp" | "form" | "payment" | "none" | null;
  contentBy: "you" | "me" | "mix" | null;
  hosting: "have" | "setup" | null;
}; // null = still open

export type Spread = {
  minDays: number;
  maxDays: number;
  openEnded: boolean;
  minMoney?: number;
  maxMoney?: number;
};

export type SpreadDecision =
  | "pages"
  | "features"
  | "content_provider"
  | "hosting_domain"
  | "budget"
  | "revisions";

/**
 * Decisions that should always remain in the follow-up list even when their
 * spread reduction is 0 (e.g. budget and revisions have no numeric spread impact).
 */
export const ALWAYS_ASK = ["budget", "revisions", "hosting_domain"] as const;

const MAX_PAGES_CAP = 8;

function resolvePagesRange(pages: SpreadInput["pages"]): {
  minPages: number;
  maxPages: number;
  openEnded: boolean;
} {
  if (pages === null) {
    return { minPages: 1, maxPages: MAX_PAGES_CAP, openEnded: true };
  }
  if (typeof pages === "number") {
    if (!Number.isFinite(pages) || pages < 1) {
      return { minPages: 1, maxPages: MAX_PAGES_CAP, openEnded: true };
    }
    // Clamp numeric counts above MAX_PAGES_CAP to the same 8-page cap used for
    // open (`null`) and `"more"` (9+) briefs so spread width remains monotonic.
    if (pages > MAX_PAGES_CAP) {
      return { minPages: MAX_PAGES_CAP, maxPages: MAX_PAGES_CAP, openEnded: true };
    }
    return { minPages: pages, maxPages: pages, openEnded: false };
  }
  switch (pages) {
    case "1-2":
      return { minPages: 1, maxPages: 2, openEnded: false };
    case "3-5":
      return { minPages: 3, maxPages: 5, openEnded: false };
    case "6-8":
      return { minPages: 6, maxPages: 8, openEnded: false };
    case "more":
      // "more" represents 9+ pages, capped at 8 for the maximum with openEnded = true ("8+").
      // minPages is also capped at 8 so minDays never exceeds maxDays.
      return { minPages: MAX_PAGES_CAP, maxPages: MAX_PAGES_CAP, openEnded: true };
  }
}

function resolveOrdersRange(
  orders: SpreadInput["orders"],
  preset: RatePreset,
): { minOrders: number; maxOrders: number } {
  if (orders === null) {
    // Ordering was requested, so even while the method is still open it costs
    // at least the cheapest real option (the WhatsApp button) rather than 0.
    // Use orders: "none" when the request does not ask for ordering at all.
    return {
      minOrders: Math.min(
        preset.orders.whatsapp,
        preset.orders.form,
        preset.orders.payment,
      ),
      maxOrders: Math.max(
        preset.orders.whatsapp,
        preset.orders.form,
        preset.orders.payment,
      ),
    };
  }
  if (orders === "none") {
    return { minOrders: 0, maxOrders: 0 };
  }
  const days = preset.orders[orders];
  return { minOrders: days, maxOrders: days };
}

function resolveContentMultiplier(contentBy: SpreadInput["contentBy"]): {
  minFactor: number;
  maxFactor: number;
} {
  if (contentBy === null) {
    return { minFactor: 0, maxFactor: 1 };
  }
  switch (contentBy) {
    case "you":
      return { minFactor: 0, maxFactor: 0 };
    case "mix":
      return { minFactor: 0.5, maxFactor: 0.5 };
    case "me":
      return { minFactor: 1, maxFactor: 1 };
  }
}

function resolveHostingRange(
  hosting: SpreadInput["hosting"],
  preset: RatePreset,
): { minHosting: number; maxHosting: number } {
  if (hosting === null) {
    return { minHosting: 0, maxHosting: preset.hostingSetupDays };
  }
  if (hosting === "have") {
    return { minHosting: 0, maxHosting: 0 };
  }
  return {
    minHosting: preset.hostingSetupDays,
    maxHosting: preset.hostingSetupDays,
  };
}

/**
 * Estimates the minimum and maximum days (and money when `preset.dayRate` is set)
 * for a website brief given what is still open (`null`).
 *
 * Reminder: spread figures are "your estimate" and must NEVER go into client messages.
 */
export function estimateSpread(
  input: SpreadInput,
  preset: RatePreset,
): Spread {
  const { minPages, maxPages, openEnded } = resolvePagesRange(input.pages);
  const { minOrders, maxOrders } = resolveOrdersRange(input.orders, preset);
  const { minFactor, maxFactor } = resolveContentMultiplier(input.contentBy);
  const { minHosting, maxHosting } = resolveHostingRange(input.hosting, preset);

  const minDays =
    preset.setupDays +
    minPages * preset.perPageDays +
    minOrders +
    minPages * preset.contentPerPageDays * minFactor +
    minHosting;

  const maxDays =
    preset.setupDays +
    maxPages * preset.perPageDays +
    maxOrders +
    maxPages * preset.contentPerPageDays * maxFactor +
    maxHosting;

  if (preset.dayRate !== undefined) {
    return {
      minDays,
      maxDays,
      openEnded,
      minMoney: minDays * preset.dayRate,
      maxMoney: maxDays * preset.dayRate,
    };
  }

  return { minDays, maxDays, openEnded };
}

const PAGE_BAND_ANSWERS: readonly SpreadInput["pages"][] = [
  "1-2",
  "3-5",
  "6-8",
  "more",
];
const ORDER_ANSWERS: readonly SpreadInput["orders"][] = [
  "whatsapp",
  "form",
  "payment",
  "none",
];
const CONTENT_ANSWERS: readonly SpreadInput["contentBy"][] = [
  "you",
  "me",
  "mix",
];
const HOSTING_ANSWERS: readonly SpreadInput["hosting"][] = ["have", "setup"];

function spreadWidth(spread: Spread): number {
  return spread.maxDays - spread.minDays;
}

/**
 * Computes how much of the current spread (`maxDays - minDays`) is guaranteed to be
 * removed if ONLY `decision` is answered, using the worst-case (largest) remaining spread
 * across all possible answers.
 *
 * `budget` and `revisions` return 0; callers should keep `ALWAYS_ASK` decisions separately.
 */
export function spreadRemovedByQuestion(
  input: SpreadInput,
  preset: RatePreset,
  decision: SpreadDecision,
): number {
  if (decision === "budget" || decision === "revisions") {
    return 0;
  }

  const currentWidth = spreadWidth(estimateSpread(input, preset));
  let candidates: SpreadInput[];

  switch (decision) {
    case "pages":
      if (input.pages !== null) {
        return 0;
      }
      candidates = PAGE_BAND_ANSWERS.map((pages) => ({ ...input, pages }));
      break;
    case "features":
      if (input.orders !== null) {
        return 0;
      }
      candidates = ORDER_ANSWERS.map((orders) => ({ ...input, orders }));
      break;
    case "content_provider":
      if (input.contentBy !== null) {
        return 0;
      }
      candidates = CONTENT_ANSWERS.map((contentBy) => ({
        ...input,
        contentBy,
      }));
      break;
    case "hosting_domain":
      if (input.hosting !== null) {
        return 0;
      }
      candidates = HOSTING_ANSWERS.map((hosting) => ({ ...input, hosting }));
      break;
  }

  const worstCaseWidth = Math.max(
    ...candidates.map((next) => spreadWidth(estimateSpread(next, preset))),
  );
  return Math.max(0, currentWidth - worstCaseWidth);
}

const DEFAULT_DECISIONS: readonly SpreadDecision[] = [
  "pages",
  "features",
  "content_provider",
  "budget",
  "revisions",
  "hosting_domain",
];

/**
 * Reorders decisions by how much spread they remove (highest first), keeping the
 * original priority on ties and always keeping `ALWAYS_ASK` decisions included.
 */
export function rankQuestionsBySpread(
  input: SpreadInput,
  preset: RatePreset,
  decisions: readonly SpreadDecision[] = DEFAULT_DECISIONS,
): SpreadDecision[] {
  const uniqueDecisions: SpreadDecision[] = [];
  const seen = new Set<SpreadDecision>();

  for (const decision of decisions) {
    if (!seen.has(decision)) {
      seen.add(decision);
      uniqueDecisions.push(decision);
    }
  }

  // Ensure ALWAYS_ASK decisions are always included even if omitted by the caller.
  for (const required of ALWAYS_ASK) {
    if (!seen.has(required)) {
      seen.add(required);
      uniqueDecisions.push(required);
    }
  }

  return uniqueDecisions
    .map((decision, index) => ({
      decision,
      index,
      removed: spreadRemovedByQuestion(input, preset, decision),
    }))
    .sort((a, b) => {
      if (b.removed !== a.removed) {
        return b.removed - a.removed;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.decision);
}

/**
 * Flags when the client's budget band maximum is below the freelancer's minimum estimate.
 * Remember: this flag and the underlying spread are "your estimate" only — never send to clients.
 */
export function budgetFlag(
  clientBudgetMaxRupees: number | null,
  spread: Spread,
): "below_estimate" | null {
  if (
    clientBudgetMaxRupees === null ||
    !Number.isFinite(clientBudgetMaxRupees) ||
    clientBudgetMaxRupees <= 0 ||
    spread.minMoney === undefined ||
    !Number.isFinite(spread.minMoney)
  ) {
    return null;
  }
  return clientBudgetMaxRupees < spread.minMoney ? "below_estimate" : null;
}
