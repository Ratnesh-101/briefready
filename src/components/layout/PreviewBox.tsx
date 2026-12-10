import { useId } from "react";
import { Lock, Send } from "../icons";

export type MaskedPreviewItem = {
  kind: string;
  placeholder: string;
};

export type PreviewBoxProps = {
  maskedText: string;
  onChangeText: (t: string) => void;
  maskedItems: MaskedPreviewItem[];
  onSend: () => void;
  onEditOriginal: () => void;
  disabled: boolean;
  error?: string | null;
  embedded?: boolean;
};

function formatHiddenCount(count: number): string {
  if (count === 0) {
    return "No contacts found";
  }
  if (count === 1) {
    return "1 contact hidden";
  }
  return `${count} contacts hidden`;
}

/**
 * Inline preview of the masked client message shown before sending to AI,
 * listing hidden contact placeholders and letting the user refine the text.
 */
export function PreviewBox({
  maskedText,
  onChangeText,
  maskedItems,
  onSend,
  onEditOriginal,
  disabled,
  error,
  embedded = false,
}: PreviewBoxProps) {
  const headingId = useId();
  const textareaId = useId();
  const errorId = useId();

  const isEmpty = maskedText.trim().length === 0;
  const rootClass = embedded
    ? "preview-box preview-box-embedded"
    : "card preview-box";

  return (
    <section className={rootClass} aria-labelledby={headingId}>
      <div className="preview-box-header">
        <div className="preview-heading-group">
          <Lock size={15} className="preview-lock-icon" />
          <h2 id={headingId} className="preview-heading">
            What will be sent
          </h2>
        </div>
        <span className="badge preview-count">
          {formatHiddenCount(maskedItems.length)}
        </span>
      </div>

      {maskedItems.length > 0 && (
        <ul className="masked-chips" aria-label="Hidden contact placeholders">
          {maskedItems.map((item, index) => (
            <li
              key={`${item.kind}-${item.placeholder}-${index}`}
              className="badge masked-chip"
              title={item.kind}
            >
              {item.placeholder}
            </li>
          ))}
        </ul>
      )}

      <div className="preview-inset">
        <label htmlFor={textareaId} className="field-label preview-field-label">
          Masked text, you can edit it
        </label>
        <textarea
          id={textareaId}
          className="textarea preview-textarea"
          rows={4}
          value={maskedText}
          onChange={(e) => onChangeText(e.target.value)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {error && (
          <p id={errorId} className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>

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
