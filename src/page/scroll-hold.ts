import { type RefObject, useEffect } from "react";

/** The last seen `scrollTop`, the last seen `scrollHeight` (room included) and the held blank room in px. */
export type Hold = { top: number; height: number; room: number };

/**
 * The next hold for a scroller read. A clamp is a read right after a user toggle (`armed`) where the old position no
 * longer fits: the missing height becomes room and the old position is kept. Any other read gives room back, up to
 * the distance to the scroll end.
 */
export function holdStep(s: Hold, top: number, height: number, view: number, armed: boolean): Hold {
  /** Whole pixels only: a sub-pixel scroll offset the browser rounds would otherwise hold and trim on every frame. */
  if (armed && s.top - top >= 1 && s.top + view - height >= 1) {
    const missing = Math.ceil(s.top + view - height);
    return { top: s.top, height: height + missing, room: s.room + missing };
  }
  const trim = Math.min(s.room, Math.max(0, Math.floor(height - (top + view))));
  return { top, height: height - trim, room: s.room - trim };
}

/** How long a pointer or key press in the scroller counts as a user toggle. */
const ARM_MS = 1000;

/**
 * Keeps what is under the cursor still when a user toggle (pointer or key) shrinks the end of the scroller: the lost
 * height stays as blank room (`--scroll-hold`, used by `.scroll-hold`) and goes back as the user scrolls up.
 */
export function useScrollHold(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let s: Hold = { top: el.scrollTop, height: el.scrollHeight, room: 0 };
    let armedAt = -Infinity;
    let written = 0;
    const arm = () => {
      armedAt = performance.now();
    };
    const disarm = () => {
      armedAt = -Infinity;
    };
    const sync = () => {
      const armed = performance.now() - armedAt < ARM_MS;
      s = holdStep(s, el.scrollTop, el.scrollHeight, el.clientHeight, armed);
      if (s.room !== written) {
        written = s.room;
        el.style.setProperty("--scroll-hold", `${s.room}px`);
      }
      if (el.scrollTop !== s.top) el.scrollTop = s.top;
    };
    const resize = new ResizeObserver(sync);
    const watch = () => {
      resize.disconnect();
      resize.observe(el);
      for (const child of el.children) resize.observe(child);
    };
    const mutation = new MutationObserver(() => {
      watch();
      sync();
    });
    watch();
    mutation.observe(el, { childList: true });
    el.addEventListener("scroll", sync);
    el.addEventListener("pointerdown", arm, true);
    el.addEventListener("keydown", arm, true);
    el.addEventListener("wheel", disarm, true);
    el.addEventListener("touchmove", disarm, true);
    return () => {
      el.removeEventListener("scroll", sync);
      el.removeEventListener("pointerdown", arm, true);
      el.removeEventListener("keydown", arm, true);
      el.removeEventListener("wheel", disarm, true);
      el.removeEventListener("touchmove", disarm, true);
      resize.disconnect();
      mutation.disconnect();
      el.style.removeProperty("--scroll-hold");
    };
  }, [ref]);
}
