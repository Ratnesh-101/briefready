import { useEffect, useId, useState } from "react";
import {
  estimateSpread,
  PRESETS,
  type RatePreset,
  type Spread,
} from "../core/spread";
import { AlertCircle, Lock } from "./icons";
import type { ProjectKind } from "../core/projectKind";
import { getProjectTemplate } from "../core/projectTemplates";

export type SpreadMode = "off" | "student" | "mid" | "studio" | "custom";

type SpreadPanelProps = {
  mode: SpreadMode;
  rates: RatePreset;
  spread: Spread | null;
  clientBudgetMax: number | null;
  budgetWarning: "below_estimate" | null;
  projectKind?: ProjectKind;
  onSelectPreset: (mode: SpreadMode) => void;
  onChangeRates: (rates: RatePreset) => void;
};

export type RateFieldKey =
  | "setupDays"
  | "perPageDays"
  | "contentPerPageDays"
  | "orderWhatsapp"
  | "orderForm"
  | "orderPayment"
  | "hostingSetupDays"
  | "dayRate";

/** Accepted range per field; out-of-range typing is clamped when the field loses focus. */
const RATE_BOUNDS: Record<RateFieldKey, { min: number; max: number }> = {
  setupDays: { min: 0, max: 365 },
  perPageDays: { min: 0, max: 365 },
  contentPerPageDays: { min: 0, max: 365 },
  orderWhatsapp: { min: 0, max: 365 },
  orderForm: { min: 0, max: 365 },
  orderPayment: { min: 0, max: 365 },
  hostingSetupDays: { min: 0, max: 365 },
  dayRate: { min: 0, max: 100000 },
};

function parseDraft(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isOutOfRange(key: RateFieldKey, raw: string): boolean {
  const parsed = parseDraft(raw);
  if (parsed === null) return false;
  const { min, max } = RATE_BOUNDS[key];
  return parsed < min || parsed > max;
}

export function clampDraft(key: RateFieldKey, raw: string): string | null {
  const parsed = parseDraft(raw);
  if (parsed === null) return null;
  const { min, max } = RATE_BOUNDS[key];
  return String(Math.min(max, Math.max(min, parsed)));
}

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

export function SpreadPanel({
  mode,
  rates,
  spread,
  clientBudgetMax,
  budgetWarning,
  projectKind = "website",
  onSelectPreset,
  onChangeRates,
}: SpreadPanelProps) {
  const presetGroupId = useId();
  const [drafts, setDrafts] = useState<Partial<Record<RateFieldKey, string>>>(
    {},
  );

  // Clear temporary text drafts whenever the user switches presets or resets,
  // but preserve active typing drafts on automatic preset -> custom transition.
  useEffect(() => {
    if (mode !== "custom") {
      setDrafts({});
    }
  }, [mode]);

  const template = getProjectTemplate(projectKind);
  const hasRates = template.estimateModel.hasRates;
  const isExpanded = !hasRates || mode !== "off";

  const maxPossibleDays = estimateSpread(
    { pages: null, orders: null, contentBy: null, hosting: null },
    rates,
    projectKind,
  ).maxDays;
  const scaleMax = spread
    ? Math.max(maxPossibleDays, spread.maxDays, 1)
    : Math.max(maxPossibleDays, 1);

  const barLeftPct = spread ? (spread.minDays / scaleMax) * 100 : 0;
  const barWidthPct = spread
    ? Math.max(4, ((spread.maxDays - spread.minDays) / scaleMax) * 100)
    : 0;
  const plusSuffix = spread?.openEnded ? "+" : "";

  const clampedLeftPct = Math.max(0, Math.min(96, barLeftPct));
  const clampedWidthPct = Math.min(100 - clampedLeftPct, barWidthPct);

  const hasMoney =
    hasRates &&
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

  function handleFieldChange(key: RateFieldKey, rawValue: string) {
    setDrafts((prev) => ({ ...prev, [key]: rawValue }));
    onChangeRates(withUpdatedField(rates, key, rawValue));
  }

  function handleFieldBlur(key: RateFieldKey) {
    const draft = drafts[key];
    if (draft !== undefined && isOutOfRange(key, draft)) {
      const clamped = clampDraft(key, draft);
      if (clamped !== null) {
        onChangeRates(withUpdatedField(rates, key, clamped));
      }
    }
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
            <Lock size={14} className="spread-lock-icon" />
            <span>Private: never sent to the client.</span>
          </p>
        </div>

        {hasRates && (
          <div
            className="segmented spread-presets"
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
                  className={`segmented-item spread-preset-option${active ? " spread-preset-option-active" : ""}`}
                  title={"title" in option ? option.title : undefined}
                >
                  <input
                    id={inputId}
                    type="radio"
                    name={`spread-preset-${presetGroupId}`}
                    value={option.id}
                    checked={active}
                    className="spread-preset-input"
                    onChange={() => {
                      setDrafts({});
                      onSelectPreset(option.id);
                    }}
                  />
                  <span className="spread-preset-label">{option.label}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {!hasRates && (
        <p className="callout spread-days-only-note" role="note">
          Days-only effort estimate for {template.label.toLowerCase()} projects. Rate tables and fee presets are available for websites only.
        </p>
      )}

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

                  {hasMoney &&
                    spread.minMoney !== undefined &&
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
                  <div className="spread-bar-ends">
                    <span className="spread-end-figure">
                      Min: {lowEndFigure}
                    </span>
                    <span className="spread-end-figure">
                      Max: {highEndFigure}
                    </span>
                  </div>

                  <div className="spread-bar-track" aria-hidden="true">
                    <div
                      className="spread-bar-fill"
                      style={{
                        left: `${clampedLeftPct}%`,
                        width: `${clampedWidthPct}%`,
                      }}
                    />
                  </div>

                  <div className="spread-bar-labels">
                    <span>
                      Min: {formatDays(spread.minDays)}d
                    </span>
                    <span>
                      Range width:{" "}
                      {formatDays(spread.maxDays - spread.minDays)}d
                      {spread.openEnded ? " (open-ended)" : ""}
                    </span>
                    <span>
                      Max: {formatDays(spread.maxDays)}
                      {plusSuffix}d
                    </span>
                  </div>
                </div>

                {spread.items && spread.items.length > 0 && (
                  <div className="spread-breakdown">
                    <h3 className="spread-breakdown-heading">
                      Effort breakdown (days)
                    </h3>
                    <ul className="spread-breakdown-list">
                      {spread.items.map((item) => (
                        <li key={item.label} className="spread-breakdown-item">
                          <span className="spread-breakdown-label">
                            {item.label}
                          </span>
                          <span className="spread-breakdown-days">
                            {item.minDays === item.maxDays
                              ? `${formatDays(item.minDays)}d`
                              : `${formatDays(item.minDays)}–${formatDays(item.maxDays)}d`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>

          {hasRates &&
            budgetWarning === "below_estimate" &&
            spread?.minMoney !== undefined &&
            clientBudgetMax !== null && (
              <div
                className="callout callout-warning spread-budget-warning"
                role="status"
              >
                <AlertCircle size={16} className="spread-warning-icon" />
                <span>
                  Budget warning: Client budget ceiling (₹
                  {formatRupees(clientBudgetMax)}) is below your estimate
                  minimum (₹{formatRupees(spread.minMoney)}).
                </span>
              </div>
            )}

          {hasRates && (
            <div className="spread-rates-section">
              <h3 className="spread-rates-heading">
                Your rates (editable, your estimate)
              </h3>
              <div className="spread-rates-grid">
                {RATE_FIELDS.map((field) => {
                  const draft = drafts[field.key];
                  const value =
                    draft ?? getNumericFieldValue(rates, field.key);
                  const bounds = RATE_BOUNDS[field.key];
                  const invalid = draft !== undefined && isOutOfRange(field.key, draft);
                  const errorId = `${field.id}-error`;
                  return (
                    <div key={field.key} className="spread-rate-field">
                      <label htmlFor={field.id} className="spread-rate-label">
                        {field.label}
                      </label>
                      <input
                        id={field.id}
                        type="number"
                        min={bounds.min}
                        max={bounds.max}
                        step="any"
                        className="input spread-rate-input"
                        value={value}
                        placeholder={field.placeholder}
                        aria-invalid={invalid ? true : undefined}
                        aria-describedby={invalid ? errorId : undefined}
                        onChange={(e) =>
                          handleFieldChange(field.key, e.target.value)
                        }
                        onBlur={() => handleFieldBlur(field.key)}
                      />
                      {invalid && (
                        <p id={errorId} className="field-error">
                          {`Use ${bounds.min} to ${bounds.max}. The value is set to the nearest limit when you leave the field.`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
