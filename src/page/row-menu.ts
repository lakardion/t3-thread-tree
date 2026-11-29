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

const openers = new Map<string, () => void>();

/** Registers the opener of the menu of a stop. The returned function removes it only while it is still the stop's opener. */
export function registerMenu(stop: string, open: () => void): () => void {
  openers.set(stop, open);
  return () => {
    if (openers.get(stop) === open) openers.delete(stop);
  };
}

/** Opens the menu of a stop. False when the stop has none. */
export function openMenu(stop: string): boolean {
  const open = openers.get(stop);
  open?.();
  return !!open;
}
