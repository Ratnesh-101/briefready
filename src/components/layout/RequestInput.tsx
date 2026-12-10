import { useId } from "react";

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
};

const BAKERY_PLACEHOLDER = "Hi! I need a website for my bakery...";

function getExampleSnippet(text: string, maxWords = 6): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return words.join(" ");
  }
  return `${words.slice(0, maxWords).join(" ")}…`;
}

/**
 * Primary intake card for pasting a client message or choosing a paper-strip
 * example before contact masking and verification.
 */
export function RequestInput({
  value,
  onChange,
  examples,
  onSelectExample,
  onCheck,
  disabled,
  error,
}: RequestInputProps) {
  const textareaId = useId();
  const helperId = useId();
  const errorId = useId();

  const describedBy = error ? `${helperId} ${errorId}` : helperId;
  const isEmpty = value.trim().length === 0;

  return (
    <section className="card input-card request-input" aria-label="Client message input">
      <div className="request-field-group">
        <label htmlFor={textareaId} className="field-label">
          Paste client message (WhatsApp, email or notes)
        </label>
        <textarea
          id={textareaId}
          className="request-textarea"
          rows={5}
          value={value}
          placeholder={BAKERY_PLACEHOLDER}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {error && (
          <p id={errorId} className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>

      {examples.length > 0 && (
        <div className="examples-bar" aria-label="Try an example">
          <span className="examples-label">Try an example:</span>
          <div className="button-group">
            {examples.map((example) => (
              <button
                key={example.id}
                type="button"
                className="btn btn-chip example-strip"
                aria-label={example.label}
                title={example.label}
                disabled={disabled}
                onClick={() => onSelectExample(example.text)}
              >
                {getExampleSnippet(example.text)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="request-footer-row">
        <p id={helperId} className="request-helper">
          Contacts are masked before anything is sent.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled || isEmpty}
          onClick={onCheck}
        >
          Check this message
        </button>
      </div>
    </section>
  );
}
