import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { maskAllPersonalInfo } from "../../core/mask";
import { MAX_REQUEST_CHARS } from "../../core/types";
import type { SpreadMode } from "../SpreadPanel";
import {
  Edit,
  HelpCircle,
  ListChecks,
  Lock,
  MessageCircle,
  Sparkles,
  X,
} from "../icons";

export type RequestExampleOption = {
  id: string;
  label: string;
  text: string;
};

export type RequestInputProps = {
  value: string;
  onChange: (value: string) => void;
  examples: RequestExampleOption[];
  onSelectExample: (text: string) => void;
  onCheck: () => void;
  disabled: boolean;
  error?: string | null;
  onClear?: () => void;
  compact?: boolean;
  onEdit?: () => void;
  onNewRequest?: () => void;
  onStartDemo?: () => void;
  spreadMode?: SpreadMode;
  onSelectSpreadPreset?: (mode: SpreadMode) => void;
  children?: ReactNode;
};

const PROMPT_PLACEHOLDER = "Paste the client's message...";

function ExampleIcon({ id }: { id: string }) {
  if (id === "vague") return <HelpCircle size={14} />;
  if (id === "ecommerce") return <ListChecks size={14} />;
  if (id === "hinglish") return <MessageCircle size={14} />;
  return <Sparkles size={14} />;
}

function getCompactPreview(text: string, maxChars = 96): string {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length === 0) return "No client message entered";
  // Array.from splits by code point, so an emoji is never cut in half.
  const chars = Array.from(normalized);
  if (chars.length <= maxChars) return normalized;
  return `${chars.slice(0, maxChars - 1).join("")}…`;
}

/**
 * Request actions (Edit request, Guided tour). Inline on wider screens; below
 * 768px a "More" button opens them as a small popover so the request bar stays
 * one line. The buttons are always rendered (CSS hides the closed popover).
 */
function CompactRequestMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="request-compact-more" ref={wrapRef}>
      <button
        ref={toggleRef}
        type="button"
        className="btn btn-ghost request-compact-menu-btn"
        aria-label="More request actions"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreDots />
      </button>
      <div
        id={menuId}
        className="request-compact-actions"
        data-open={open ? "true" : "false"}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}

function MoreDots() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

/** Share of MAX_REQUEST_CHARS from which the counter turns amber. */
const COUNTER_WARN_RATIO = 0.9;

export function getRequestLimitError(text: string): string | null {
  if (text.length > MAX_REQUEST_CHARS) {
    return `Message is too long (${text.length} / ${MAX_REQUEST_CHARS} characters). Please shorten it before sending.`;
  }
  return null;
}

/**
 * Hero intake section with prompt card, privacy hint, keyboard shortcut,
 * optional embedded preview slot, example chips, and compact collapsed state.
 */
export function RequestInput({
  value,
  onChange,
  examples,
  onSelectExample,
  onCheck,
  disabled,
  error,
  onClear,
  compact = false,
  onEdit,
  onNewRequest,
  onStartDemo,
  spreadMode = "off",
  onSelectSpreadPreset,
  children,
}: RequestInputProps) {
  const textareaId = useId();
  const helperId = useId();
  const errorId = useId();

  const limitError = getRequestLimitError(value);
  const isOverLimit = limitError !== null;
  const displayedError = limitError ?? error;
  const describedBy = displayedError ? `${helperId} ${errorId}` : helperId;
  const isEmpty = value.trim().length === 0;

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      if (!disabled && !isEmpty && !isOverLimit) {
        event.preventDefault();
        onCheck();
      }
    }
  }

  if (compact) {
    return (
      <section
        className="card request-compact"
        aria-label="Client message summary"
      >
        <div className="request-compact-row">
          <div className="request-compact-summary">
            <span className="request-compact-label">Request</span>
            <p className="request-compact-text">
              {getCompactPreview(maskAllPersonalInfo(value))}
            </p>
          </div>
          {onNewRequest && (
            <button
              type="button"
              className="btn btn-secondary request-compact-new"
              onClick={onNewRequest}
              disabled={disabled}
            >
              <Sparkles size={15} />
              <span className="request-compact-new-text">New request</span>
            </button>
          )}
          <CompactRequestMenu>
            <button
              type="button"
              className="btn btn-secondary request-compact-edit"
              onClick={onEdit}
              disabled={disabled || !onEdit}
            >
              <Edit size={15} />
              <span>Edit request</span>
            </button>
            {onStartDemo && (
              <button
                type="button"
                className="btn btn-ghost request-compact-tour"
                aria-label="Take a 60-second guided tour"
                onClick={onStartDemo}
                disabled={disabled}
              >
                <Sparkles size={15} />
                <span>Guided tour</span>
              </button>
            )}
          </CompactRequestMenu>
        </div>
        {children && <div className="prompt-card-slot">{children}</div>}
      </section>
    );
  }

  return (
    <section
      className="request-input landing-hero"
      aria-label="Client message input"
    >
      <div className="hero-backdrop" aria-hidden="true" />

      <div className="hero-inner hero-fade-up">
        <div className="hero-header">
          <span className="badge hero-badge">
            <Sparkles size={13} />
            <span>AI proposes · code verifies</span>
          </span>
          <h1 className="text-hero hero-title">
            Turn vague client messages into briefs you can quote on.
          </h1>
          <p className="hero-subtitle">
            Paste a WhatsApp or email request. Get what&apos;s confirmed,
            what&apos;s unclear, what&apos;s missing, and the questions to send
            back.
          </p>
        </div>

        <div className="card prompt-card" data-tour="request-input">
          <div className="request-field-group">
            <label htmlFor={textareaId} className="sr-only">
              Paste client message (WhatsApp, email or notes)
            </label>
            <div className="prompt-textarea-wrap">
              <textarea
                id={textareaId}
                className="textarea request-textarea prompt-textarea"
                rows={5}
                value={value}
                placeholder={PROMPT_PLACEHOLDER}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={disabled || Boolean(children)}
                aria-invalid={displayedError ? true : undefined}
                aria-describedby={describedBy}
              />
              {onClear && value.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon prompt-clear-btn"
                  aria-label="Clear"
                  title="Clear"
                  disabled={disabled}
                  onClick={onClear}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {displayedError && (
              <p id={errorId} className="field-error" role="alert">
                {displayedError}
              </p>
            )}
          </div>

          <div className="request-footer-row">
            <div className="prompt-meta">
              <Lock size={14} className="prompt-lock-icon" />
              <p id={helperId} className="request-helper">
                Review the masked preview before analysis; masking is best-effort
              </p>
              {value.length > 0 && (
                <span
                  className={`prompt-char-count${value.length >= MAX_REQUEST_CHARS * COUNTER_WARN_RATIO ? " is-near-limit" : ""}`}
                  aria-live="off"
                >
                  {value.length} / {MAX_REQUEST_CHARS}
                </span>
              )}
            </div>

            {/* With the preview open, its own "Send and analyse" is the one primary action. */}
            {!children && (
              <div className="prompt-actions">
                <span className="kbd prompt-kbd" aria-hidden="true">
                  Ctrl/⌘ ↵
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={disabled || isOverLimit}
                  onClick={onCheck}
                >
                  Analyse message
                </button>
              </div>
            )}
          </div>

          {onSelectSpreadPreset && (
            <div className="request-estimate-preset">
              <label htmlFor="landing-estimate-preset">Estimate preset</label>
              <select
                id="landing-estimate-preset"
                className="input"
                value={spreadMode}
                onChange={(event) =>
                  onSelectSpreadPreset(event.target.value as SpreadMode)
                }
                disabled={disabled || Boolean(children)}
              >
                <option value="off">Off</option>
                <option value="student">Student</option>
                <option value="mid">Mid-level</option>
                <option value="studio">Studio</option>
                <option value="custom">Custom rates</option>
              </select>
              <span className="muted-note">Optional · your private estimate</span>
            </div>
          )}

          {children && <div className="prompt-card-slot">{children}</div>}
        </div>

        {examples.length > 0 && (
          <div className="examples-bar" aria-label="Try an example">
            <span className="examples-label">Try:</span>
            <div className="examples-chips">
              {examples.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  className="btn example-chip"
                  aria-label={example.label}
                  title={example.label}
                  disabled={disabled}
                  onClick={() => onSelectExample(example.text)}
                >
                  <ExampleIcon id={example.id} />
                  <span>{example.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {onStartDemo && (
          <div className="demo-launch-row">
            <button
              type="button"
              className="btn btn-secondary demo-launch-btn"
              aria-label="Take a 60-second guided tour"
              disabled={disabled}
              onClick={onStartDemo}
            >
              <Sparkles size={14} />
              <span>Take a 60-second guided tour</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
