import type { ComponentType } from "react";
import type { Root } from "react-dom/client";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { PRESETS } from "./core/spread";
import type { AiInput } from "./pipeline";
import type { SavedChat } from "./state/chatHistory";
import { clonePreset, STORAGE_KEY, type PersistedState } from "./state/persistence";

const valueStore = new WeakMap<object, string>();
const checkedStore = new WeakMap<object, boolean>();

class MockEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  target: unknown = null;
  currentTarget: unknown = null;
  srcElement: unknown = null;
  eventPhase = 0;
  timeStamp = Date.now();
  _stopped = false;
  _immediateStopped = false;

  constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
    this.type = type;
    this.bubbles = Boolean(init?.bubbles);
    this.cancelable = Boolean(init?.cancelable);
  }

  preventDefault(): void {
    if (this.cancelable) {
      this.defaultPrevented = true;
    }
  }

  stopPropagation(): void {
    this._stopped = true;
  }

  stopImmediatePropagation(): void {
    this._stopped = true;
    this._immediateStopped = true;
  }

  initEvent(type: string, bubbles = false, cancelable = false): void {
    this.type = type;
    this.bubbles = bubbles;
    this.cancelable = cancelable;
  }
}

class MockMouseEvent extends MockEvent {}
class MockFocusEvent extends MockEvent {}
class MockKeyboardEvent extends MockEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;

  constructor(
    type: string,
    init?: {
      bubbles?: boolean;
      cancelable?: boolean;
      key?: string;
      shiftKey?: boolean;
      ctrlKey?: boolean;
      metaKey?: boolean;
    },
  ) {
    super(type, init);
    this.key = init?.key ?? "";
    this.shiftKey = Boolean(init?.shiftKey);
    this.ctrlKey = Boolean(init?.ctrlKey);
    this.metaKey = Boolean(init?.metaKey);
  }
}

type ListenerEntry = {
  fn: EventListenerOrEventListenerObject;
  capture: boolean;
};

class MockNode {
  static readonly ELEMENT_NODE = 1;
  static readonly TEXT_NODE = 3;
  static readonly COMMENT_NODE = 8;
  static readonly DOCUMENT_NODE = 9;
  static readonly DOCUMENT_FRAGMENT_NODE = 11;

  readonly nodeType: number;
  readonly nodeName: string;
  ownerDocument: MockDocument | null;
  parentNode: MockNode | null = null;
  childNodes: MockNode[] = [];
  _listeners = new Map<string, ListenerEntry[]>();

  constructor(
    nodeType: number,
    nodeName: string,
    ownerDocument: MockDocument | null,
  ) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get parentElement(): MockElement | null {
    return this.parentNode && this.parentNode.nodeType === 1
      ? (this.parentNode as MockElement)
      : null;
  }

  get firstChild(): MockNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): MockNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get previousSibling(): MockNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null;
  }

  get nextSibling(): MockNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
  }

  get isConnected(): boolean {
    let cur: MockNode | null = this;
    while (cur) {
      if (cur.nodeType === 9) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  get textContent(): string {
    return this.childNodes
      .map((child) => (child.nodeType === 8 ? "" : child.textContent))
      .join("");
  }

  set textContent(val: string) {
    while (this.childNodes.length > 0) {
      this.removeChild(this.childNodes[0]!);
    }
    const text = String(val ?? "");
    if (text.length > 0 && this.ownerDocument) {
      this.appendChild(this.ownerDocument.createTextNode(text));
    }
  }

  contains(other: unknown): boolean {
    let cur = other instanceof MockNode ? other : null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  appendChild<T extends MockNode>(child: T): T {
    if (child.nodeType === 11) {
      for (const fragChild of [...child.childNodes]) {
        this.appendChild(fragChild);
      }
      return child;
    }
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends MockNode>(newNode: T, refNode: MockNode | null): T {
    if (refNode === null || refNode === undefined) {
      return this.appendChild(newNode);
    }
    if (newNode.nodeType === 11) {
      for (const fragChild of [...newNode.childNodes]) {
        this.insertBefore(fragChild, refNode);
      }
      return newNode;
    }
    if (newNode.parentNode) {
      newNode.parentNode.removeChild(newNode);
    }
    const idx = this.childNodes.indexOf(refNode);
    if (idx === -1) {
      return this.appendChild(newNode);
    }
    newNode.parentNode = this;
    this.childNodes.splice(idx, 0, newNode);
    return newNode;
  }

  removeChild<T extends MockNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  addEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    opts?: boolean | AddEventListenerOptions,
  ): void {
    if (!fn) return;
    const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
    const list = this._listeners.get(type) ?? [];
    if (!list.some((item) => item.fn === fn && item.capture === capture)) {
      list.push({ fn, capture });
      this._listeners.set(type, list);
    }
  }

  removeEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    opts?: boolean | EventListenerOptions,
  ): void {
    if (!fn) return;
    const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
    const list = this._listeners.get(type);
    if (!list) return;
    this._listeners.set(
      type,
      list.filter((item) => !(item.fn === fn && item.capture === capture)),
    );
  }

  dispatchEvent(event: MockEvent): boolean {
    event.target = this;
    event.srcElement = this;

    const ancestors: MockNode[] = [];
    let cur = this.parentNode;
    while (cur) {
      ancestors.push(cur);
      cur = cur.parentNode;
    }

    const invoke = (node: MockNode, captureFilter: boolean | null) => {
      const list = [...(node._listeners.get(event.type) ?? [])];
      for (const entry of list) {
        if (captureFilter !== null && entry.capture !== captureFilter) {
          continue;
        }
        event.currentTarget = node;
        if (typeof entry.fn === "function") {
          entry.fn.call(node, event as unknown as Event);
        } else {
          entry.fn.handleEvent(event as unknown as Event);
        }
        if (event._immediateStopped) return;
      }
    };

    event.eventPhase = 1;
    for (let i = ancestors.length - 1; i >= 0 && !event._stopped; i -= 1) {
      invoke(ancestors[i]!, true);
    }

    if (!event._stopped) {
      event.eventPhase = 2;
      invoke(this, null);
    }

    if (event.bubbles && !event._stopped) {
      event.eventPhase = 3;
      for (let i = 0; i < ancestors.length && !event._stopped; i += 1) {
        invoke(ancestors[i]!, false);
      }
    }

    event.currentTarget = null;
    return !event.defaultPrevented;
  }
}

class MockCharacterData extends MockNode {
  _data: string;

  constructor(
    nodeType: number,
    nodeName: string,
    data: string,
    ownerDocument: MockDocument | null,
  ) {
    super(nodeType, nodeName, ownerDocument);
    this._data = data;
  }

  get nodeValue(): string {
    return this._data;
  }

  set nodeValue(val: string) {
    this._data = String(val ?? "");
  }

  get data(): string {
    return this._data;
  }

  set data(val: string) {
    this._data = String(val ?? "");
  }

  override get textContent(): string {
    return this._data;
  }

  override set textContent(val: string) {
    this._data = String(val ?? "");
  }
}

class MockText extends MockCharacterData {
  constructor(data: string, ownerDocument: MockDocument | null) {
    super(3, "#text", data, ownerDocument);
  }
}

class MockComment extends MockCharacterData {
  constructor(data: string, ownerDocument: MockDocument | null) {
    super(8, "#comment", data, ownerDocument);
  }
}

class MockDocumentFragment extends MockNode {
  constructor(ownerDocument: MockDocument | null) {
    super(11, "#document-fragment", ownerDocument);
  }
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i]!;
    if (ch === "(") depthParen += 1;
    else if (ch === ")" && depthParen > 0) depthParen -= 1;
    else if (ch === "[") depthBracket += 1;
    else if (ch === "]" && depthBracket > 0) depthBracket -= 1;
    else if (ch === "," && depthParen === 0 && depthBracket === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts.filter(Boolean);
}

function matchesCompound(el: MockElement, compound: string): boolean {
  let rest = compound.trim();
  if (!rest) return false;

  const tagMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(rest);
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[1]!.toLowerCase()) {
      return false;
    }
    rest = rest.slice(tagMatch[0].length);
  }

  while (rest.length > 0) {
    if (rest.startsWith("#")) {
      const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith(".")) {
      const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m) return false;
      const classes = el.className.split(/\s+/).filter(Boolean);
      if (!classes.includes(m[1]!)) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith("[")) {
      const closeIdx = rest.indexOf("]");
      if (closeIdx === -1) return false;
      const inside = rest.slice(1, closeIdx).trim();
      rest = rest.slice(closeIdx + 1);
      const eqIdx = inside.indexOf("=");
      if (eqIdx === -1) {
        if (!el.hasAttribute(inside)) return false;
      } else {
        const opPrefix = inside.slice(0, eqIdx);
        const attrName = opPrefix.replace(/[\^$*~|]$/, "").trim();
        const op = opPrefix.endsWith("^") ? "^=" : "=";
        const rawVal = inside.slice(eqIdx + 1).trim();
        const expected = rawVal.replace(/^["']|["']$/g, "");
        const actual = el.getAttribute(attrName);
        if (actual === null) return false;
        if (op === "^=" ? !actual.startsWith(expected) : actual !== expected) {
          return false;
        }
      }
    } else if (rest.startsWith(":disabled")) {
      if (!(el as { disabled?: boolean }).disabled && !el.hasAttribute("disabled")) {
        return false;
      }
      rest = rest.slice(":disabled".length);
    } else if (rest.startsWith(":not(")) {
      let depth = 0;
      let endIdx = -1;
      for (let i = 4; i < rest.length; i += 1) {
        if (rest[i] === "(") depth += 1;
        else if (rest[i] === ")") {
          depth -= 1;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx === -1) return false;
      const inner = rest.slice(5, endIdx);
      rest = rest.slice(endIdx + 1);
      if (matchesSelector(el, inner)) return false;
    } else {
      return false;
    }
  }
  return true;
}

function matchesSelector(el: MockElement, selector: string): boolean {
  for (const branch of splitSelectorList(selector)) {
    const tokens = branch.trim().split(/\s+/);
    if (tokens.length === 0) continue;
    if (!matchesCompound(el, tokens[tokens.length - 1]!)) continue;
    let cur: MockElement | null = el.parentElement;
    let idx = tokens.length - 2;
    while (idx >= 0 && cur) {
      if (matchesCompound(cur, tokens[idx]!)) {
        idx -= 1;
      }
      cur = cur.parentElement;
    }
    if (idx < 0) return true;
  }
  return false;
}

class MockElement extends MockNode {
  readonly tagName: string;
  readonly namespaceURI: string;
  readonly _attrs = new Map<string, string>();
  readonly style: Record<string, unknown>;
  readonly dataset: Record<string, string | undefined>;
  tabIndex = -1;
  _disabled = false;

  constructor(
    tagName: string,
    ownerDocument: MockDocument | null,
    namespaceURI = "http://www.w3.org/1999/xhtml",
  ) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
    const styleObj: Record<string, unknown> = {
      setProperty: (k: string, v: string) => {
        styleObj[k] = String(v ?? "");
      },
      removeProperty: (k: string) => {
        delete styleObj[k];
      },
      getPropertyValue: (k: string) => String(styleObj[k] ?? ""),
    };
    this.style = styleObj;
    const attrs = this._attrs;
    this.dataset = new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (typeof prop !== "string") return undefined;
          const attr = `data-${prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
          return attrs.get(attr);
        },
        set: (_target, prop, value) => {
          if (typeof prop !== "string") return false;
          const attr = `data-${prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
          attrs.set(attr, String(value));
          return true;
        },
      },
    );
  }

  get children(): MockElement[] {
    return this.childNodes.filter(
      (node): node is MockElement => node.nodeType === 1,
    );
  }

  get id(): string {
    return this._attrs.get("id") ?? "";
  }

  set id(val: string) {
    this._attrs.set("id", String(val ?? ""));
  }

  get className(): string {
    return this._attrs.get("class") ?? "";
  }

  set className(val: string) {
    const str = String(val ?? "");
    if (str) this._attrs.set("class", str);
    else this._attrs.delete("class");
  }

  get hidden(): boolean {
    return this._attrs.has("hidden");
  }

  set hidden(val: boolean) {
    if (val) this._attrs.set("hidden", "");
    else this._attrs.delete("hidden");
  }

  get disabled(): boolean {
    return this._disabled;
  }

  set disabled(val: boolean) {
    this._disabled = Boolean(val);
    if (this._disabled) this._attrs.set("disabled", "");
    else this._attrs.delete("disabled");
  }

  set innerHTML(_html: string) {
    while (this.childNodes.length > 0) {
      this.removeChild(this.childNodes[0]!);
    }
  }

  get innerHTML(): string {
    return this.textContent;
  }

  setAttribute(name: string, val: string): void {
    const key = name.toLowerCase();
    this._attrs.set(key, String(val));
    if (key === "disabled") this._disabled = true;
  }

  getAttribute(name: string): string | null {
    return this._attrs.get(name.toLowerCase()) ?? null;
  }

  removeAttribute(name: string): void {
    const key = name.toLowerCase();
    this._attrs.delete(key);
    if (key === "disabled") this._disabled = false;
  }

  hasAttribute(name: string): boolean {
    return this._attrs.has(name.toLowerCase());
  }

  getAttributeNames(): string[] {
    return Array.from(this._attrs.keys());
  }

  matches(selector: string): boolean {
    return matchesSelector(this, selector);
  }

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (matchesSelector(cur, selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const hits: MockElement[] = [];
    const walk = (node: MockNode) => {
      for (const child of node.childNodes) {
        if (child instanceof MockElement) {
          if (matchesSelector(child, selector)) {
            hits.push(child);
          }
          walk(child);
        }
      }
    };
    walk(this);
    return hits;
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  getBoundingClientRect(): DOMRect {
    return {
      top: 0,
      left: 0,
      width: 100,
      height: 20,
      bottom: 20,
      right: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  }

  scrollIntoView(): void {}

  focus(): void {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
    this.dispatchEvent(new MockFocusEvent("focus", { bubbles: false }));
    this.dispatchEvent(new MockFocusEvent("focusin", { bubbles: true }));
  }

  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }

  click(): void {
    if (this.disabled) return;
    this.dispatchEvent(
      new MockMouseEvent("click", { bubbles: true, cancelable: true }),
    );
  }
}

class MockHTMLElement extends MockElement {}
class MockSVGElement extends MockElement {}
class MockHTMLButtonElement extends MockHTMLElement {
  type = "button";
}
class MockHTMLDetailsElement extends MockHTMLElement {
  open = false;
}
class MockHTMLOptionElement extends MockHTMLElement {
  selected = false;
  defaultSelected = false;

  get value(): string {
    return valueStore.get(this) ?? this.textContent;
  }

  set value(val: string) {
    valueStore.set(this, String(val ?? ""));
  }
}
class MockHTMLInputElement extends MockHTMLElement {
  type = "text";
  name = "";

  get value(): string {
    return valueStore.get(this) ?? "";
  }

  set value(val: string) {
    valueStore.set(this, String(val ?? ""));
  }

  get checked(): boolean {
    return checkedStore.get(this) ?? false;
  }

  set checked(val: boolean) {
    checkedStore.set(this, Boolean(val));
  }
}
class MockHTMLTextAreaElement extends MockHTMLElement {
  selectionStart = 0;
  selectionEnd = 0;
  readOnly = false;

  get value(): string {
    return valueStore.get(this) ?? "";
  }

  set value(val: string) {
    valueStore.set(this, String(val ?? ""));
  }
}
class MockHTMLSelectElement extends MockHTMLElement {
  multiple = false;

  get options(): MockHTMLOptionElement[] {
    return this.querySelectorAll("option").filter(
      (el): el is MockHTMLOptionElement => el instanceof MockHTMLOptionElement,
    );
  }

  get value(): string {
    return valueStore.get(this) ?? "";
  }

  set value(val: string) {
    const str = String(val ?? "");
    valueStore.set(this, str);
    for (const opt of this.options) {
      opt.selected = opt.value === str;
    }
  }
}

class MockDocument extends MockNode {
  defaultView: Record<string, unknown> | null = null;
  documentElement: MockHTMLElement;
  head: MockHTMLElement;
  body: MockHTMLElement;
  activeElement: MockElement | null;
  readyState = "complete";
  compatMode = "CSS1Compat";
  oninput: ((ev: Event) => unknown) | null = null;
  onchange: ((ev: Event) => unknown) | null = null;

  constructor() {
    super(9, "#document", null);
    this.ownerDocument = null;
    this.documentElement = new MockHTMLElement("html", this);
    this.head = new MockHTMLElement("head", this);
    this.body = new MockHTMLElement("body", this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
    this.activeElement = this.body;
  }

  createElement(tag: string): MockElement {
    switch (tag.toLowerCase()) {
      case "button":
        return new MockHTMLButtonElement("button", this);
      case "input":
        return new MockHTMLInputElement("input", this);
      case "textarea":
        return new MockHTMLTextAreaElement("textarea", this);
      case "select":
        return new MockHTMLSelectElement("select", this);
      case "option":
        return new MockHTMLOptionElement("option", this);
      case "details":
        return new MockHTMLDetailsElement("details", this);
      default:
        return new MockHTMLElement(tag, this);
    }
  }

  createElementNS(ns: string, tag: string): MockElement {
    return new MockSVGElement(tag, this, ns);
  }

  createTextNode(text: string): MockText {
    return new MockText(text, this);
  }

  createComment(text: string): MockComment {
    return new MockComment(text, this);
  }

  createDocumentFragment(): MockDocumentFragment {
    return new MockDocumentFragment(this);
  }

  createEvent(type: string): MockEvent {
    return new MockEvent(type);
  }

  getElementById(id: string): MockElement | null {
    return this.documentElement.querySelector(`#${id}`);
  }

  querySelector(selector: string): MockElement | null {
    return this.documentElement.querySelector(selector);
  }

  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }
}

const GLOBAL_KEYS = [
  "window",
  "navigator",
  "document",
  "Node",
  "Element",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
  "HTMLOptionElement",
  "HTMLDetailsElement",
  "SVGElement",
  "Text",
  "Comment",
  "DocumentFragment",
  "Document",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
  "ResizeObserver",
  "IS_REACT_ACT_ENVIRONMENT",
  "fetch",
] as const;

const savedDescriptors = new Map<string, PropertyDescriptor | undefined>();
const storageMap = new Map<string, string>();
let mockDocument: MockDocument;
let mockFetchImpl: typeof fetch;

let actFn: (cb: () => Promise<void> | void) => Promise<void>;
let createElementFn: typeof import("react").createElement;
let createRootFn: typeof import("react-dom/client").createRoot;
let AppComp: ComponentType;
let loadSavedChatsFn: typeof import("./state/chatHistory").loadSavedChats;
let saveChatFn: typeof import("./state/chatHistory").saveChat;
let savePersistedStateFn: typeof import("./state/persistence").savePersistedState;
let loadPersistedStateFn: typeof import("./state/persistence").loadPersistedState;

let container: MockElement;
let root: Root;

function installGlobal(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value,
  });
}

beforeAll(async () => {
  for (const key of GLOBAL_KEYS) {
    savedDescriptors.set(
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    );
  }

  mockDocument = new MockDocument();
  const mockNavigator =
    globalThis.navigator ??
    ({ userAgent: "BriefReady test" } as Navigator);
  installGlobal("navigator", mockNavigator);
  const mockStorage: Storage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (idx: number) => Array.from(storageMap.keys())[idx] ?? null,
    get length() {
      return storageMap.size;
    },
  };

  mockFetchImpl = vi.fn<typeof fetch>(() =>
    Promise.reject(new TypeError("Offline in unit test")),
  );

  const windowListeners = new Map<string, ListenerEntry[]>();
  const mockWindow: Record<string, unknown> = {
    document: mockDocument,
    navigator: globalThis.navigator,
    location: { protocol: "https:", href: "https://localhost/", pathname: "/" },
    localStorage: mockStorage,
    crypto: globalThis.crypto,
    scrollY: 0,
    innerWidth: 1280,
    innerHeight: 800,
    scrollTo: () => {},
    confirm: () => true,
    matchMedia: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
    getComputedStyle: () => ({
      display: "block",
      visibility: "visible",
      getPropertyValue: () => "",
    }),
    requestAnimationFrame: (cb: (t: number) => void) =>
      setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) =>
      clearTimeout(id),
    setTimeout,
    clearTimeout,
    addEventListener: (
      type: string,
      fn: EventListenerOrEventListenerObject,
      opts?: boolean | AddEventListenerOptions,
    ) => {
      const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
      const list = windowListeners.get(type) ?? [];
      list.push({ fn, capture });
      windowListeners.set(type, list);
    },
    removeEventListener: (
      type: string,
      fn: EventListenerOrEventListenerObject,
      opts?: boolean | EventListenerOptions,
    ) => {
      const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
      const list = windowListeners.get(type) ?? [];
      windowListeners.set(
        type,
        list.filter((item) => !(item.fn === fn && item.capture === capture)),
      );
    },
    dispatchEvent: (event: MockEvent) => {
      const list = [...(windowListeners.get(event.type) ?? [])];
      for (const entry of list) {
        if (typeof entry.fn === "function") {
          entry.fn.call(mockWindow, event as unknown as Event);
        } else {
          entry.fn.handleEvent(event as unknown as Event);
        }
      }
      return !event.defaultPrevented;
    },
    Node: MockNode,
    Element: MockElement,
    HTMLElement: MockHTMLElement,
    HTMLIFrameElement: class MockIFrame {},
    HTMLButtonElement: MockHTMLButtonElement,
    HTMLInputElement: MockHTMLInputElement,
    HTMLTextAreaElement: MockHTMLTextAreaElement,
    HTMLSelectElement: MockHTMLSelectElement,
    HTMLOptionElement: MockHTMLOptionElement,
    HTMLDetailsElement: MockHTMLDetailsElement,
    SVGElement: MockSVGElement,
    Event: MockEvent,
    MouseEvent: MockMouseEvent,
    KeyboardEvent: MockKeyboardEvent,
    FocusEvent: MockFocusEvent,
  };
  mockWindow.window = mockWindow;
  mockWindow.self = mockWindow;
  mockWindow.top = mockWindow;
  mockDocument.defaultView = mockWindow;

  class MockResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }

  installGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  installGlobal("window", mockWindow);
  installGlobal("document", mockDocument);
  installGlobal("Node", MockNode);
  installGlobal("Element", MockElement);
  installGlobal("HTMLElement", MockHTMLElement);
  installGlobal("HTMLButtonElement", MockHTMLButtonElement);
  installGlobal("HTMLInputElement", MockHTMLInputElement);
  installGlobal("HTMLTextAreaElement", MockHTMLTextAreaElement);
  installGlobal("HTMLSelectElement", MockHTMLSelectElement);
  installGlobal("HTMLOptionElement", MockHTMLOptionElement);
  installGlobal("HTMLDetailsElement", MockHTMLDetailsElement);
  installGlobal("SVGElement", MockSVGElement);
  installGlobal("Text", MockText);
  installGlobal("Comment", MockComment);
  installGlobal("DocumentFragment", MockDocumentFragment);
  installGlobal("Document", MockDocument);
  installGlobal("Event", MockEvent);
  installGlobal("MouseEvent", MockMouseEvent);
  installGlobal("KeyboardEvent", MockKeyboardEvent);
  installGlobal("FocusEvent", MockFocusEvent);
  installGlobal("ResizeObserver", MockResizeObserver);
  installGlobal("fetch", (...args: Parameters<typeof fetch>) =>
    mockFetchImpl(...args),
  );

  vi.resetModules();
  const reactMod = await import("react");
  const reactDomClientMod = await import("react-dom/client");
  const appMod = await import("./App");
  const chatHistoryMod = await import("./state/chatHistory");
  const persistenceMod = await import("./state/persistence");

  actFn = reactMod.act;
  createElementFn = reactMod.createElement;
  createRootFn = reactDomClientMod.createRoot;
  AppComp = appMod.default;
  loadSavedChatsFn = chatHistoryMod.loadSavedChats;
  saveChatFn = chatHistoryMod.saveChat;
  savePersistedStateFn = persistenceMod.savePersistedState;
  loadPersistedStateFn = persistenceMod.loadPersistedState;
});

afterAll(() => {
  for (const key of GLOBAL_KEYS) {
    const desc = savedDescriptors.get(key);
    if (desc) {
      Object.defineProperty(globalThis, key, desc);
    } else {
      Reflect.deleteProperty(globalThis, key);
    }
  }
});

beforeEach(() => {
  storageMap.clear();
  mockDocument.body.innerHTML = "";
  mockDocument.activeElement = mockDocument.body;
  mockFetchImpl = vi.fn<typeof fetch>(() =>
    Promise.reject(new TypeError("Offline in unit test")),
  );
  (window as unknown as { confirm: () => boolean }).confirm = () => true;
  container = mockDocument.createElement("div");
  mockDocument.body.appendChild(container);
  root = createRootFn(container as unknown as HTMLElement);
});

afterEach(async () => {
  await actFn(async () => {
    root.unmount();
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 24; i += 1) {
    await Promise.resolve();
  }
}

async function mountApp(): Promise<void> {
  await actFn(async () => {
    root.render(createElementFn(AppComp));
    await flushMicrotasks();
  });
}

async function clickEl(el: MockElement | null): Promise<void> {
  if (!el) {
    throw new Error("Expected element to click");
  }
  await actFn(async () => {
    el.click();
    await flushMicrotasks();
  });
}

function findButtonByText(text: string): MockElement | null {
  return (
    container
      .querySelectorAll("button")
      .find((btn) => btn.textContent.trim() === text) ?? null
  );
}

async function setControlValue(
  el: MockElement | null,
  nextValue: string,
): Promise<void> {
  if (!el) {
    throw new Error("Expected form control element");
  }
  await actFn(async () => {
    const proto = Object.getPrototypeOf(el) as object;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    desc?.set?.call(el, nextValue);
    el.dispatchEvent(new MockEvent("input", { bubbles: true }));
    el.dispatchEvent(new MockEvent("change", { bubbles: true }));
    await flushMicrotasks();
  });
}

function seedChat(
  id: string,
  requestText: string,
  aiInput: AiInput = { ok: true, points: [] },
  overrides?: Partial<PersistedState>,
): SavedChat {
  const persisted: PersistedState = {
    requestText,
    analysedText: requestText,
    aiInput,
    labelOverrides: {},
    briefEdits: {},
    replyPoints: [],
    spreadMode: "off",
    spreadRates: clonePreset(PRESETS.mid),
    ...overrides,
  };
  saveChatFn(id, {
    persisted,
    replyText: "",
    replyFeedback: null,
    briefVersion: "v2",
    selectedPointId: null,
  });
  return loadSavedChatsFn().find((chat) => chat.id === id)!;
}

describe("R3 App, state, reply UI, and intake bug reproductions", () => {
  it("R3-BUG-state-1: demo tour from the Home screen renders the results workspace during Steps 3 to 8", async () => {
    await mountApp();

    await clickEl(container.querySelector(".demo-launch-btn"));
    await clickEl(container.querySelector(".demo-tour-next-btn"));
    await clickEl(container.querySelector(".demo-tour-next-btn"));

    // Step 3 ("AI proposes, code verifies") after demo analysis completes.
    expect(
      container.querySelector('[data-tour="analysis-summary"]'),
    ).not.toBeNull();
  });

  it("R3-BUG-tour-demo-chat: finishing the guided tour must not create or overwrite any saved chat", async () => {
    seedChat("saved-chat-1", "Need an Android app for gym");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await clickEl(container.querySelector(".request-compact-tour"));

    // Step 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> Done (8 clicks).
    for (let step = 0; step < 8; step += 1) {
      await clickEl(container.querySelector(".demo-tour-next-btn"));
    }

    const chats = loadSavedChatsFn();
    expect(chats).toHaveLength(1);
    expect(chats[0]?.id).toBe("saved-chat-1");
    expect(chats[0]?.snapshot.persisted.requestText).toBe(
      "Need an Android app for gym",
    );
  });

  it("R3-BUG-state-4: reloading the page with a prior analysis does not duplicate the saved chat", async () => {
    const seeded = seedChat("orig-chat-1", "Need a 5 page bakery website.");
    savePersistedStateFn(seeded.snapshot.persisted);

    await mountApp();

    const chats = loadSavedChatsFn();
    expect(chats).toHaveLength(1);
    expect(chats[0]?.id).toBe("orig-chat-1");
  });

  it("R3-BUG-state-5: stale Home screen state in another tab does not overwrite newer chat edits in localStorage", async () => {
    seedChat("chat-a", "Bakery website v1");
    await mountApp();

    // Simulate Tab 2 saving newer brief edits for chat-a while Tab 1 sits on Home.
    seedChat("chat-a", "Bakery website v1", { ok: true, points: [] }, {
      briefEdits: { "deliverable:none": "Tab 2 latest edit" },
    });
    await actFn(async () => {
      window.dispatchEvent(new MockEvent("storage") as unknown as Event);
      await flushMicrotasks();
    });

    await clickEl(container.querySelector(".saved-chat-item"));

    const saved = loadSavedChatsFn().find((chat) => chat.id === "chat-a");
    expect(saved?.snapshot.persisted.briefEdits).toEqual({
      "deliverable:none": "Tab 2 latest edit",
    });
  });

  it.skip("R3-BUG-state-7: changing the Estimate preset on the Home screen does not overwrite the previous saved chat", async () => {
    seedChat("chat-a", "Original bakery website");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await clickEl(container.querySelector(".site-brand"));

    await setControlValue(
      container.querySelector(".request-textarea"),
      "New unanalysed draft B",
    );
    await setControlValue(
      container.querySelector("#landing-estimate-preset"),
      "studio",
    );

    const saved = loadSavedChatsFn().find((chat) => chat.id === "chat-a");
    expect(saved?.title).toBe("Original bakery website");
    expect(saved?.snapshot.persisted.requestText).toBe(
      "Original bakery website",
    );
  });

  it.skip("R3-BUG-state-8: cancelling re-analysis mid-flight preserves activeChatIdRef so later edits do not duplicate the chat", async () => {
    seedChat("chat-a", "Need a 5 page bakery website with online menu.", {
      ok: true,
      points: [
        {
          decision: "pages",
          value: "5 page",
          suggested_label: "confirmed",
          quotes: ["5 page"],
        },
      ],
    });
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await clickEl(container.querySelector(".request-compact-edit"));
    await clickEl(findButtonByText("Analyse message"));

    mockFetchImpl = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () =>
              reject(
                Object.assign(new Error("Aborted"), { name: "AbortError" }),
              ),
            { once: true },
          );
        }),
    );

    await clickEl(findButtonByText("Send and analyse"));
    await clickEl(findButtonByText("Cancel"));

    await setControlValue(
      container.querySelector("textarea[data-brief-line-key]"),
      "Edited line after cancel",
    );

    const chats = loadSavedChatsFn();
    expect(chats).toHaveLength(1);
    expect(chats[0]?.id).toBe("chat-a");
  });

  it("R3-BUG-state-9: custom Estimate rates and partial-analysis pass counts persist across reload", async () => {
    seedChat("chat-a", "Need a 5 page bakery website.", { ok: true, points: [] }, {
      spreadMode: "custom",
      spreadRates: {
        ...clonePreset(PRESETS.mid),
        name: "Custom (your rates)",
        dayRate: 4000,
      },
    });
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await clickEl(findButtonByText("Your estimate"));
    await setControlValue(container.querySelector("#spread-day-rate"), "6500");

    const updatedChat = loadSavedChatsFn().find((chat) => chat.id === "chat-a");
    expect(updatedChat?.snapshot.persisted.spreadRates.dayRate).toBe(6500);

    savePersistedStateFn({
      requestText: "Need a bakery website.",
      analysedText: "Need a bakery website.",
      aiInput: { ok: true, points: [], passes: { ok: 1, total: 2 } },
      labelOverrides: {},
      briefEdits: {},
      replyPoints: [],
      spreadMode: "off",
      spreadRates: clonePreset(PRESETS.mid),
    });
    const reloaded = loadPersistedStateFn();
    expect(
      reloaded.aiInput && reloaded.aiInput.ok ? reloaded.aiInput.passes : null,
    ).toEqual({ ok: 1, total: 2 });
    expect(storageMap.has(STORAGE_KEY)).toBe(true);
  });

  it("R3-BUG-state-10: switching saved chats clears the previous chat's removed-edit Undo state", async () => {
    seedChat("chat-a", "Build a modern website quickly");
    seedChat("chat-b", "Need a simple portfolio website.");
    await mountApp();

    const chatButtons = container.querySelectorAll(".saved-chat-item");
    const chatABtn =
      chatButtons.find((btn) =>
        btn.textContent.toLowerCase().includes("build a modern website quickly"),
      ) ?? null;
    await clickEl(chatABtn);

    await setControlValue(
      container.querySelector('textarea[data-brief-line-key="requirements:none"]'),
      "Custom requirement draft",
    );
    await setControlValue(container.querySelector("#reply-textarea"), "1b");
    await clickEl(findButtonByText("Apply reply"));
    expect(container.querySelector(".brief-removed-edits")).not.toBeNull();

    await clickEl(container.querySelector(".site-brand"));
    const chatBBtn =
      container
        .querySelectorAll(".saved-chat-item")
        .find((btn) =>
          btn.textContent.toLowerCase().includes("need a simple portfolio website"),
        ) ?? null;
    await clickEl(chatBBtn);

    expect(container.querySelector(".brief-removed-edits")).toBeNull();
  });

  it("R3-BUG-reply-1: clicking Ignore on an unmatched reply does not promote it into a Not understood warning", async () => {
    seedChat("chat-a", "Need a bakery website with menu.");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await setControlValue(
      container.querySelector("#reply-textarea"),
      "Also add Instagram feed",
    );
    await clickEl(findButtonByText("Apply reply"));

    const ignoreBtn =
      container
        .querySelectorAll(".unused-box button")
        .find((btn) => btn.textContent.trim() === "Ignore") ?? null;
    await clickEl(ignoreBtn);

    expect(
      container.querySelector(".reply-amber-callout:not(.reply-fallback-callout)"),
    ).toBeNull();
    expect(container.querySelector(".unresolved-box")).toBeNull();
    expect(container.textContent).not.toContain("Not understood");
    expect(container.textContent).not.toContain("Still open, not guessed");
  });

  it("R3-BUG-reply-5: switching to Show v1 preserves frozen question numbering when a decision was confirmed via Change label", async () => {
    seedChat(
      "chat-a",
      "Need a 5 page website with budget around 20k and 2 revisions.",
      {
        ok: true,
        points: [
          {
            decision: "budget",
            value: "around 20k",
            suggested_label: "unclear",
            quotes: ["around 20k"],
          },
        ],
      },
    );
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await setControlValue(container.querySelector("#reply-textarea"), "1b");
    await clickEl(findButtonByText("Apply reply"));

    // Confirm the unclear budget point in Evidence, then switch brief view to Show v1.
    await clickEl(container.querySelector(".point-override-btn"));
    await clickEl(findButtonByText("Show v1"));

    // Q5 must remain "How many rounds of changes?" (revisions), and "5a" must answer it.
    expect(container.querySelector("#question-5")?.textContent).toContain(
      "How many rounds of changes?",
    );
    await setControlValue(container.querySelector("#reply-textarea"), "5a");
    await clickEl(findButtonByText("Apply reply"));

    expect(container.querySelector(".reply-amber-callout")).toBeNull();
    expect(container.querySelector(".points-list")?.textContent).toContain(
      "Rounds of revisions",
    );
  });

  it("R3-BUG-reply-6: clicking Add to brief preserves Undo when a brief edit is removed", async () => {
    seedChat("chat-a", "Build a modern website quickly");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await setControlValue(
      container.querySelector('textarea[data-brief-line-key="requirements:none"]'),
      "Custom requirement draft",
    );
    await setControlValue(
      container.querySelector("#reply-textarea"),
      "Also add dark mode",
    );
    await clickEl(findButtonByText("Apply reply"));

    const addBtn =
      container
        .querySelectorAll(".unused-box button")
        .find((btn) => btn.textContent.trim() === "Add to brief") ?? null;
    await clickEl(addBtn);

    const removedBanner = container.querySelector(".brief-removed-edits");
    expect(removedBanner).not.toBeNull();
    const undoBtn =
      removedBanner
        ?.querySelectorAll("button")
        .find((btn) => btn.textContent.trim() === "Undo") ?? null;
    expect(undoBtn).not.toBeNull();
  });

  it("R3-BUG-reply-10: Undo after Ignore does not leave the fragment permanently ignored in ignoredReplyParts", async () => {
    seedChat("chat-a", "Build a modern website quickly");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await setControlValue(
      container.querySelector('textarea[data-brief-line-key="requirements:none"]'),
      "Custom requirement draft",
    );
    await setControlValue(
      container.querySelector("#reply-textarea"),
      "1b; also add dark mode",
    );
    await clickEl(findButtonByText("Apply reply"));

    const ignoreBtn =
      container
        .querySelectorAll(".unused-box button")
        .find((btn) => btn.textContent.trim() === "Ignore") ?? null;
    await clickEl(ignoreBtn);

    const undoBtn =
      container
        .querySelectorAll(".brief-removed-edits button")
        .find((btn) => btn.textContent.trim() === "Undo") ?? null;
    await clickEl(undoBtn);

    // Re-apply the restored reply text.
    await clickEl(findButtonByText("Apply reply"));

    const unusedBox = container.querySelector(".unused-box");
    expect(unusedBox).not.toBeNull();
    expect(unusedBox?.textContent).toContain("also add dark mode");
  });

  it("R3-BUG-api-8: valid requests passing preview intake are not blocked on Send and analyse when masking shrinks length below 15 chars", async () => {
    mockFetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ ok: true, points: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await mountApp();

    await setControlValue(
      container.querySelector(".request-textarea"),
      "Call 9876543210!",
    );
    await clickEl(findButtonByText("Analyse message"));
    await clickEl(findButtonByText("Send and analyse"));

    expect(mockFetchImpl).toHaveBeenCalled();
  });

  it("R3-BUG-open-3: ReplyBox provides a per-answer Undo control after applying a reply", async () => {
    seedChat("chat-a", "Need a bakery website.");
    await mountApp();

    await clickEl(container.querySelector(".saved-chat-item"));
    await setControlValue(container.querySelector("#reply-textarea"), "1b");
    await clickEl(findButtonByText("Apply reply"));

    const undoInReplyBox =
      container
        .querySelectorAll(".reply-box-card button")
        .find((btn) => /undo/i.test(btn.textContent)) ?? null;
    expect(undoInReplyBox).not.toBeNull();
  });
});
