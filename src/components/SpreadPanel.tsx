import { useEffect, useId, useState } from "react";
import {
  estimateSpread,
  PRESETS,
  type RatePreset,
  type Spread,
} from "../core/spread";

export type SpreadMode = "off" | "student" | "mid" | "studio" | "custom";

type SpreadPanelProps = {
  mode: SpreadMode;
  rates: RatePreset;
  spread: Spread | null;
  clientBudgetMax: number | null;
  budgetWarning: "below_estimate" | null;
  onSelectPreset: (mode: SpreadMode) => void;
  onChangeRates: (rates: RatePreset) => void;
};

type RateFieldKey =
  | "setupDays"
  | "perPageDays"
  | "contentPerPageDays"
  | "orderWhatsapp"
  | "orderForm"
  | "orderPayment"
  | "hostingSetupDays"
  | "dayRate";

function formatDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatRupees(value: number): string {
  return Math.round(value).toLocaleString("en-IN");
}

function getNumericFieldValue(rates: RatePreset, key: RateFieldKey): string {
  switch (key) {
    case "setupDays":
      return String(rates.setupDays);
    case "perPageDays":
      return String(rates.perPageDays);
    case "contentPerPageDays":
      return String(rates.contentPerPageDays);
    case "orderWhatsapp":
      return String(rates.orders.whatsapp);
    case "orderForm":
      return String(rates.orders.form);
    case "orderPayment":
      return String(rates.orders.payment);
    case "hostingSetupDays":
      return String(rates.hostingSetupDays);
    case "dayRate":
      return rates.dayRate !== undefined ? String(rates.dayRate) : "";
  }
}

function withUpdatedField(
  rates: RatePreset,
  key: RateFieldKey,
  rawValue: string,
): RatePreset {
  const trimmed = rawValue.trim();
  const parsed = Number.parseFloat(trimmed);
  const safePositive =
    trimmed !== "" && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

  switch (key) {
    case "setupDays":
      return { ...rates, setupDays: safePositive };
    case "perPageDays":
      return { ...rates, perPageDays: safePositive };
    case "contentPerPageDays":
      return { ...rates, contentPerPageDays: safePositive };
    case "orderWhatsapp":
      return {
        ...rates,
        orders: { ...rates.orders, whatsapp: safePositive },
      };
    case "orderForm":
      return {
        ...rates,
        orders: { ...rates.orders, form: safePositive },
      };
    case "orderPayment":
      return {
        ...rates,
        orders: { ...rates.orders, payment: safePositive },
      };
    case "hostingSetupDays":
      return { ...rates, hostingSetupDays: safePositive };
    case "dayRate": {
      if (trimmed === "") {
        const { dayRate: _omitted, ...rest } = rates;
        return rest;
      }
      if (Number.isFinite(parsed) && parsed >= 0) {
        return { ...rates, dayRate: parsed };
      }
      return rates;
    }
  }
}

const RATE_FIELDS: {
  key: RateFieldKey;
  id: string;
  label: string;
  placeholder?: string;
}[] = [
  { key: "setupDays", id: "spread-setup-days", label: "Setup (days)" },
  { key: "perPageDays", id: "spread-per-page-days", label: "Per page (days)" },
  {
    key: "contentPerPageDays",
    id: "spread-content-days",
    label: "Content per page (days)",
  },
  {
    key: "orderWhatsapp",
    id: "spread-order-whatsapp",
    label: "Order: WhatsApp (days)",
  },
  { key: "orderForm", id: "spread-order-form", label: "Order: Form (days)" },
  {
    key: "orderPayment",
    id: "spread-order-payment",
    label: "Order: Payment (days)",
  },
  {
    key: "hostingSetupDays",
    id: "spread-hosting-days",
    label: "Hosting setup (days)",
  },
  {
    key: "dayRate",
    id: "spread-day-rate",
    label: "Day rate (₹, optional)",
    placeholder: "Days only if blank",
  },
];

const RULER_TICKS = Array.from({ length: 21 }, (_, idx) => idx * 5);

export function SpreadPanel({
  mode,
  rates,
  spread,
  clientBudgetMax,
  budgetWarning,
  onSelectPreset,
  onChangeRates,
}: SpreadPanelProps) {
  const presetGroupId = useId();
  const [drafts, setDrafts] = useState<Partial<Record<RateFieldKey, string>>>(
    {},
  );

  // Clear temporary text drafts whenever the user switches presets or resets.
  useEffect(() => {
    setDrafts({});
  }, [mode]);

  const isExpanded = mode !== "off";

  const maxPossibleDays = estimateSpread(
    { pages: null, orders: null, contentBy: null, hosting: null },
    rates,
  ).maxDays;
  const scaleMax = spread
    ? Math.max(maxPossibleDays, spread.maxDays, 1)
    : Math.max(maxPossibleDays, 1);

  const barLeftPct = spread ? (spread.minDays / scaleMax) * 100 : 0;
  const barWidthPct = spread
    ? Math.max(3, ((spread.maxDays - spread.minDays) / scaleMax) * 100)
    : 0;
  const plusSuffix = spread?.openEnded ? "+" : "";

  const clampedLeftPct = Math.max(0, Math.min(97, barLeftPct));
  const clampedWidthPct = Math.min(100 - clampedLeftPct, barWidthPct);
  const clampedRightPct = clampedLeftPct + clampedWidthPct;

  const hasMoney =
    spread !== null &&
    spread.minMoney !== undefined &&
    spread.maxMoney !== undefined;
  const lowEndFigure = spread
    ? hasMoney
      ? `₹${formatRupees(spread.minMoney!)}`
      : `${formatDays(spread.minDays)}d`
    : "";
  const highEndFigure = spread
    ? hasMoney
      ? `₹${formatRupees(spread.maxMoney!)}${plusSuffix}`
      : `${formatDays(spread.maxDays)}${plusSuffix}d`
    : "";
  const scaleMaxRupees =
    rates.dayRate !== undefined ? scaleMax * rates.dayRate : null;
  const rulerZeroLabel = scaleMaxRupees !== null ? "₹0" : "0d";
  const rulerMidLabel =
    scaleMaxRupees !== null
      ? `₹${formatRupees(scaleMaxRupees / 2)}`
      : `${formatDays(scaleMax / 2)}d`;
  const rulerMaxLabel =
    scaleMaxRupees !== null
      ? `₹${formatRupees(scaleMaxRupees)}${plusSuffix}`
      : `${formatDays(scaleMax)}${plusSuffix}d`;

  function handleFieldChange(key: RateFieldKey, rawValue: string) {
    setDrafts((prev) => ({ ...prev, [key]: rawValue }));
    onChangeRates(withUpdatedField(rates, key, rawValue));
  }

  function handleFieldBlur(key: RateFieldKey) {
    setDrafts((prev) => {
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  return (
    <section
      className="card spread-card"
      aria-labelledby="spread-heading"
    >
      <div className="spread-header">
        <div className="spread-title-block">
          <h2 id="spread-heading" className="spread-heading">
            Scope spread (your estimate)
          </h2>
          <p className="spread-private-note">
            <svg
              className="spread-lock-icon"
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="3" y="7" width="10" height="7" rx="1" />
              <path d="M5 7V5a3 3 0 0 1 6 0v2" />
            </svg>
            <span>Private: never sent to the client.</span>
          </p>
        </div>

        <div
          className="spread-presets"
          role="radiogroup"
          aria-label="Scope spread preset"
        >
          {(
            [
              { id: "off", label: "Off" },
              {
                id: "student",
                label: "Student",
                title: PRESETS.student.name,
              },
              {
                id: "mid",
                label: "Mid-level",
                title: PRESETS.mid.name,
              },
              {
                id: "studio",
                label: "Studio",
                title: PRESETS.studio.name,
              },
              { id: "custom", label: "Custom rates" },
            ] as const
          ).map((option) => {
            const active = mode === option.id;
            const inputId = `${presetGroupId}-${option.id}`;
            return (
              <label
                key={option.id}
                htmlFor={inputId}
                className={`spread-preset-option${active ? " spread-preset-option-active" : ""}`}
                title={"title" in option ? option.title : undefined}
              >
                <input
                  id={inputId}
                  type="radio"
                  name={`spread-preset-${presetGroupId}`}
                  value={option.id}
                  checked={active}
                  className="spread-preset-input"
                  onChange={() => onSelectPreset(option.id)}
                />
                <span className="spread-preset-tick" aria-hidden="true">
                  {active && (
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 12 12"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M2.25 6.25 4.75 8.75 9.75 3.25" />
                    </svg>
                  )}
                </span>
                <span className="spread-preset-label">{option.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {isExpanded && (
        <div className="spread-body">
          <div className="spread-meter-box" aria-live="polite">
            {spread === null ? (
              <p className="muted-note">
                Analyse a client request above to calculate your estimate.
              </p>
            ) : (
              <>
                <div className="spread-figures">
                  <div className="spread-figure">
                    <span className="spread-figure-label">
                      Effort (your estimate)
                    </span>
                    <strong className="spread-figure-value">
                      {formatDays(spread.minDays)}–{formatDays(spread.maxDays)}
                      {plusSuffix} days
                    </strong>
                  </div>

                  {spread.minMoney !== undefined &&
                    spread.maxMoney !== undefined && (
                      <div className="spread-figure">
                        <span className="spread-figure-label">
                          Fee (your estimate)
                        </span>
                        <strong className="spread-figure-value">
                          ₹{formatRupees(spread.minMoney)}–₹
                          {formatRupees(spread.maxMoney)}
                          {plusSuffix}
                        </strong>
                      </div>
                    )}
                </div>

                <div className="spread-bar-section">
                  <div className="spread-bracket-figures" aria-hidden="true">
                    <span
                      className="spread-bracket-spacer"
                      style={{ flex: `${clampedLeftPct} 1 0%` }}
                    />
                    <span className="spread-end-figure">{lowEndFigure}</span>
                    <span
                      className="spread-bracket-spacer spread-bracket-spacer-mid"
                      style={{ flex: `${clampedWidthPct} 1 0%` }}
                    />
                    <span className="spread-end-figure">{highEndFigure}</span>
                    <span
                      className="spread-bracket-spacer"
                      style={{
                        flex: `${Math.max(0, 100 - clampedRightPct)} 1 0%`,
                      }}
                    />
                  </div>

                  <div className="spread-bracket-row" aria-hidden="true">
                    <div
                      className="spread-bracket"
                      style={{
                        left: `${clampedLeftPct}%`,
                        width: `${clampedWidthPct}%`,
                      }}
                    />
                  </div>

                  <div className="spread-bar-track" aria-hidden="true">
                    <div
                      className="spread-bar-fill"
                      style={{
                        left: `${clampedLeftPct}%`,
                        width: `${clampedWidthPct}%`,
                      }}
                    />
                    <svg
                      className="spread-ruler-ticks"
                      viewBox="0 0 100 16"
                      preserveAspectRatio="none"
                    >
                      <line
                        x1="0"
                        y1="15.5"
                        x2="100"
                        y2="15.5"
                        className="spread-ruler-axis"
                        vectorEffect="non-scaling-stroke"
                      />
                      {RULER_TICKS.map((pos) => {
                        const isMajor = pos % 25 === 0;
                        return (
                          <line
                            key={pos}
                            x1={pos}
                            y1={isMajor ? 2 : 8}
                            x2={pos}
                            y2="15.5"
                            className={
                              isMajor
                                ? "spread-ruler-tick-major"
                                : "spread-ruler-tick-minor"
                            }
                            vectorEffect="non-scaling-stroke"
                          />
                        );
                      })}
                    </svg>
                  </div>

                  <div className="spread-ruler-scale" aria-hidden="true">
                    <span>{rulerZeroLabel}</span>
                    <span>{rulerMidLabel}</span>
                    <span>{rulerMaxLabel}</span>
                  </div>

                  <div className="spread-bar-labels">
                    <span>
                      Min: {formatDays(spread.minDays)}d (your estimate)
                    </span>
                    <span>
                      Range width:{" "}
                      {formatDays(spread.maxDays - spread.minDays)}d
                      {spread.openEnded ? " (open-ended)" : ""}
                    </span>
                    <span>
                      Max: {formatDays(spread.maxDays)}
                      {plusSuffix}d (your estimate)
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {budgetWarning === "below_estimate" &&
            spread?.minMoney !== undefined &&
            clientBudgetMax !== null && (
              <p
                className="notice notice-warning spread-budget-warning"
                role="status"
              >
                Budget warning: Client budget ceiling (₹
                {formatRupees(clientBudgetMax)}) is below your estimate minimum
                (₹{formatRupees(spread.minMoney)}).
              </p>
            )}

          <div className="spread-rates-section">
            <h3 className="spread-rates-heading">
              Your rates (editable, your estimate)
            </h3>
            <div className="spread-rates-grid">
              {RATE_FIELDS.map((field) => {
                const value =
                  drafts[field.key] ?? getNumericFieldValue(rates, field.key);
                return (
                  <div key={field.key} className="spread-rate-field">
                    <label htmlFor={field.id} className="spread-rate-label">
                      {field.label}
                    </label>
                    <input
                      id={field.id}
                      type="number"
                      min={0}
                      step="any"
                      className="spread-rate-input"
                      value={value}
                      placeholder={field.placeholder}
                      onChange={(e) =>
                        handleFieldChange(field.key, e.target.value)
                      }
                      onBlur={() => handleFieldBlur(field.key)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
