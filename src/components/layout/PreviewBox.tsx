import { useId, useRef, useState } from "react";
import { Lock, Send, X } from "../icons";

export type MaskedPreviewItem = {
  kind: string;
  placeholder: string;
};

export type RemovableMaskChip = {
  id: string;
  kind: "name" | "address" | "private";
  text: string;
};

export type PreviewBoxProps = {
  maskedText: string;
  onChangeText: (t: string) => void;
  maskedItems: MaskedPreviewItem[];
  removableChips?: RemovableMaskChip[];
  onRemoveChip?: (id: string) => void;
  onMarkPrivate?: (start: number, end: number) => void;
  onSend: () => void;
  onEditOriginal: () => void;
  disabled: boolean;
  error?: string | null;
  embedded?: boolean;
};

const CHIP_KIND_LABELS: Record<RemovableMaskChip["kind"], string> = {
  name: "Name",
  address: "Address",
  private: "Private",
};

function formatHiddenCount(count: number, hasRuleMasking: boolean): string {
  if (count === 0) {
    return hasRuleMasking ? "No personal info found" : "No contacts found";
  }
  if (count === 1) {
    return hasRuleMasking ? "1 item hidden" : "1 contact hidden";
  }
  return hasRuleMasking ? `${count} items hidden` : `${count} contacts hidden`;
}

/**
 * Inline preview of the masked client message shown before sending to AI,
 * listing hidden placeholders and removable name/address/private chips,
 * and letting the user mark selected text private or refine the message.
 */
export function PreviewBox({
  maskedText,
  onChangeText,
  maskedItems,
  removableChips,
  onRemoveChip,
  onMarkPrivate,
  onSend,
  onEditOriginal,
  disabled,
  error,
  embedded = false,
}: PreviewBoxProps) {
  const headingId = useId();
  const textareaId = useId();
  const hintId = useId();
  const errorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(
    null,
  );
  const [statusNotice, setStatusNotice] = useState<string>("");

  const activeChips = removableChips ?? [];
  const totalHidden = maskedItems.length + activeChips.length;
  const hasRuleMasking =
    removableChips !== undefined || onMarkPrivate !== undefined;
  const isEmpty = maskedText.trim().length === 0;
  const hasSelection =
    selection !== null &&
    selection.end > selection.start &&
    selection.end <= maskedText.length &&
    maskedText.slice(selection.start, selection.end).trim().length > 0;

  const rootClass = embedded
    ? "preview-box preview-box-embedded"
    : "card preview-box";

  const describedBy = [
    onMarkPrivate ? hintId : null,
    error ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ");

  function syncSelection() {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (
      typeof start === "number" &&
      typeof end === "number" &&
      end > start &&
      maskedText.slice(start, end).trim().length > 0
    ) {
      setSelection({ start, end });
    } else {
      setSelection(null);
    }
  }

  function handleMarkPrivateClick() {
    if (!onMarkPrivate) {
      return;
    }
    const el = textareaRef.current;
    const domHasSelection =
      el !== null &&
      typeof el.selectionStart === "number" &&
      typeof el.selectionEnd === "number" &&
      el.selectionEnd > el.selectionStart;
    const start = domHasSelection
      ? el.selectionStart
      : (selection?.start ?? 0);
    const end = domHasSelection ? el.selectionEnd : (selection?.end ?? 0);
    if (
      end <= start ||
      end > maskedText.length ||
      maskedText.slice(start, end).trim().length === 0
    ) {
      return;
    }
    setSelection(null);
    setStatusNotice("Marked selected text as [private].");
    onMarkPrivate(start, end);
  }

  return (
    <section
      className={rootClass}
      aria-labelledby={headingId}
      data-tour="masked-preview"
    >
      <div className="preview-box-header">
        <div className="preview-heading-group">
          <Lock size={15} className="preview-lock-icon" />
          <h2 id={headingId} className="preview-heading">
            What will be sent
          </h2>
        </div>
        <span className="badge preview-count">
          {formatHiddenCount(totalHidden, hasRuleMasking)}
        </span>
      </div>

      {(maskedItems.length > 0 || activeChips.length > 0) && (
        <ul
          className="masked-chips"
          aria-label="Hidden contact, name, address, and private items"
        >
          {maskedItems.map((item, index) => (
            <li
              key={`${item.kind}-${item.placeholder}-${index}`}
              className="badge masked-chip"
              title={item.kind}
            >
              {item.placeholder}
            </li>
          ))}
          {activeChips.map((chip) => {
            const kindLabel = CHIP_KIND_LABELS[chip.kind];
            return (
              <li key={chip.id} className="masked-chip-item">
                <button
                  type="button"
                  className={`badge masked-chip masked-chip-removable masked-chip-${chip.kind}`}
                  disabled={disabled || !onRemoveChip}
                  aria-label={`${kindLabel}: ${chip.text}, click to unmask`}
                  title={`Click to unmask ${kindLabel.toLowerCase()}: ${chip.text}`}
                  onClick={() => {
                    setSelection(null);
                    setStatusNotice(
                      `Unmasked ${kindLabel.toLowerCase()} ${chip.text}.`,
                    );
                    onRemoveChip?.(chip.id);
                  }}
                >
                  <span className="masked-chip-label">
                    {`${kindLabel}: ${chip.text}`}
                  </span>
                  <span className="masked-chip-remove" aria-hidden="true">
                    <X size={13} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {maskedItems.length > 0 && (
        <p className="preview-hint preview-auto-mask-note">
          Automatic masks such as [pan] or [phone] cannot be clicked off here.
          To restore one, edit the text below.
        </p>
      )}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {statusNotice}
      </p>

      <div className="preview-inset">
        <label htmlFor={textareaId} className="field-label preview-field-label">
          Masked text, you can edit it
        </label>
        <textarea
          ref={textareaRef}
          id={textareaId}
          className="textarea preview-textarea"
          rows={4}
          value={maskedText}
          onChange={(e) => {
            setSelection(null);
            onChangeText(e.target.value);
          }}
          onSelect={syncSelection}
          onKeyUp={syncSelection}
          onMouseUp={syncSelection}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
        {(onMarkPrivate || activeChips.length > 0) && (
          <div className="preview-inset-footer">
            <p id={hintId} className="preview-hint">
              Click a chip to unmask a false positive, or select text above and
              click Mark private.
            </p>
            {onMarkPrivate && (
              <button
                type="button"
                className="btn btn-secondary preview-mark-private-btn"
                disabled={disabled || !hasSelection}
                onClick={handleMarkPrivateClick}
              >
                <Lock size={14} />
                <span>Mark private</span>
              </button>
            )}
          </div>
        )}
        {error && (
          <p id={errorId} className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <p className="preview-hint preview-transmission-note">
        When you choose Send and analyse, the text shown here is sent to the
        analysis service. Masking is best-effort; anything you unmask or leave
        unmasked is included.
      </p>

      <div className="preview-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={disabled}
          onClick={onEditOriginal}
        >
          Edit
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled || isEmpty}
          onClick={onSend}
        >
          <Send size={15} />
          <span>Send and analyse</span>
        </button>
      </div>
    </section>
  );
}
