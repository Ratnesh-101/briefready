import { useId } from "react";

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
}: PreviewBoxProps) {
  const headingId = useId();
  const textareaId = useId();
  const errorId = useId();

  const isEmpty = maskedText.trim().length === 0;

  return (
    <section className="preview-box" aria-labelledby={headingId}>
      <div className="preview-box-header">
        <h2 id={headingId} className="preview-heading">
          What will be sent
        </h2>
        <p className="preview-count">{formatHiddenCount(maskedItems.length)}</p>
      </div>

      {maskedItems.length > 0 && (
        <ul className="masked-chips" aria-label="Hidden contact placeholders">
          {maskedItems.map((item, index) => (
            <li
              key={`${item.kind}-${item.placeholder}-${index}`}
              className="masked-chip"
            >
              {item.placeholder}
            </li>
          ))}
        </ul>
      )}

      <div className="preview-field-group">
        <label htmlFor={textareaId} className="field-label">
          Masked text, you can edit it
        </label>
        <textarea
          id={textareaId}
          className="preview-textarea"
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

      <div className="button-group preview-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled || isEmpty}
          onClick={onSend}
        >
          Send and analyse
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={disabled}
          onClick={onEditOriginal}
        >
          Edit original
        </button>
      </div>
    </section>
  );
}
