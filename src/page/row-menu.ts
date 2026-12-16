import type { MouseEvent } from "react";

/** The element after `from` in `list` (before it when `back`), or undefined at an end or when `from` is not in the list. */
export function tabNext<T>(list: T[], from: T, back: boolean): T | undefined {
  const at = list.indexOf(from);
  return at < 0 ? undefined : list[at + (back ? -1 : 1)];
}

/**
 * Where focus goes when a Row menu closes. `openedBy` is how it opened: the `⋯` button or the key `m`.
 * `closedBy` is why it closed: Tab, Shift+Tab, a press outside or anything else.
 * `trigger` is the default of the menu: the `⋯` button, or no move after a press outside, which can open the next menu.
 */
export function closeFocus(
  openedBy: "trigger" | "key",
  closedBy: "tab" | "tab-back" | "outside" | "other",
): "next" | "prev" | "stop" | "trigger" {
  if (closedBy === "tab") return "next";
  if (closedBy === "tab-back") return "prev";
  return openedBy === "key" && closedBy !== "outside" ? "stop" : "trigger";
}

const rowOf = (el: Element) => el.closest(".group\\/row");

/** The main stop of the row that holds `el`: its title or its header. */
export const mainStop = (el: Element): HTMLElement | null =>
  rowOf(el)?.querySelector<HTMLElement>("[data-stop]:not([data-fold])") ?? null;

/** Opens the items of the row under a right-click. With no row, no `⋯`, or a chip that took the event, it does nothing. */
export function rowContextMenu(e: MouseEvent) {
  if (e.defaultPrevented || !(e.target instanceof Element)) return;
  const button = rowOf(e.target)?.querySelector("[data-row-menu]");
  if (button) pointerOpeners.get(button)?.(e);
}

function registry() {
  const map = new Map<string, () => void>();
  return {
    /** Registers the action of a stop. The returned function removes it only while it is still the stop's action. */
    register: (stop: string, fn: () => void): (() => void) => {
      map.set(stop, fn);
      return () => {
        if (map.get(stop) === fn) map.delete(stop);
      };
    },
    /** Runs the action of a stop. False when the stop has none. */
    run: (stop: string): boolean => {
      const fn = map.get(stop);
      fn?.();
      return !!fn;
    },
  };
}

const menus = registry();
const pins = registry();
const graphs = registry();

/** The opener of the row items at the pointer, by the `⋯` button of the row. A stop can show in two sections, a button cannot. */
export const pointerOpeners = new WeakMap<Element, (e: MouseEvent) => void>();

/** Registers the opener of the menu of a stop. The returned function removes it only while it is still the stop's opener. */
export const registerMenu = menus.register;

/** Opens the menu of a stop. False when the stop has none. */
export const openMenu = menus.run;

/** Registers the pin toggle of a stop. */
export const registerPin = pins.register;

/** Toggles the pin of a stop. False when the stop has none. */
export const pinStop = pins.run;

/** Registers the PR graph opener of a stop. */
export const registerGraph = graphs.register;

/** Opens the PR graph of a stop. False when the stop has none. */
export const graphStop = graphs.run;

/** The row a stop acts for: the fold stop of a Lineage root row acts for its row. */
export const rowStop = (stop: string): string => (stop.startsWith("fold:") ? stop.slice(5) : stop);

export const pinLabel = (pinned: boolean, group: boolean): string =>
  `${pinned ? "Unpin" : "Pin"}${group ? " group" : ""}`;

export type RowPinKind = "thread" | "run" | "lineage" | "lineage-root" | "header" | "milestone" | "rail";

/** The Pin cell of a row type. Nested rows, milestones and rails that are not a unit have none. */
export function rowPin(
  kind: RowPinKind,
  id: string | undefined,
  nested = false,
): { id: string; group?: true } | undefined {
  if (!id || nested || kind === "milestone") return undefined;
  return kind === "lineage-root" ? { id, group: true } : { id };
}
