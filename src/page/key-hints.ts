/** How long the hold key is held alone before the key hints show. */
export const HOLD_MS = 300;

type Ev = Pick<KeyboardEvent, "key" | "repeat" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/**
 * Shows the key hints after the hold key is held alone for `HOLD_MS`.
 * Any other key, hold key up, and `hide()` cancel a pending hold or hide shown hints.
 */
export function holdRule(
  key: "Alt" | "Control",
  show: (on: boolean) => void,
  wait: (fn: () => void, ms: number) => unknown = setTimeout,
  cancel: (id: unknown) => void = (id) => clearTimeout(id as number),
) {
  let timer: unknown;
  let pending = false;
  let shown = false;
  const hide = () => {
    if (pending) cancel(timer);
    pending = false;
    if (shown) {
      shown = false;
      show(false);
    }
  };
  return {
    down: (e: Ev) => {
      if (e.key !== key) return hide();
      const otherMod = key === "Alt" ? e.ctrlKey : e.altKey;
      if (e.repeat || e.metaKey || otherMod || e.shiftKey || pending || shown) return;
      pending = true;
      timer = wait(() => {
        pending = false;
        shown = true;
        show(true);
      }, HOLD_MS);
    },
    up: (e: Ev) => {
      if (e.key === key) hide();
    },
    hide,
  };
}
