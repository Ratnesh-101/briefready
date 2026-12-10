export type StatusRegionProps = {
  message?: string | null;
};

/**
 * Persistent polite live region for announcing status updates such as copy
 * confirmation and applied replies.
 */
export function StatusRegion({ message }: StatusRegionProps) {
  return (
    <div className="status-region" aria-live="polite" aria-atomic="true">
      {message ? <p className="callout status-message">{message}</p> : null}
    </div>
  );
}
