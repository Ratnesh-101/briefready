/** Scrolls the results heading to the top of the viewport, then focuses it without a second scroll. */
export function landOnResults(heading: HTMLElement | null): void {
  if (!heading) {
    return;
  }
  if (typeof heading.scrollIntoView === "function") {
    heading.scrollIntoView({ block: "start" });
  }
  heading.focus({ preventScroll: true });
}
