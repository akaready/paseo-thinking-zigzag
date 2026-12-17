import { Platform } from "react-native";

// This plugin typechecks without the DOM library. Declare only what this module uses.
interface Box {
  readonly left: number;
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
  readonly height: number;
}
interface DomElement {
  scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly parentElement: DomElement | null;
  readonly previousElementSibling: DomElement | null;
  readonly nextElementSibling: DomElement | null;
  readonly firstElementChild: DomElement | null;
  readonly children: ArrayLike<DomElement>;
  readonly innerText: string;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getBoundingClientRect(): Box;
  contains(other: unknown): boolean;
  closest(selector: string): DomElement | null;
  querySelector(selector: string): DomElement | null;
  querySelectorAll(selector: string): ArrayLike<DomElement>;
  dispatchEvent(event: unknown): boolean;
  focus(): void;
  appendChild(node: DomElement): unknown;
  remove(): void;
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void): void;
}
interface ImageElement extends DomElement {
  readonly complete: boolean;
  readonly naturalWidth: number;
  readonly currentSrc: string;
  readonly src: string;
}
interface KeyEvent {
  key: string;
  target?: unknown;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  preventDefault(): void;
  stopPropagation?(): void;
  stopImmediatePropagation?(): void;
}
interface ClickEvent extends KeyEvent {
  button: number;
  defaultPrevented: boolean;
}
type PointerListener = (event: { target: unknown }) => void;
interface StyleElement {
  textContent: string;
  remove(): void;
}
declare const document: {
  readonly activeElement: DomElement | null;
  querySelector(selector: string): DomElement | null;
  readonly head: { appendChild(element: StyleElement): void };
  readonly body: DomElement;
  querySelectorAll(selector: string): ArrayLike<DomElement>;
  createElement(tag: "style"): StyleElement;
  createElement(tag: "div"): DomElement;
  createRange(): { selectNodeContents(node: DomElement): void; getBoundingClientRect(): Box };
  addEventListener(type: "pointerdown", listener: PointerListener, capture: boolean): void;
  removeEventListener(type: "pointerdown", listener: PointerListener, capture: boolean): void;
  addEventListener(type: "click", listener: (event: ClickEvent) => void, capture: boolean): void;
  removeEventListener(type: "click", listener: (event: ClickEvent) => void, capture: boolean): void;
  addEventListener(type: "keydown", listener: (event: KeyEvent) => void, capture: boolean): void;
  removeEventListener(type: "keydown", listener: (event: KeyEvent) => void, capture: boolean): void;
};
declare function getSelection(): { isCollapsed: boolean; toString(): string } | null;
declare class WheelEvent {
  constructor(type: "wheel", init: { deltaY: number });
}
declare const localStorage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
declare class ResizeObserver {
  constructor(callback: () => void);
  observe(target: DomElement): void;
  disconnect(): void;
}
declare class MutationObserver {
  constructor(callback: () => void);
  observe(target: DomElement, options: { childList: boolean; subtree: boolean }): void;
  disconnect(): void;
}
declare function requestAnimationFrame(callback: () => void): number;
interface MouseMove {
  clientX: number;
  clientY: number;
  button?: number;
  preventDefault(): void;
}
declare const window: {
  addEventListener(type: "keydown" | "keyup", listener: (event: KeyEvent) => void): void;
  removeEventListener(type: "keydown" | "keyup", listener: (event: KeyEvent) => void): void;
  addEventListener(type: "mousedown" | "mousemove" | "mouseup", listener: (event: MouseMove) => void): void;
  removeEventListener(type: "mousedown" | "mousemove" | "mouseup", listener: (event: MouseMove) => void): void;
  addEventListener(type: "blur", listener: () => void): void;
  removeEventListener(type: "blur", listener: () => void): void;
};
declare function getComputedStyle(element: DomElement): {
  backgroundColor: string;
  borderLeftWidth: string;
};

const isWeb = Platform.OS === "web";
const CHAT_SCROLLER = '[data-testid="agent-chat-scroll"]';

/** The horizontal span of the chat holding this node, so overlays leave Paseo's sidebars clear. */
export function chatColumn(node: unknown): { left: number; width: number } | null {
  if (!isWeb || !node) return null;
  const scroller = (node as DomElement).closest(CHAT_SCROLLER);
  if (!scroller) return null;
  const { left, width } = scroller.getBoundingClientRect();
  return { left, width };
}

/**
 * Calls `onGone` once the chat holding `node` is no longer the one on screen: its scroller left the
 * page or is hidden, or the page moved to another address. Web only; returns the cleanup.
 */
export function watchChat(node: unknown, onGone: () => void): () => void {
  if (!isWeb || !node) return () => {};
  const scroller = (node as DomElement).closest(CHAT_SCROLLER) as unknown as
    | { isConnected: boolean; getClientRects(): ArrayLike<unknown> }
    | null;
  const address = location.href;
  const timer = setInterval(() => {
    const here = !scroller || (scroller.isConnected && scroller.getClientRects().length > 0);
    if (!here || location.href !== address) onGone();
  }, 150);
  return () => clearInterval(timer);
}

/** Test ID on every item row, so rows can find the other rows of their turn. */
export const ITEM_ROW_TEST_ID = "thinking-zigzag-item";

// Each item is its own timeline row, and a row cannot see its neighbors. So every row
// publishes its data here, and the row that draws a turn's line gathers the rest from the page.
const published = new Map<DomElement, { key: string; data: unknown }>();
const listeners = new Set<() => void>();
let frame = 0;

function changed() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    listeners.forEach((listener) => listener());
  });
}

/**
 * Shares this row's data with the row that draws its turn, under the key the agent's timeline
 * has for the item. Web only; returns the cleanup.
 */
export function publishItem(node: unknown, key: string, data: unknown): () => void {
  if (!isWeb || !node) return () => {};
  const row = node as DomElement;
  published.set(row, { key, data });
  changed();
  return () => {
    published.delete(row);
    changed();
  };
}

const USER_MESSAGE_TEST_ID = "user-message";
const AGENT_MESSAGE_TEST_ID = "assistant-message";
const ROW_ID = "data-history-row-id";
const MESSAGE_ID = "data-message-id";
const OPEN_ATTRIBUTE = "data-thinking-zigzag-open";

function isItemRow(element: DomElement) {
  return element.getAttribute("data-testid") === ITEM_ROW_TEST_ID;
}

/** One block of an agent message, which Paseo renders as its own row. It always stays in the chat. */
interface Prose {
  element: DomElement;
  messageId: string | null;
}

interface UserMark {
  user: DomElement;
}
type Found = DomElement | UserMark | Prose;
type NonUser = Exclude<Found, UserMark>;

function readProse(element: DomElement): Prose {
  const messageId = element.closest(`[${ROW_ID}]`)?.getAttribute(MESSAGE_ID) ?? null;
  return { element, messageId };
}

// Visits the item rows, user messages, and agent messages in `element`, in reading order or in
// reverse, until `visit` returns false. Returns false when it stopped.
function scan(element: DomElement, reverse: boolean, visit: (found: Found) => boolean): boolean {
  if (isItemRow(element)) return visit(element);
  const testId = element.getAttribute("data-testid");
  if (testId === USER_MESSAGE_TEST_ID) return visit({ user: element });
  if (testId === AGENT_MESSAGE_TEST_ID) return visit(readProse(element));
  const children = element.children;
  for (let step = 0; step < children.length; step += 1) {
    const child = children[reverse ? children.length - 1 - step : step]!;
    if (!scan(child, reverse, visit)) return false;
  }
  return true;
}

// Older history is virtualized: Paseo only mounts the rows near the viewport. A row it has not
// mounted still counts toward the list's height, so mounted rows that start after the list does,
// or end before it does, mean more rows lie beyond them.
function moreRowsBeyond(virtualRow: DomElement, forward: boolean) {
  const list = virtualRow.parentElement;
  if (!list) return false;
  const rows = Array.from(list.children).filter((child) => child.getAttribute("data-index") !== null);
  const edge = forward ? rows[rows.length - 1] : rows[0];
  if (!edge) return false;
  const outer = list.getBoundingClientRect();
  const inner = edge.getBoundingClientRect();
  return forward ? outer.bottom - inner.bottom > 1 : inner.top - outer.top > 1;
}

// Visits what sits before or after `row` in the chat, nearest first, until `visit` stops.
// Reports whether it stopped, met rows that are not mounted, or reached the end.
function walk(
  row: DomElement,
  scroller: DomElement,
  forward: boolean,
  visit: (found: Found) => boolean,
): "stopped" | "unmounted" | "end" {
  for (let ancestor: DomElement | null = row; ancestor && ancestor !== scroller; ) {
    let sibling = forward ? ancestor.nextElementSibling : ancestor.previousElementSibling;
    while (sibling) {
      if (!scan(sibling, !forward, visit)) return "stopped";
      sibling = forward ? sibling.nextElementSibling : sibling.previousElementSibling;
    }
    if (ancestor.getAttribute("data-index") !== null && moreRowsBeyond(ancestor, forward)) {
      return "unmounted";
    }
    ancestor = ancestor.parentElement;
  }
  return "end";
}

// Paseo names a message's rows after the message: its ID, `<ID>:segment:<n>` for later
// segments, or `assistant_<created>_<hash>_<n>` without an ID. They all share one key.
function messageKey(messageId: string) {
  const created = /^assistant_(\d+)_/.exec(messageId)?.[1];
  return created ? `created:${created}` : messageId.split(":segment:")[0]!;
}

/** Marks the row whose line is open, so it keeps the line while the turn changes. Web only. */
export function markRunOpen(node: unknown, open: boolean) {
  if (!isWeb || !node) return;
  const row = node as DomElement;
  if (open) row.setAttribute(OPEN_ATTRIBUTE, "true");
  else row.removeAttribute(OPEN_ATTRIBUTE);
  changed();
}

/** One item of a turn, in the order the turn produced them. Messages are never part of a line. */
export type Step<T> = { item: T };

// The row that draws a turn's line, keyed by what sits before the turn: a user message, or the
// row that ended the turn before it. A turn at the top of the chat has no key, so its leader is
// kept separately.
const leaders = new WeakMap<DomElement, DomElement>();
let leaderAtTop: DomElement | null = null;

/**
 * What the agent's timeline says about its turns, which the page does not show: an agent starts
 * turns on its own, when a background task or subagent finishes, with no user message between
 * them. Rows and messages go by their timeline keys: a tool call's ID, `thought:<text>`, a
 * message's ID, or `created:<ms>` for a message without one.
 */
export interface TurnMarks {
  /** The last row of each turn that has ended. */
  ends: Set<string>;
}

/** Measures every turn again, after the timeline has said something new about them. Web only. */
export function turnsChanged() {
  if (isWeb) changed();
}

/** One turn: what the agent did between two of the user's messages, up to where it ended. */
export interface Run<T> {
  /** Whether this row draws the turn's line. */
  leads: boolean;
  /** The turn's items in order, when this row leads. */
  steps: Step<T>[];
  /** Whether the turn starts above what is loaded, so steps are missing. */
  partial: boolean;
}

/**
 * Reports this row's turn now, whenever any row publishes, and whenever the timeline says more
 * about turns. The turn's first row draws its line, which keeps it in one place as the turn
 * grows. Messages stay in the chat; the line holds only the turn's thinking and tool calls.
 * An open line stays with its row. Reports null off the web, where each row is its own run.
 * Returns the cleanup.
 */
export function trackRun<T>(
  node: unknown,
  turns: () => TurnMarks | null,
  onChange: (run: Run<T> | null) => void,
) {
  const row = isWeb && node ? (node as DomElement) : null;
  const scroller = row?.closest(CHAT_SCROLLER);
  if (!row || !scroller) {
    onChange(null);
    return () => {};
  }
  const measure = () => {
    const marks = turns();
    const before: NonUser[] = [];
    const after: NonUser[] = [];
    let user: DomElement | null = null;
    const collectBefore = (next: Found) => {
      if ("user" in next) {
        user = next.user;
        return false;
      }
      before.push(next);
      return true;
    };
    const collectAfter = (next: Found) => {
      if ("user" in next) return false;
      after.push(next);
      return true;
    };
    const reached = walk(row, scroller, false, collectBefore);
    walk(row, scroller, true, collectAfter);
    const at = before.length;
    const span = [...before.reverse(), row, ...after];

    // The span between two user messages holds every turn the agent started on its own there.
    // This row's turn runs from the row after the previous turn's last one to its own last one.
    // A message split into several rows shares one key, so the last of them is the turn's end.
    const keys = span.map((found) =>
      "element" in found
        ? found.messageId && messageKey(found.messageId)
        : published.get(found)?.key,
    );
    const endsTurn = (index: number) => {
      const key = keys[index];
      return !!key && !!marks?.ends.has(key) && keys.lastIndexOf(key) === index;
    };
    let first = at;
    while (first > 0 && !endsTurn(first - 1)) first -= 1;
    let last = at;
    while (last < span.length - 1 && !endsTurn(last)) last += 1;
    const turn = span.slice(first, last + 1);
    const previous = first > 0 ? span[first - 1]! : null;
    const boundary = previous ? ("element" in previous ? previous.element : previous) : user;
    const start = previous ? "stopped" : reached;

    // The line belongs to one row of the turn, and keeps that row while it stays mounted: Paseo
    // mounts an earlier row of the same turn as history scrolls in, and re-electing the first row
    // would make the line jump, revealing one and hiding the other. An open line pins its row too.
    const rows = turn.filter((found): found is DomElement => !("element" in found));
    const open = rows.find((member) => member.getAttribute(OPEN_ATTRIBUTE) === "true");
    let leader = open;
    if (!leader && start !== "unmounted") {
      const pinned = boundary ? leaders.get(boundary) : leaderAtTop;
      leader = pinned && rows.includes(pinned) ? pinned : rows[0];
    }
    if (leader) {
      if (boundary) leaders.set(boundary, leader);
      else leaderAtTop = leader;
    }
    const leads = leader === row;
    if (!leads) return onChange({ leads, steps: [], partial: false });

    const steps = rows.flatMap((found): Step<T>[] => {
      const item = published.get(found);
      return item ? [{ item: item.data as T }] : [];
    });
    onChange({ leads, steps, partial: start !== "stopped" });
  };
  listeners.add(measure);
  changed();
  return () => {
    listeners.delete(measure);
  };
}

// Paseo pads its rows unevenly, and with space that shows nothing, so a line measures the
// content around it instead of the rows.
function isPainted(element: DomElement) {
  const color = getComputedStyle(element).backgroundColor;
  return color !== "transparent" && !/,\s*0\)$/.test(color);
}

/** Where a row's visible content starts and ends, and where its hover-only controls end. */
interface Bounds {
  top: number;
  bottom: number;
  reservedBottom: number;
}

function visibleBounds(row: DomElement): Bounds | null {
  const box = row.getBoundingClientRect();
  if (!box.height) return null;
  const agent = row.querySelector(`[data-testid="${AGENT_MESSAGE_TEST_ID}"]`);
  if (agent) {
    const range = document.createRange();
    range.selectNodeContents(agent);
    const text = range.getBoundingClientRect();
    if (text.height) return { top: text.top, bottom: text.bottom, reservedBottom: text.bottom };
  }
  // A user message shows its bubble; the row of buttons under it appears only on hover, and a
  // line must not cover it.
  const user = row.querySelector(`[data-testid="${USER_MESSAGE_TEST_ID}"]`);
  const bubble = user && Array.from(user.querySelectorAll("*")).find(isPainted);
  if (user && bubble) {
    const shown = bubble.getBoundingClientRect();
    return { top: shown.top, bottom: shown.bottom, reservedBottom: user.getBoundingClientRect().bottom };
  }
  if (isItemRow(row) || row.querySelector(`[data-testid="${ITEM_ROW_TEST_ID}"]`)) return null;
  return { top: box.top, bottom: box.bottom, reservedBottom: box.bottom };
}

/** Room a line keeps below hover-only controls above it: half its height, and a little more. */
const CONTROLS_CLEARANCE = 18;

/**
 * Distances from the middle of `line` to the nearest content shown above and below its row, and
 * the least distance above that keeps the line clear of controls shown on hover.
 */
export interface Clearance {
  above: number | null;
  below: number | null;
  leastAbove: number;
}

/** Web only; null elsewhere. */
export function measureClearance(node: unknown, line: unknown): Clearance | null {
  if (!isWeb || !node || !line) return null;
  const own = (node as DomElement).closest(`[${ROW_ID}]`);
  const scroller = own?.closest(CHAT_SCROLLER);
  if (!own || !scroller) return null;
  const rows = Array.from(scroller.querySelectorAll(`[${ROW_ID}]`));
  const index = rows.indexOf(own);
  const box = (line as DomElement).getBoundingClientRect();
  const middle = box.top + box.height / 2;
  let above: number | null = null;
  let leastAbove = 0;
  for (let i = index - 1; i >= 0 && above === null; i -= 1) {
    const bounds = visibleBounds(rows[i]!);
    if (!bounds) continue;
    above = middle - bounds.bottom;
    leastAbove = bounds.reservedBottom - bounds.bottom + CONTROLS_CLEARANCE;
  }
  let below: number | null = null;
  for (let i = index + 1; i < rows.length && below === null; i += 1) {
    const bounds = visibleBounds(rows[i]!);
    if (bounds) below = bounds.top - middle;
  }
  return { above, below, leastAbove };
}

// Content around a line changes size as messages stream in, and while Paseo scrolls through
// history. Watchers hear about it once the chat's content has stopped resizing, so a line never
// adjusts to a layout Paseo is still moving.
const LAYOUT_SETTLE_MS = 150;
const layoutWatchers = new Set<() => void>();
const watchedContent = new Set<DomElement>();
let layoutTimer: ReturnType<typeof setTimeout> | null = null;
let contentObserver: ResizeObserver | null = null;

function layoutChanged() {
  if (layoutTimer) clearTimeout(layoutTimer);
  layoutTimer = setTimeout(() => {
    layoutTimer = null;
    layoutWatchers.forEach((watcher) => watcher());
  }, LAYOUT_SETTLE_MS);
}

/** Calls `watcher` soon and whenever the chat's content settles after resizing. Web only. */
export function watchLayout(node: unknown, watcher: () => void): () => void {
  const content = isWeb && node ? (node as DomElement).closest(CHAT_SCROLLER)?.firstElementChild : null;
  if (!content) return () => {};
  contentObserver ??= new ResizeObserver(layoutChanged);
  if (!watchedContent.has(content)) {
    watchedContent.add(content);
    contentObserver.observe(content);
  }
  layoutWatchers.add(watcher);
  layoutChanged();
  return () => {
    layoutWatchers.delete(watcher);
  };
}

// With Chat display set to "Collapse turns", Paseo puts a finished turn's rows behind a "View turn
// details" row whenever the turn has a message before its last one, and this plugin's line goes
// with them. The line is that summary already, so every such turn is opened and its Paseo row
// hidden. Plugins have no API for this. Paseo keeps which turns are open in the chat's own state,
// which only its row component can reach: the component's props say whether the turn is open and
// carry the function that opens one. A row is hidden only once Paseo says its turn is open, so a
// Paseo release that changes these props leaves its own row in place rather than an empty turn.
const TURN_SUMMARY_TEST_ID = "turn-summary";
const TURN_OPEN_ATTRIBUTE = "data-thinking-zigzag-turn-open";
// Paseo draws an opened turn's rows as details: indented, beside a rule down their left. A turn
// opened here is no disclosure, so those rows are marked and a stylesheet lines them up with the
// rest. Each row is measured once; the rows of a turn follow its "View turn details" row.
const TURN_ROW_ATTRIBUTE = "data-thinking-zigzag-turn-row";
const measuredRows = new WeakSet<DomElement>();

function markTurnRows(host: DomElement) {
  for (let row = host.nextElementSibling; row; row = row.nextElementSibling) {
    if (!measuredRows.has(row)) {
      measuredRows.add(row);
      const level = row.firstElementChild?.firstElementChild;
      if (level && getComputedStyle(level).borderLeftWidth !== "0px") row.setAttribute(TURN_ROW_ATTRIBUTE, "");
    }
    if (row.getAttribute(TURN_ROW_ATTRIBUTE) === null) return;
  }
}

interface TurnSummaryProps {
  item?: { kind?: unknown; hostId?: unknown; expanded?: unknown };
  onExpandedChange?: unknown;
}
interface Fiber {
  return: Fiber | null;
  alternate: Fiber | null;
  memoizedProps: TurnSummaryProps | null;
}

// The turns each chat has been asked to open, by the chat's own function for opening one. A turn
// is asked for once: asking again would only make Paseo draw the chat again.
const askedOpen = new WeakMap<object, Set<string>>();

function openCollapsedTurns() {
  const chats = new Set<DomElement>();
  for (const summary of Array.from(document.querySelectorAll(`[data-testid="${TURN_SUMMARY_TEST_ID}"]`))) {
    const key = Object.keys(summary).find((name) => name.startsWith("__reactFiber$"));
    let fiber = key ? (summary as unknown as Record<string, Fiber | null>)[key] : null;
    while (fiber && fiber.memoizedProps?.item?.kind !== "turn_summary") fiber = fiber.return;
    const { item, onExpandedChange } = fiber?.memoizedProps ?? {};
    if (typeof item?.hostId !== "string" || typeof onExpandedChange !== "function") continue;
    const asked = askedOpen.get(onExpandedChange) ?? new Set<string>();
    askedOpen.set(onExpandedChange, asked);
    const open = (hostId: string | null | undefined) => {
      if (!hostId || asked.has(hostId)) return;
      asked.add(hostId);
      onExpandedChange(hostId, true);
    };
    // React keeps two copies of a component's props and the row can hold the older one. A turn
    // only ever goes from closed to open here, so either copy saying open means it is.
    const isOpen = [fiber, fiber?.alternate].some((copy) => copy?.memoizedProps?.item?.expanded === true);
    const host = summary.closest(`[${ROW_ID}]`);
    if (isOpen && host) {
      host.setAttribute(TURN_OPEN_ATTRIBUTE, "");
      markTurnRows(host);
    } else open(item.hostId);

    // A turn hangs off the user message that started it. Asking for the chat's other turns ahead
    // of time means that when one ends, Paseo never takes its rows away, so its line stays put.
    const chat = summary.closest(CHAT_SCROLLER);
    if (!chat || chats.has(chat)) continue;
    chats.add(chat);
    for (const user of Array.from(chat.querySelectorAll(`[data-testid="${USER_MESSAGE_TEST_ID}"]`))) {
      open(user.closest(`[${ROW_ID}]`)?.getAttribute(ROW_ID));
    }
  }
}

/**
 * Removes the gap Paseo leaves below every timeline row from item rows, so a turn takes only the
 * space its line needs. A stylesheet rule, because Paseo adds the gap again whenever a row gets
 * a new neighbor. The gap sits on Paseo's row wrapper, two levels above the plugin's view: a margin
 * in the chat, and padding inside a turn Paseo folds under "View turn details". Inside such a turn
 * Paseo adds a level between the two, so the gap is one level further up.
 * Also adds the stylesheet that folds messages, and opens the turns Paseo collapses. Web only;
 * returns the cleanup.
 */
export function installStyles(): () => void {
  if (!isWeb) return () => {};
  const style = document.createElement("style");
  style.textContent = `
    :has(> * > [data-testid="${ITEM_ROW_TEST_ID}"]) { margin-bottom: 0 !important; padding-bottom: 0 !important; }
    [${ROW_ID}]:has([data-testid="${ITEM_ROW_TEST_ID}"]) > * { margin-bottom: 0 !important; padding-bottom: 0 !important; }
    [id^="zigzag-part-"]:hover {
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;
    }
    [${ROW_ID}][${TURN_OPEN_ATTRIBUTE}] { height: 0 !important; overflow: hidden !important; visibility: hidden !important; }
    [${ROW_ID}][${TURN_ROW_ATTRIBUTE}] > * > * { margin-left: 0 !important; padding-left: 0 !important; border-left-width: 0 !important; }
  `;
  document.head.appendChild(style);
  // Rows mount as a chat opens, as history scrolls in, and as a turn ends. The observer runs
  // before the page is drawn, so a turn is opened before its "View turn details" row shows.
  const turns = new MutationObserver(openCollapsedTurns);
  turns.observe(document.body, { childList: true, subtree: true });
  openCollapsedTurns();
  return () => {
    turns.disconnect();
    style.remove();
    contentObserver?.disconnect();
    contentObserver = null;
    watchedContent.clear();
    if (layoutTimer) clearTimeout(layoutTimer);
    layoutTimer = null;
  };
}

/** A small preference string kept on this client. Empty off the web. */
export function readSetting(key: string): string | null {
  if (!isWeb) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Lifts the plugin's chat row above later rows while a dropdown is open. Web only. */
export function raisePluginRow(node: unknown, raised: boolean): void {
  if (!isWeb || !node) return;
  const row = (node as DomElement).closest(`[${ROW_ID}]`) as
    | (DomElement & { style: { position: string; zIndex: string } })
    | null;
  if (!row) return;
  row.style.position = raised ? "relative" : "";
  row.style.zIndex = raised ? "9999" : "";
}

export function writeSetting(key: string, value: string): void {
  if (!isWeb) return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable; preferences then last for the session only.
  }
}

/** Calls `onOutside` when a press starts outside `node` and `ignore`. Web only; returns the unsubscribe. */
export function onPressOutside(node: unknown, onOutside: () => void, ignore?: unknown[]): () => void {
  if (!isWeb || !node) return () => {};
  const element = node as DomElement;
  const ignored = (ignore ?? []).filter(Boolean) as DomElement[];
  const listener: PointerListener = (event) => {
    if (!element.contains(event.target) && !ignored.some((item) => item.contains(event.target))) onOutside();
  };
  document.addEventListener("pointerdown", listener, true);
  return () => document.removeEventListener("pointerdown", listener, true);
}

// Paseo's web chat follows new output while it sits at the bottom. It stops following when an
// upward wheel is followed by a scroll up, and follows again after a scroll down that lands on
// the bottom. Plugins have no API for this, so holding replays the first gesture, and releasing
// waits for new output and replays the second, which is the same jump following would make.
const FOLLOWING_PX = 64; // Paseo's AUTO_SCROLL_BOTTOM_THRESHOLD_PX
const NUDGE_PX = 2;

let holds = 0;
let paused: { scroller: DomElement; top: number } | null = null;
let resumeTimer: ReturnType<typeof setTimeout> | null = null;
let awaitingOutput: ResizeObserver | null = null;

function distanceFromBottom(scroller: DomElement): number {
  return scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
}

function followOnNextOutput(scroller: DomElement, top: number) {
  const content = scroller.firstElementChild;
  // Far from the bottom, Paseo's own jump-to-latest button is the way back.
  if (!content || distanceFromBottom(scroller) > FOLLOWING_PX) return;
  const observer = new ResizeObserver(() => {
    // The reader scrolled away, so they are no longer following.
    if (Math.abs(scroller.scrollTop - top) > NUDGE_PX) return observer.disconnect();
    if (distanceFromBottom(scroller) <= NUDGE_PX) return;
    observer.disconnect();
    scroller.scrollTop = scroller.scrollHeight;
  });
  awaitingOutput = observer;
  observer.observe(content);
}

// The chat's content while a line is open. Paseo scrolls to the bottom on growth whenever it is
// following, and a chat that cannot scroll up yet never stops following, so the nudge alone
// misses it. Paseo's scroll runs in the next frame; this puts the position back after it.
let guard: { scroller: DomElement; observer: ResizeObserver } | null = null;

function holdPosition(scroller: DomElement) {
  if (guard?.scroller === scroller) return;
  guard?.observer.disconnect();
  guard = null;
  const content = scroller.firstElementChild;
  if (!content) return;
  const observer = new ResizeObserver(() => {
    const top = scroller.scrollTop;
    requestAnimationFrame(() => {
      if (Math.abs(scroller.scrollTop - top) > 0.5) scroller.scrollTop = top;
    });
  });
  observer.observe(content);
  guard = { scroller, observer };
}

function releasePosition() {
  guard?.observer.disconnect();
  guard = null;
}

/**
 * Keeps the chat from following new output while any line is open, if it was following. The
 * returned release takes the collapse duration: once the last line has finished closing, the
 * chat follows the next output again, unless the reader scrolled since. Web only.
 */
export function holdChatScroll(node: unknown): (closeMs: number) => void {
  if (!isWeb || !node) return () => {};
  holds += 1;
  awaitingOutput?.disconnect();
  awaitingOutput = null;
  const scroller = (node as DomElement).closest(CHAT_SCROLLER);
  if (resumeTimer) {
    // Another line is still closing, so the chat is still paused.
    clearTimeout(resumeTimer);
    resumeTimer = null;
  } else if (
    !paused &&
    scroller &&
    scroller.scrollTop >= NUDGE_PX &&
    distanceFromBottom(scroller) <= FOLLOWING_PX
  ) {
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
    scroller.scrollTop -= NUDGE_PX;
    paused = { scroller, top: scroller.scrollTop };
  }
  if (scroller) holdPosition(scroller);

  let released = false;
  return (closeMs) => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds > 0) return;
    if (!paused) return releasePosition();
    const { scroller: pausedScroller, top } = paused;
    if (Math.abs(pausedScroller.scrollTop - top) > NUDGE_PX) {
      paused = null;
      return releasePosition();
    }
    resumeTimer = setTimeout(() => {
      resumeTimer = null;
      paused = null;
      releasePosition();
      // Collapsing can clamp the view to the new bottom, which moves it without the reader.
      followOnNextOutput(pausedScroller, pausedScroller.scrollTop);
    }, closeMs);
  };
}

const ZOOM_KEYS = ["+", "=", "-", "_", "0"];
const LIGHTBOX_KEYS = ["ArrowLeft", "ArrowRight", "Escape", "+", "=", "-", "_", "0"];

/** Calls `handler` with each lightbox key pressed while the window has focus. Web only; returns the cleanup. */
export function onKeys(handler: (key: string) => void): () => void {
  if (!isWeb) return () => {};
  const listener = (event: KeyEvent) => {
    if (event.altKey) return;
    // Cmd or Ctrl with + - 0 zooms the image instead of the page; other shortcuts keep working.
    const command = event.ctrlKey || event.metaKey;
    if (command && !ZOOM_KEYS.includes(event.key)) return;
    if (LIGHTBOX_KEYS.includes(event.key)) {
      event.preventDefault();
      handler(event.key);
    }
  };
  window.addEventListener("keydown", listener);
  return () => window.removeEventListener("keydown", listener);
}

/**
 * Holding Space turns a drag into a pan, like a design tool. `onHeld` reports whether Space is down,
 * and `pan` gets each drag step's movement. Web only; returns the cleanup.
 */
export function onSpacePan(onHeld: (held: boolean) => void, pan: (dx: number, dy: number) => void): () => void {
  if (!isWeb) return () => {};
  let held = false;
  let last: { x: number; y: number } | null = null;
  const set = (value: boolean) => {
    if (held === value) return;
    held = value;
    if (!value) last = null;
    onHeld(value);
  };
  const down = (event: KeyEvent) => {
    if (event.key !== " ") return;
    event.preventDefault();
    set(true);
  };
  const up = (event: KeyEvent) => {
    if (event.key === " ") set(false);
  };
  const press = (event: MouseMove) => {
    if (!held) return;
    event.preventDefault();
    last = { x: event.clientX, y: event.clientY };
  };
  const move = (event: MouseMove) => {
    if (!held || !last) return;
    pan(event.clientX - last.x, event.clientY - last.y);
    last = { x: event.clientX, y: event.clientY };
  };
  const release = () => {
    last = null;
  };
  const lost = () => set(false);
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("mousedown", press);
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", release);
  window.addEventListener("blur", lost);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("mousedown", press);
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", release);
    window.removeEventListener("blur", lost);
  };
}

// A disabled button cannot take focus, so it is not a stop.
const FOCUSABLE = '[tabindex="0"], button:not(:disabled), a[href], input:not(:disabled)';

/**
 * Moves focus into a dialog and keeps Tab inside it. The returned cleanup gives focus back to the
 * element that held it, or to the one matching `returnTo` when that element has since been replaced.
 */
export function trapFocus(container: unknown, returnTo: string): () => void {
  if (!isWeb || !container) return () => {};
  const box = container as DomElement;
  const before = document.activeElement;
  box.focus();
  const listener = (event: KeyEvent) => {
    if (event.key !== "Tab") return;
    const stops = Array.from(box.querySelectorAll(FOCUSABLE));
    if (!stops.length) {
      event.preventDefault();
      return box.focus();
    }
    const at = stops.findIndex((node) => node === document.activeElement);
    const next = stops[(at + (event.shiftKey ? stops.length - 1 : 1)) % stops.length];
    // Wrap at either end, and pull focus back in when it sits on the dialog itself.
    if (at === -1 || (event.shiftKey ? at === 0 : at === stops.length - 1)) {
      event.preventDefault();
      next.focus();
    }
  };
  box.addEventListener("keydown", listener);
  return () => {
    box.removeEventListener("keydown", listener);
    const connected = before && (before as unknown as { isConnected?: boolean }).isConnected;
    (connected ? before : document.querySelector(returnTo))?.focus();
  };
}

/** A screenshot in the chat: an image the page already shows (`src`), or a file the daemon reads (`path`). */
export interface Shot {
  key: string;
  /** What assistive tech calls the image, and what focus returns to when the viewer closes. */
  label: string;
  src?: string;
  path?: string;
  cwd?: string;
}

const LAYER_ATTRIBUTE = "data-thinking-zigzag-lightbox";
const SHOT_PATH = "data-zigzag-shot";
const SHOT_CWD = "data-zigzag-cwd";
/** Props for an element that stands for a file screenshot, so the chat's gallery can find it. */
export function shotAttributes(path: string, cwd: string) {
  return { zigzagShot: path, zigzagCwd: cwd };
}
/** Smaller than this is an avatar, an icon or a badge, not a screenshot. */
const MIN_SHOT_PX = 80;
/** What a click on an image leaves alone: a link or a control that does something of its own. */
const CONTROL = 'a[href], button, [role="button"], [role="link"], input, textarea, select, [contenteditable="true"]';

/** The image under `target` when it is a screenshot in the chat: not the plugin's own, not in a control. */
function chatImage(target: unknown): ImageElement | null {
  const start = target as DomElement | null;
  if (!start || typeof start.closest !== "function") return null;
  const img = start.closest("img") as ImageElement | null;
  if (!img || !img.closest(CHAT_SCROLLER)) return null;
  if (img.closest(`[data-testid="${ITEM_ROW_TEST_ID}"], [${LAYER_ATTRIBUTE}]`)) return null;
  // Paseo draws its own chat images as role="button"; any other control keeps its own click.
  const control = img.closest(CONTROL);
  if (control && control !== img) return null;
  const { width, height } = img.getBoundingClientRect();
  if (width < MIN_SHOT_PX || height < MIN_SHOT_PX || !img.complete || !img.naturalWidth) return null;
  return img.currentSrc || img.src ? img : null;
}

function imageShot(img: ImageElement): Shot {
  const src = img.currentSrc || img.src;
  return { key: "src:" + src, label: img.getAttribute("aria-label") || img.getAttribute("alt") || "Image", src };
}

/** Every screenshot the chat holding `node` has on the page now, in reading order, each once. */
export function chatShots(node: unknown): Shot[] {
  if (!isWeb || !node) return [];
  const scroller = (node as DomElement).closest(CHAT_SCROLLER);
  if (!scroller) return [];
  const shots = new Map<string, Shot>();
  for (const element of Array.from(scroller.querySelectorAll(`img, [${SHOT_PATH}]`))) {
    const path = element.getAttribute(SHOT_PATH);
    const shot = path
      ? { key: "path:" + path, label: "Show screenshot " + path, path, cwd: element.getAttribute(SHOT_CWD) ?? "" }
      : chatImage(element) && imageShot(element as ImageElement);
    if (shot && !shots.has(shot.key)) shots.set(shot.key, shot);
  }
  return [...shots.values()];
}

/** A container for the viewer, outside Paseo's own layout. Web only. */
export function createLayer(): { node: unknown; remove(): void } | null {
  if (!isWeb) return null;
  const node = document.createElement("div");
  node.setAttribute(LAYER_ATTRIBUTE, "");
  document.body.appendChild(node);
  return { node, remove: () => node.remove() };
}

/**
 * One click handler for every screenshot in the chat. It runs before Paseo's own, which would open
 * its own viewer, and leaves links, buttons and a text selection alone. Web only; returns the cleanup.
 */
export function installShotClicks(
  open: (shots: Shot[], index: number, anchor: unknown) => boolean,
): () => void {
  if (!isWeb) return () => {};
  const launch = (img: ImageElement, event: KeyEvent) => {
    const shot = imageShot(img);
    const shots = chatShots(img);
    // When the viewer cannot open, the click stays Paseo's.
    if (!open(shots, Math.max(0, shots.findIndex((one) => one.key === shot.key)), img)) return;
    event.preventDefault();
    event.stopPropagation?.();
    event.stopImmediatePropagation?.();
  };
  const plain = (event: KeyEvent) => !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey);
  const onClick = (event: ClickEvent) => {
    if (event.defaultPrevented || event.button !== 0 || !plain(event)) return;
    const img = chatImage(event.target);
    if (!img) return;
    // Letting go of a text selection on top of an image is not a click on it.
    const selection = getSelection();
    if (selection && !selection.isCollapsed && selection.toString()) return;
    launch(img, event);
  };
  // Paseo's images take the keyboard too, as buttons.
  const onKey = (event: KeyEvent) => {
    if ((event.key !== "Enter" && event.key !== " ") || !plain(event)) return;
    const img = chatImage(event.target);
    if (img && img === event.target) launch(img, event);
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
  return () => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
  };
}
