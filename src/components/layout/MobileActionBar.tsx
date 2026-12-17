export const MOBILE_ACTION_BAR_WRAPPER_CLASS = "has-mobile-action-bar";

export type MobileActionBarProps = {
  label: string;
  onClick: () => void;
  onReplyClick?: () => void;
  hidden?: boolean;
  disabled?: boolean;
};

/**
 * Sticky bottom primary action bar visible only below 768px with safe-area
 * inset padding and backdrop blur. DOM order matches visual order.
 */
export function MobileActionBar({
  label,
  onClick,
  onReplyClick,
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
      {onReplyClick && (
        <button
          type="button"
          className="btn btn-secondary mobile-action-bar-reply-btn"
          onClick={onReplyClick}
        >
          Reply
        </button>
      )}
    </div>
  );
}
