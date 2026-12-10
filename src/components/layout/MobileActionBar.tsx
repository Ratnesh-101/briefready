export const MOBILE_ACTION_BAR_WRAPPER_CLASS = "has-mobile-action-bar";

export type MobileActionBarProps = {
  label: string;
  onClick: () => void;
  hidden?: boolean;
  disabled?: boolean;
};

/**
 * Sticky bottom primary action bar visible only below 768px with safe-area
 * inset padding. Apply `has-mobile-action-bar` to the page wrapper when shown.
 */
export function MobileActionBar({
  label,
  onClick,
  hidden = false,
  disabled = false,
}: MobileActionBarProps) {
  if (hidden) {
    return null;
  }

  return (
    <div className="mobile-action-bar" role="region" aria-label="Next action">
      <button
        type="button"
        className="btn btn-primary mobile-action-bar-btn"
        disabled={disabled}
        onClick={onClick}
      >
        {label}
      </button>
    </div>
  );
}
