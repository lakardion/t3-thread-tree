/** The element after `from` in `list` (before it when `back`), or undefined at an end or when `from` is not in the list. */
export function tabNext<T>(list: T[], from: T, back: boolean): T | undefined {
  const at = list.indexOf(from);
  return at < 0 ? undefined : list[at + (back ? -1 : 1)];
}

/**
 * Where focus goes when a Row menu closes. `openedBy` is how it opened: the `⋯` button or the key `m`.
 * `closedBy` is why it closed: Tab, Shift+Tab or anything else.
 * `trigger` is the default of the menu, the `⋯` button.
 */
export function closeFocus(
  openedBy: "trigger" | "key",
  closedBy: "tab" | "tab-back" | "other",
): "next" | "prev" | "stop" | "trigger" {
  if (closedBy === "tab") return "next";
  if (closedBy === "tab-back") return "prev";
  return openedBy === "key" ? "stop" : "trigger";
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

export type RowPinKind = "thread" | "run" | "lineage" | "lineage-root" | "key-one" | "header" | "milestone" | "rail";

/** The Pin cell of a row type. Nested rows, milestones and rails that are not a unit have none. */
export function rowPin(
  kind: RowPinKind,
  id: string | undefined,
  nested = false,
): { id: string; group?: true } | undefined {
  if (!id || nested || kind === "milestone") return undefined;
  return kind === "key-one" || kind === "lineage-root" ? { id, group: true } : { id };
}
