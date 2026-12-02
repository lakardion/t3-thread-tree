import { useDragOperation } from "@dnd-kit/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** How long a row takes to grow in or collapse out. */
const MS = 200;

export type Phase = "enter" | "leave";
export type Entry<T> = { key: string; item: T; phase?: Phase };

/**
 * The entries to show after `items` changed. Live items keep their order. A new item gets `enter`.
 * An item that is gone stays after its nearest earlier neighbour that still shows, with `leave` and its last data.
 * Without `animate`, no entry has a phase and a gone item drops at once.
 */
export function merge<T>(shown: Entry<T>[], items: T[], keyOf: (t: T) => string, animate: boolean): Entry<T>[] {
  const before = new Map(shown.map((e) => [e.key, e]));
  const out: Entry<T>[] = items.map((item) => {
    const key = keyOf(item);
    const old = before.get(key);
    const phase = animate ? (!old || old.phase === "leave" ? "enter" : old.phase) : undefined;
    return { key, item, phase };
  });
  if (!animate) return out;
  const live = new Set(out.map((e) => e.key));
  shown.forEach((e, i) => {
    if (live.has(e.key)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex((o) => o.key === shown[j].key);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, { ...e, phase: "leave" });
  });
  return out;
}

export const PhaseContext = createContext<Phase | undefined>(undefined);

/** The phase of the `Presence` entry around the caller. */
export const usePhase = () => useContext(PhaseContext);

/**
 * A key that changes when the list is rebuilt instead of pushed: a user switch or the first frame of a new stream.
 * A row change in the same render as a new key shows at once.
 */
export const QuietContext = createContext("");

export type PresenceState<T> = { keys: string; quiet: string; shown: Entry<T>[] };

/** The state after a render with `items` and `quiet`. Rows animate only when `quiet` stays the same and `motion()` is true. */
export function step<T>(
  s: PresenceState<T>,
  items: T[],
  keyOf: (t: T) => string,
  quiet: string,
  motion: () => boolean,
): PresenceState<T> {
  const keys = items.map(keyOf).join("\n");
  if (s.keys === keys && s.quiet === quiet) return s;
  if (s.keys === keys) return { ...s, quiet };
  return { keys, quiet, shown: merge(s.shown, items, keyOf, s.quiet === quiet && motion()) };
}

/**
 * The entries to show for `items`: a removed item stays in its slot until its exit ends, with its last data.
 * The first render, a change with a new `QuietContext` key, and any change during a drag or with reduced motion do
 * not animate.
 */
export function usePresence<T>(items: T[], keyOf: (t: T) => string): Entry<T>[] {
  const { source } = useDragOperation();
  const quiet = useContext(QuietContext);
  const [s, set] = useState(() => step<T>({ keys: "", quiet, shown: [] }, items, keyOf, quiet, () => false));
  const next = step(
    s,
    items,
    keyOf,
    quiet,
    () => !source && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  if (next !== s) set(next);
  /** A timer ends the phases, because `animationend` does not fire when an animation stops early. */
  useEffect(() => {
    if (!s.shown.some((e) => e.phase)) return;
    const id = setTimeout(
      () =>
        set((p) => ({
          ...p,
          shown: p.shown.filter((e) => e.phase !== "leave").map((e) => ({ key: e.key, item: e.item })),
        })),
      MS,
    );
    return () => clearTimeout(id);
  }, [s.shown]);
  const live = new Map(items.map((i) => [keyOf(i), i]));
  return s.shown.map((e) => ({ ...e, item: live.get(e.key) ?? e.item }));
}

/** Renders `items` through `usePresence`. */
export function Presence<T>({
  items,
  keyOf,
  children,
}: {
  items: T[];
  keyOf: (t: T) => string;
  children: (item: T) => ReactNode;
}) {
  return usePresence(items, keyOf).map((e) => (
    <PhaseContext key={e.key} value={e.phase}>
      {children(e.item)}
    </PhaseContext>
  ));
}

/**
 * Returns a ref for the row element. The row grows in or collapses out while its `Presence` entry has a phase.
 * A leaving row, and every row inside it that has a `data-vt` name, gets the name `none`, so a row that moved to
 * another list never shares a name with its leaving copy.
 */
export function useMotion(): (el: Element | null) => void {
  const phase = useContext(PhaseContext);
  const node = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = node.current;
    if (!phase || !el) return;
    if (phase === "leave")
      for (const n of [el as HTMLElement, ...el.querySelectorAll<HTMLElement>("[data-vt]")])
        n.style.viewTransitionName = "none";
    el.getAnimations().forEach((a) => a.cancel());
    (el as HTMLElement).inert = phase === "leave";
    const full = { height: `${(el as HTMLElement).offsetHeight}px`, opacity: 1, overflow: "clip" };
    const shut = {
      height: 0,
      opacity: 0,
      marginTop: 0,
      marginBottom: 0,
      paddingTop: 0,
      paddingBottom: 0,
      overflow: "clip",
    };
    el.animate(phase === "enter" ? [shut, full] : [full, shut], {
      duration: MS,
      easing: "ease-out",
      fill: phase === "leave" ? "forwards" : "none",
    });
  }, [phase]);
  return useCallback((el) => {
    node.current = el;
  }, []);
}
