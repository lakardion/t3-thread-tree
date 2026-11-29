/** The visible stops of a list in DOM order. A row that is inert or in closing content is not a stop. */
export function stopsIn(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("[data-stop]")].filter(
    (el) => !el.closest("[inert], [data-slot=collapsible-content][data-state=closed]") && el.checkVisibility(),
  );
}

/** The index after a move of `dir`, or null at an end. */
export function nextStop(len: number, at: number, dir: 1 | -1): number | null {
  const n = at + dir;
  return n < 0 || n >= len ? null : n;
}

/** The index to focus once the last stop left: the same id nearest its old index, else the old index, else -1. */
export function refocusIndex(ids: string[], last: { id: string; index: number }): number {
  let best = -1;
  ids.forEach((id, i) => {
    if (id === last.id && (best < 0 || Math.abs(i - last.index) < Math.abs(best - last.index))) best = i;
  });
  return best >= 0 ? best : Math.min(last.index, ids.length - 1);
}

/** The fold button that the keys `o l h` act on: the focused fold, else the fold of the focused row (null when it has none), else the element itself, which is a header trigger. */
export function foldTarget(active: HTMLElement): HTMLElement | null {
  if (active.hasAttribute("data-fold")) return active;
  const row = active.closest(".thread-row");
  return row ? row.querySelector<HTMLElement>("[data-fold]") : active;
}

/** Whether a fold key clicks the fold: `toggle` always, `expand` when closed, `collapse` when open. */
export function foldClicks(action: "toggle" | "expand" | "collapse", expanded: boolean): boolean {
  return action === "toggle" || expanded === (action === "collapse");
}

/**
 * The row the row keys act on. A pointer move over a row sets the hover target; a focus move or a pointer
 * leave clears it, so the last input wins. `mark` shows or hides the target mark on an element.
 */
export function hoverTarget<T>(mark: (el: T, on: boolean) => void) {
  let hover: T | null = null;
  const set = (el: T | null) => {
    if (el === hover) return;
    if (hover) mark(hover, false);
    hover = el;
    if (el) mark(el, true);
  };
  return {
    hover: set,
    clear: () => set(null),
    /** The hover target, else `active`. With focus in a field, always `active`. */
    target: (active: T | null, field: boolean): T | null => (hover && !field ? hover : active),
  };
}
