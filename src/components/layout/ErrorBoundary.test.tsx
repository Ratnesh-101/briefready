import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
} from "../../state/persistence";
import { ErrorBoundary } from "./ErrorBoundary";

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "window",
);

afterEach(() => {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, "window", originalWindowDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
  vi.restoreAllMocks();
});

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe("ErrorBoundary", () => {
  it("returns hasError: true from getDerivedStateFromError", () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({
      hasError: true,
    });
  });

  it("renders safe fallback message and Reload results button when in error state", () => {
    const boundary = new ErrorBoundary({
      children: createElement("div", null, "Workspace content"),
    });
    boundary.state = ErrorBoundary.getDerivedStateFromError();

    const html = renderToStaticMarkup(boundary.render() as ReactElement);
    expect(html).toContain(
      "Something broke while showing results. Your text is safe.",
    );
    expect(html).toContain("Reload results");
    expect(html).not.toContain("Workspace content");
  });

  it("recovers and renders children again when Reload results is triggered", () => {
    const onReset = vi.fn();
    const boundary = new ErrorBoundary({
      onReset,
      children: createElement("div", null, "Recovered workspace"),
    });

    boundary.state = ErrorBoundary.getDerivedStateFromError();
    boundary.setState = ((
      updater:
        | { hasError: boolean }
        | ((prev: { hasError: boolean }) => { hasError: boolean }),
    ) => {
      boundary.state =
        typeof updater === "function" ? updater(boundary.state) : updater;
    }) as typeof boundary.setState;

    const errorTree = boundary.render() as ReactElement<{
      children: ReactElement[];
    }>;
    const reloadButton = errorTree.props.children.find(
      (child) => child.type === "button",
    ) as ReactElement<{ onClick: () => void }> | undefined;

    expect(reloadButton).toBeDefined();
    reloadButton?.props.onClick();

    expect(boundary.state.hasError).toBe(false);
    expect(onReset).toHaveBeenCalledTimes(1);

    const recoveredHtml = renderToStaticMarkup(boundary.render() as ReactElement);
    expect(recoveredHtml).toContain("Recovered workspace");
  });

  it("preserves user request text in localStorage across error and reset", () => {
    const memoryStorage = createMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: memoryStorage },
    });

    const savedText = "Need a 5 page bakery website with online cake ordering.";
    savePersistedState({
      ...loadPersistedState(),
      requestText: savedText,
      analysedText: savedText,
    });

    const boundary = new ErrorBoundary({
      children: createElement("div", null, "Results"),
    });
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    boundary.setState = ((
      updater:
        | { hasError: boolean }
        | ((prev: { hasError: boolean }) => { hasError: boolean }),
    ) => {
      boundary.state =
        typeof updater === "function" ? updater(boundary.state) : updater;
    }) as typeof boundary.setState;

    boundary.componentDidCatch(new Error("Render crash"), {
      componentStack: "",
    });
    boundary.handleReset();

    const raw = memoryStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(loadPersistedState().requestText).toBe(savedText);
  });
});
