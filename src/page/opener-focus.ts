import { type RefObject, useEffect } from "react";

import { stopsIn } from "./stops.ts";

/** A page overlay: a dialog, the Triage card or the Settings panel. Menus and popovers return focus on their own. */
const OVERLAY = "[data-slot=dialog-content], [role=alertdialog], [data-overlay]";
/** The controls that take Tab focus, for the first control of a card or a panel. */
export const CONTROLS =
  "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

/** The element that opened the pointer menu, by the trigger of that menu. The trigger takes no focus. */
export const menuOpeners = new WeakMap<Element, HTMLElement>();

/** The stop an opener is (`own`) or sits in, and its index in the stop list when the overlay opened. */
export type OpenerStop = { id: string; index: number; own: boolean };

/**
 * Where focus goes when an overlay closes: the opener while it can take focus, else the index of a stop: the opener's
 * stop when it rendered again, the stop at its old index for a stop opener, the first stop in the list view
 * (`firstInView`, -1 for none). Null when no stop exists.
 */
export function closeTarget(
  opener: { focusable: boolean; stop: OpenerStop | null },
  stops: string[],
  firstInView: number,
): "opener" | number | null {
  if (opener.focusable) return "opener";
  const { stop } = opener;
  const at = stop ? stops.indexOf(stop.id) : -1;
  if (at >= 0) return at;
  if (stop?.own && stops.length) return Math.min(stop.index, stops.length - 1);
  return stops.length ? Math.max(firstInView, 0) : null;
}

type Opener = { el: HTMLElement; stop: OpenerStop | null };

/**
 * Records the opener of each overlay when focus first enters it, and focuses the close target when the overlay leaves
 * the page and focus fell to `<body>`. An overlay opened from a closing overlay takes that overlay's opener; one opened
 * from a menu or a popover takes its trigger.
 */
export function useOpenerFocus(listRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const openers = new Map<Element, Opener | null>();
    /** The trigger of the menu or popover that holds `el`. The trigger of a submenu is in its parent menu. */
    const triggerOf = (el: Element): HTMLElement | null => {
      const pop = el.closest("[data-radix-popper-content-wrapper]")?.firstElementChild;
      const trigger =
        pop &&
        (document.getElementById(pop.getAttribute("aria-labelledby") ?? "") ??
          (pop.id ? document.querySelector(`[aria-controls="${CSS.escape(pop.id)}"]`) : null));
      return trigger instanceof HTMLElement ? (menuOpeners.get(trigger) ?? trigger) : null;
    };
    const openerOf = (from: EventTarget | null): Opener | null => {
      if (!(from instanceof HTMLElement)) return null;
      let el = from;
      for (let t = triggerOf(el); t; t = triggerOf(el)) el = t;
      const overlay = el.closest(OVERLAY);
      const closing = overlay && (!overlay.isConnected || overlay.getAttribute("data-state") === "closed");
      if (closing && openers.has(overlay)) return openers.get(overlay)!;
      const stopEl = el.closest<HTMLElement>("[data-stop]") ?? el.closest(".thread-row")?.querySelector("[data-stop]");
      const root = listRef.current;
      const stop =
        stopEl instanceof HTMLElement && root
          ? { id: stopEl.dataset.stop!, index: stopsIn(root).indexOf(stopEl), own: stopEl === el }
          : null;
      return { el, stop };
    };
    const onIn = (e: FocusEvent) => {
      const overlay = e.target instanceof Element ? e.target.closest(OVERLAY) : null;
      if (overlay && !openers.has(overlay)) openers.set(overlay, openerOf(e.relatedTarget));
    };
    const restore = (o: Opener) =>
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        if (o.el.isConnected) o.el.focus();
        const root = listRef.current;
        const stops = root ? stopsIn(root) : [];
        const box = root?.getBoundingClientRect();
        const firstInView = stops.findIndex((s) => {
          const r = s.getBoundingClientRect();
          return !!box && r.bottom > box.top && r.top < box.bottom;
        });
        const to = closeTarget(
          { focusable: document.activeElement === o.el, stop: o.stop },
          stops.map((s) => s.dataset.stop!),
          firstInView,
        );
        if (typeof to === "number") stops[to].focus();
      });
    const mo = new MutationObserver(() => {
      for (const [el, o] of openers) {
        if (el.isConnected) continue;
        openers.delete(el);
        if (o) restore(o);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("focusin", onIn);
    return () => {
      mo.disconnect();
      document.removeEventListener("focusin", onIn);
    };
  }, [listRef]);
}
