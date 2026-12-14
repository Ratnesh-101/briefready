import type { Ref } from "react";

/**
 * The results heading is the page's h1 while results are shown. The hero title is
 * not rendered in compact mode, so there is still exactly one h1. It is focusable
 * so focus can move to the results after an analysis or the demo tour.
 */
export function ResultsHeading({
  headingRef,
}: {
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <h1 ref={headingRef} tabIndex={-1} className="sr-only results-heading">
      Analysis results
    </h1>
  );
}
