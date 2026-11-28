/** The parts of a `KeyboardEvent` that the Up next keys read. */
export type UpNextKeyEvent = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey">;

/** Where focus is: on a row, in the issue key link of a row, or elsewhere. */
export type UpNextFocus = "row" | "link" | "other";

/** The action of a key press in the Up next window, or null when the window does nothing. */
export function upNextKey(
  e: UpNextKeyEvent,
  focus: UpNextFocus,
  hasTarget: boolean,
): "down" | "up" | "open" | "next" | "hide" | null {
  if (e.metaKey || e.ctrlKey || e.altKey || focus === "link") return null;
  switch (e.key) {
    case "j":
    case "ArrowDown":
      return "down";
    case "k":
    case "ArrowUp":
      return "up";
    case "Enter":
    case " ":
      return focus === "row" ? "open" : null;
    case "n":
      return hasTarget ? "next" : null;
    case "Escape":
      return "hide";
    default:
      return null;
  }
}

/** The row `dir` steps from `cur`, with no wrap. With no row in focus, the first row. Null with no rows. */
export function stepRow(ids: readonly string[], cur: string | null, dir: 1 | -1): string | null {
  const i = cur === null ? -1 : ids.indexOf(cur);
  if (i < 0) return ids[0] ?? null;
  return ids[Math.min(ids.length - 1, Math.max(0, i + dir))];
}

/** The row that takes focus when the window gets focus from the key: the target, else the first row. Null means Open next. */
export const entryRow = (ids: readonly string[], targetId: string | null): string | null =>
  targetId !== null && ids.includes(targetId) ? targetId : (ids[0] ?? null);

/**
 * The row that keeps focus after a new list: the same row, else the row now at its old index, else the last row.
 * Null means Open next.
 */
export function keptRow(prev: readonly string[], next: readonly string[], cur: string): string | null {
  if (next.includes(cur)) return cur;
  return next[Math.min(Math.max(0, prev.indexOf(cur)), next.length - 1)] ?? null;
}
