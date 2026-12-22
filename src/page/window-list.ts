import { useDragOperation } from "@dnd-kit/react";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The height, in px, of an item that has no measured height when none is measured yet. */
const ESTIMATE = 36;
/** How far, in px, beyond the viewport the items mount. */
const OVERSCAN = 600;
/**
 * How far, in px, the slot of the last item of a run can differ from its slot inside a run, because the margin
 * to the next item is not known. A smaller change keeps the old value, so the range does not flip at a run edge.
 */
const MARGIN_SLACK = 8;
/**
 * How far, in px, the viewport must move before the range follows it. A mount or an unmount at a run edge changes the
 * margins there by a few px, and scroll anchoring moves the scroll position by the same amount. Without the dead
 * zone, the range can flip at an item edge without end. `MARGIN_SLACK` is the same idea for heights.
 */
const DEAD_ZONE = 32;
/** The marker of a spacer element. The hook does not measure it. */
const GAP = "[data-window-gap]";

/** The first and last index of a run of items, both included. */
export type Run = [start: number, end: number];

/**
 * The top of each item in a list, then its total height. A key with no measured height gets the mean of the
 * measured heights of `keys`, or `ESTIMATE` when none is measured.
 */
export function offsets(keys: string[], heights: ReadonlyMap<string, number>): number[] {
  const known = keys.flatMap((k) => heights.get(k) ?? []);
  const estimate = known.length ? known.reduce((a, b) => a + b, 0) / known.length : ESTIMATE;
  const out = [0];
  for (const k of keys) out.push(out[out.length - 1] + (heights.get(k) ?? estimate));
  return out;
}

/**
 * The first and last index of the items that overlap `[top, bottom]`, found by binary search. A viewport outside the
 * list gives the nearest end item. An empty list gives `[0, -1]`.
 */
export function range(offs: number[], top: number, bottom: number): Run {
  const n = offs.length - 1;
  if (n === 0) return [0, -1];
  const at = (y: number) => {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (offs[mid] <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  return [at(top), at(bottom)];
}

/** The runs of consecutive indices in `indices`, which are sorted and have no repeats. */
export function runs(indices: number[]): Run[] {
  const out: Run[] = [];
  for (const i of indices) {
    const last = out[out.length - 1];
    if (last && last[1] + 1 === i) last[1] = i;
    else out.push([i, i]);
  }
  return out;
}

/**
 * The runs to render: the range, and each kept index with its neighbours, so that `j` and `k` from a kept row
 * reach a mounted row. `n` is the item count.
 */
export function segments([first, last]: Run, keep: number[], n: number): Run[] {
  const set = new Set<number>();
  for (let i = first; i <= last; i++) set.add(i);
  for (const k of keep) for (let i = Math.max(0, k - 1); i <= Math.min(n - 1, k + 1); i++) set.add(i);
  return runs([...set].toSorted((a, b) => a - b));
}

/** The top and bottom of the range, in px of list content. */
type Span = [top: number, bottom: number];

/**
 * The span to use and the runs to render for the span `seen`. The span stays `held` unless a side moved by
 * `DEAD_ZONE` or more. `n` is the item count.
 */
export function follow(held: Span, seen: Span, offs: number[], keep: number[], n: number): { span: Span; list: Run[] } {
  const span = held.every((v, i) => Math.abs(v - seen[i]) < DEAD_ZONE) ? held : seen;
  return { span, list: segments(range(offs, ...span), keep, n) };
}

/** The current indices of the frozen keys that are still in `keys`, in ascending order. A new key is not in them. */
export function frozen(keys: string[], frozenKeys: string[]): number[] {
  const shown = new Set(frozenKeys);
  return keys.flatMap((k, i) => (shown.has(k) ? i : []));
}

/**
 * The items of the runs, and the space around them. `gaps[k]` is the space before item `k`, and the last entry is
 * the space after the last item.
 */
export function place(keys: string[], offs: number[], list: Run[]) {
  const render = list.flatMap(([a, b]) => keys.slice(a, b + 1).map((key, j) => ({ index: a + j, key })));
  const gaps = render.map((r, k) => (k === 0 ? offs[r.index] : offs[r.index] - offs[render[k - 1].index + 1]));
  const end = render.length ? render[render.length - 1].index + 1 : 0;
  return { render, gaps: [...gaps, offs[offs.length - 1] - offs[end]] };
}

/** The indices of the kept keys that are in `keys`. */
const indicesOf = (keys: string[], kept: (string | null)[]) => {
  const at = new Map(keys.map((k, i) => [k, i]));
  return kept.flatMap((k) => (k !== null && at.has(k) ? at.get(k)! : []));
};

/**
 * The `scrollTop` range that keeps a viewport of `height` px inside a run of items. `before` is the bottom of the
 * spacer above the run, and `after` the top of the spacer below it, both in content coordinates. A side with no
 * spacer is null and has no limit.
 */
export function reach(before: number | null, after: number | null, height: number): [min: number, max: number] {
  const min = before ?? -Infinity;
  return [min, Math.max(min, (after ?? Infinity) - height)];
}

/** The item elements of `list`: its children without the spacers. */
const rowsOf = (list: HTMLElement) => [...list.children].filter((el) => !el.matches(GAP));

/** True when `el` has a layout box. A hidden element has none. */
const boxed = (el: Element) => el.getClientRects().length > 0;

/** The top of the list in the content coordinates of the scroller. */
const originOf = (scroller: HTMLElement, list: HTMLElement) =>
  list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

/**
 * Windows a list of `keys` in the `list` element, which holds one `<li>` per key. Only the items near the viewport
 * of `scroller` (and the focused and revealed ones) are in `render`. The caller renders the items in order, with
 * a spacer `<li aria-hidden data-window-gap>` of height `gaps[k]` before item `k` when that is above 0, and one
 * after the last item. Spacers are siblings of the items, so native scroll anchoring keeps working.
 *
 * The hook measures the items after each commit. While a drag runs, the rendered keys are frozen and nothing is
 * measured: the drag plugin moves the dragged element in the DOM, and its sort indices only hold for the mounted rows.
 */
export function useWindow({
  scroller,
  list,
  keys,
}: {
  scroller: RefObject<HTMLElement | null>;
  list: HTMLElement | null;
  keys: string[];
}) {
  const { source } = useDragOperation();
  const [view, setView] = useState(() => ({
    top: 0,
    bottom: window.innerHeight + OVERSCAN,
    heights: new Map<string, number>(),
  }));
  const [focused, setFocused] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [frozenKeys, setFrozenKeys] = useState<string[] | null>(null);

  const offs = offsets(keys, view.heights);
  const live = segments(range(offs, view.top, view.bottom), indicesOf(keys, [focused, revealed]), keys.length);
  const drawn = frozenKeys ? runs(frozen(keys, frozenKeys)) : live;
  const placed = place(keys, offs, drawn);
  if (source && !frozenKeys) setFrozenKeys(place(keys, offs, live).render.map((r) => r.key));
  if (!source && frozenKeys) setFrozenKeys(null);

  /** What the callbacks need from the last commit. `heights` holds the latest measure, which `view.heights` copies. */
  const latest = useRef({
    keys,
    kept: [focused, revealed],
    render: placed.render,
    sig: "",
    span: [view.top, view.bottom] as Span,
    /** Counts the changes of `heights`; `synced` is the count that `view.heights` holds. */
    version: 0,
    synced: 0,
    dragging: false,
    dragged: null as Element | null,
    heights: new Map<string, number>(),
  });
  const items = useRef<ResizeObserver | null>(null);

  const measure = useCallback(() => {
    const L = latest.current;
    const rows = list ? rowsOf(list) : [];
    if (rows.length !== L.render.length) return;
    const tops = rows.map((el) => el.getBoundingClientRect());
    L.render.forEach(({ index, key }, j) => {
      const joined = L.render[j + 1]?.index === index + 1 && boxed(rows[j + 1]);
      const style = joined ? null : getComputedStyle(rows[j]);
      /** An item with no box, as a hidden separator, takes no space. */
      const slot = !boxed(rows[j])
        ? 0
        : style
          ? tops[j].height + Math.max(parseFloat(style.marginTop), parseFloat(style.marginBottom))
          : tops[j + 1].top - tops[j].top;
      const old = L.heights.get(key);
      if (old === undefined || Math.abs(old - slot) > (joined ? 0.5 : MARGIN_SLACK)) {
        L.heights.set(key, slot);
        L.version++;
      }
    });
  }, [list]);

  const sync = useCallback(() => {
    const s = scroller.current;
    const L = latest.current;
    if (!s || !list) return;
    if (L.dragging) {
      /** The rows outside the frozen run are not mounted, so a drag can reach only that run. */
      const row = L.dragged && [...list.children].find((el) => el.contains(L.dragged));
      if (!row) return;
      const gapOf = (side: "previousElementSibling" | "nextElementSibling") => {
        let el = row[side];
        while (el && !el.matches(GAP)) el = el[side];
        return el;
      };
      const base = s.scrollTop - s.getBoundingClientRect().top;
      const above = gapOf("previousElementSibling")?.getBoundingClientRect().bottom;
      const below = gapOf("nextElementSibling")?.getBoundingClientRect().top;
      const [min, max] = reach(
        above === undefined ? null : above + base,
        below === undefined ? null : below + base,
        s.clientHeight,
      );
      if (s.scrollTop < min || s.scrollTop > max)
        s.scrollTo({ top: Math.min(max, Math.max(min, s.scrollTop)), behavior: "instant" });
      return;
    }
    const origin = originOf(s, list);
    const { span, list: next } = follow(
      L.span,
      [s.scrollTop - origin - OVERSCAN, s.scrollTop + s.clientHeight - origin + OVERSCAN],
      offsets(L.keys, L.heights),
      indicesOf(L.keys, L.kept),
      L.keys.length,
    );
    if (JSON.stringify(next) !== L.sig || L.version !== L.synced) {
      L.synced = L.version;
      setView({ top: span[0], bottom: span[1], heights: new Map(L.heights) });
    }
  }, [scroller, list]);

  useLayoutEffect(() => {
    const s = scroller.current;
    if (!s || !list) return;
    const ro = new ResizeObserver(() => {
      measure();
      sync();
    });
    const scrolled = new ResizeObserver(sync);
    items.current = ro;
    scrolled.observe(s);
    s.addEventListener("scroll", sync, { passive: true });
    /** The key of the item that holds `el`, or null when the DOM does not match the render order. */
    const keyOf = (el: EventTarget | null) => {
      const rows = rowsOf(list);
      const L = latest.current;
      return rows.length === L.render.length
        ? (L.render[rows.findIndex((r) => r.contains(el as Node))]?.key ?? null)
        : null;
    };
    const focusin = (e: FocusEvent) => {
      if (latest.current.dragging) return;
      const key = keyOf(e.target);
      if (key) {
        setFocused(key);
        setRevealed(null);
      }
    };
    const focusout = (e: FocusEvent) => {
      if (e.relatedTarget && !list.contains(e.relatedTarget as Node)) setFocused(null);
    };
    list.addEventListener("focusin", focusin);
    list.addEventListener("focusout", focusout);
    return () => {
      ro.disconnect();
      scrolled.disconnect();
      s.removeEventListener("scroll", sync);
      list.removeEventListener("focusin", focusin);
      list.removeEventListener("focusout", focusout);
      items.current = null;
    };
  }, [scroller, list, measure, sync]);

  /** After each commit: record the render, measure the items, and compute the range again. */
  useLayoutEffect(() => {
    const L = latest.current;
    L.keys = keys;
    L.kept = [focused, revealed];
    L.render = placed.render;
    L.sig = JSON.stringify(drawn);
    L.span = [view.top, view.bottom];
    L.dragging = !!source;
    L.dragged = source?.element ?? null;
    if (source || !list) return;
    measure();
    items.current?.disconnect();
    for (const el of list.children) if (!el.matches(GAP)) items.current?.observe(el);
    sync();
  });

  /** Scrolls so that item `key` is at the centre of the viewport, and keeps it mounted until focus moves. */
  const scrollTo = useCallback(
    (key: string) => {
      const s = scroller.current;
      const L = latest.current;
      const i = L.keys.indexOf(key);
      if (!s || !list || i < 0) return;
      const tops = offsets(L.keys, L.heights);
      s.scrollTo({ top: originOf(s, list) + (tops[i] + tops[i + 1]) / 2 - s.clientHeight / 2, behavior: "instant" });
      setRevealed(key);
    },
    [scroller, list],
  );

  return { render: placed.render, gaps: placed.gaps, scrollTo };
}
