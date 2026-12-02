import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

import { allThreads, type Group, type Tree } from "../shared/tree.ts";
import type { Condition } from "../shared/views.ts";
import { liveStream, type LiveState } from "./live.ts";
import { matchView } from "./match.ts";
import { applyOrder, arrange, pinFirst, pinnedList, type Arranged, type Freeze, type Orders } from "./order.ts";
import {
  FLAT,
  flatLists,
  flatPinId,
  flatten,
  itemIds,
  sequence,
  sortFlat,
  sortTree,
  subLists,
  subsections,
  type FlatItem,
  type GroupBy,
  type Layout,
  type OrderDiff,
  type SectionPath,
  type SortBy,
  type Sub,
  type SubgroupBy,
} from "./view.ts";

const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== "object" || v === null) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};
const idOf = (v: unknown): string | undefined => (isPlain(v) && typeof v.id === "string" ? v.id : undefined);

/**
 * `next` with every part that is deep-equal to the same part of `prev` replaced by the `prev` object. Plain objects
 * match by key, `Map`s by key, arrays by `id` when every item has one, else by index. `next` is never changed.
 */
export function share<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return next;
  if (Array.isArray(next) && Array.isArray(prev)) {
    const ids = next.map(idOf);
    const prevIds = prev.map(idOf);
    const byId = ids.every((id) => id !== undefined) && prevIds.every((id) => id !== undefined);
    const at = byId ? new Map(prevIds.map((id, i) => [id, prev[i]])) : undefined;
    const items = next.map((item, i) => share(at ? at.get(ids[i]!) : prev[i], item));
    return (items.length === prev.length && items.every((item, i) => item === prev[i]) ? prev : items) as T;
  }
  if (next instanceof Map && prev instanceof Map) {
    const entries = [...next].map(([k, v]) => [k, share(prev.get(k), v)] as const);
    const keys = [...prev.keys()];
    const same = entries.length === keys.length && entries.every(([k, v], i) => k === keys[i] && v === prev.get(k));
    return (same ? prev : new Map(entries)) as T;
  }
  if (next instanceof Set && prev instanceof Set)
    return (next.size === prev.size && [...next].every((x) => prev.has(x)) ? prev : next) as T;
  if (isPlain(next) && isPlain(prev)) {
    const keys = Object.keys(next);
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = share(Object.hasOwn(prev, k) ? prev[k] : undefined, next[k]);
    const same =
      keys.length === Object.keys(prev).length && keys.every((k) => Object.hasOwn(prev, k) && out[k] === prev[k]);
    return (same ? prev : out) as T;
  }
  return next;
}

const shallow = (a: object, b: object) => {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.hasOwn(y, k) && Object.is(x[k], y[k]));
};

/** True when each prop is the same value, or an array or plain object with the same items. A React element is never plain. */
export function sameProps(a: object, b: object): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  if (keys.length !== Object.keys(y).length) return false;
  return keys.every((k) => {
    if (!Object.hasOwn(y, k)) return false;
    const p = x[k];
    const q = y[k];
    if (Object.is(p, q)) return true;
    if (Array.isArray(p) && Array.isArray(q)) return p.length === q.length && p.every((v, i) => Object.is(v, q[i]));
    return isPlain(p) && isPlain(q) && !("$$typeof" in p) && !("$$typeof" in q) && shallow(p, q);
  });
}

export type Cfg = {
  orders: Orders;
  conditions: Condition[];
  shutSections: ReadonlySet<string>;
  sortBy: SortBy;
  layout: Layout;
  groupBy: GroupBy;
  /** The facet of the subsections, or off. In the tree, the subsections sit in each node. */
  subgroupBy: SubgroupBy;
  /** The Watched label names, in Settings order: the sections of the Watched label facet. */
  labels: string[];
  pins: ReadonlySet<string>;
  freeze?: Freeze;
};

type Derived = {
  full: Arranged;
  view: Arranged & { flat?: FlatItem[]; subs?: Map<string, Sub[]>; matched: Set<string> };
};

/**
 * The user order on the whole tree, then the view match, then the drag freeze. In the tree, `view.projects` is also sorted.
 * In the flat layout, `view.flat` is also set: the sorted units, with section headers when grouped. In the tree with a
 * subgroup, `view.subs` holds the subsections of each node and `view.lists` the lists of their units.
 */
export const pipeline = (ps: Group[], c: Cfg): Derived => {
  const tree = arrange(ps, c.orders);
  const flatIds = applyOrder(flatten(tree.projects), (u) => u.id, c.orders[FLAT]).map((u) => u.id);
  const full = { ...tree, lists: new Map(tree.lists).set(FLAT, flatIds) };
  const { projects: shown, matched } = matchView(full.projects, c.conditions);
  const view = arrange(shown, {}, c.freeze, c.layout === "tree" ? c.pins : undefined);
  if (c.layout === "flat") {
    const own = c.freeze?.list === FLAT ? c.freeze.ids : c.orders[FLAT];
    const units = pinFirst(
      c.sortBy === "updated"
        ? sortFlat(flatten(view.projects), matched)
        : applyOrder(flatten(view.projects), (u) => u.id, own),
      flatPinId,
      c.pins,
    );
    const flat = sequence(units, c.groupBy, c.shutSections, matched, c.labels, c.pins, c.subgroupBy);
    return { full, view: { ...view, lists: flatLists(flat, c.pins), flat, matched } };
  }
  const projects = c.sortBy === "updated" ? sortTree(view.projects, matched, c.pins) : view.projects;
  if (c.subgroupBy === "off") return { full, view: { ...view, projects, matched } };
  const subs = subsections(projects, c.subgroupBy, matched, c.labels, c.pins, c.shutSections);
  const lists = new Map([...view.lists, ...subLists(subs, view.lists)]);
  return { full, view: { ...view, projects, lists, subs, matched } };
};

/** The ids of the rendered rows and section headers, in order. */
export const rowOrder = (view: Derived["view"], layout: Layout): string[] =>
  layout === "flat" ? (view.flat ?? []).flatMap(itemIds) : view.projects.flatMap(allThreads).map((t) => t.id);

/** The length of the longest increasing subsequence of `xs`. */
const lisLength = (xs: number[]) => {
  const tails: number[] = [];
  for (const x of xs) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
};

/**
 * Compares two row orders. Ids that enter or leave are removed first; a common id that keeps its index in the two
 * remaining lists is `stable`. `moved` counts the rows that left their relative order, plus those that enter or leave.
 */
export function orderDiff(before: string[], after: string[]): OrderDiff {
  const inBefore = new Set(before);
  const inAfter = new Set(after);
  const kept = before.filter((id) => inAfter.has(id));
  const next = after.filter((id) => inBefore.has(id));
  const at = new Map(kept.map((id, i) => [id, i]));
  const stable = new Set(next.filter((id, i) => kept[i] === id));
  const edges = before.length - kept.length + (after.length - next.length);
  return { moved: kept.length - lisLength(next.map((id) => at.get(id)!)) + edges, stable };
}

const sameCfg = (a: Cfg, b: Cfg) =>
  (Object.keys(a) as (keyof Cfg)[]).every((k) => Object.is(a[k], b[k])) &&
  Object.keys(a).length === Object.keys(b).length;

type Entry = { tree: Tree | null; cfg: Cfg; derived: Derived; order?: string[] };

/**
 * The page's tree: the last frame with the unchanged parts kept, and the view derived from it once per frame.
 * The last two `(tree, cfg)` views stay cached.
 */
export function treeStore() {
  let current: Tree | null = null;
  let lastRaw: string | undefined;
  let lastPush: string | null = null;
  let seq = 0;
  /** Counts the committed first frames of a stream. */
  let streams = 0;
  /** The config of the last render: a frame derives its view with it. */
  let latestCfg: Cfg | undefined;
  let cache: Entry[] = [];
  const listeners = new Set<() => void>();

  const derive = (tree: Tree | null, cfg: Cfg): Entry => {
    const hit = cache.find((e) => e.tree === tree && sameCfg(e.cfg, cfg));
    if (hit) return hit;
    const derived = pipeline(tree?.projects ?? [], cfg);
    const entry: Entry = { tree, cfg, derived: cache[0] ? share(cache[0].derived, derived) : derived };
    cache = [entry, cache[0]].filter((e) => e !== undefined);
    return entry;
  };
  const order = (e: Entry) => (e.order ??= rowOrder(e.derived.view, e.cfg.layout));

  return {
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    tree: () => current,
    lastPush: () => lastPush,
    /** Changes with each committed first frame of a stream, so the rows of that frame show at once. */
    streams: () => streams,
    /** The derived view of the current tree for `cfg`. */
    view: (cfg: Cfg): Derived => {
      latestCfg = cfg;
      return derive(current, cfg).derived;
    },
    /**
     * Opens the stream. A frame equal to the last one only sets the time of the last push. Another frame is shared with
     * the current tree and derived once; after the first frame, its row order decides whether `transition` wraps the
     * commit.
     */
    connect: (o: {
      url: string;
      onState: (s: LiveState, lastPush: string | null) => void;
      transition: (change: () => void, diff: OrderDiff) => void;
      open?: () => EventSource;
    }) => {
      /** The first frame of a stream may hold another grouping (a new URL), so it commits with no transition. */
      let fresh = true;
      return liveStream({
        open: o.open ?? (() => new EventSource(o.url)),
        onState: (s) => o.onState(s, lastPush),
        onBeat: () => (lastPush = new Date().toISOString()),
        onTree: (data) => {
          lastPush = new Date().toISOString();
          if (data === lastRaw) return;
          lastRaw = data;
          const id = ++seq;
          const prev = current;
          const parsed = JSON.parse(data) as Tree;
          const next = share(prev, parsed);
          let diff: OrderDiff | undefined;
          if (latestCfg) diff = orderDiff(order(derive(prev, latestCfg)), order(derive(next, latestCfg)));
          const first = fresh;
          fresh = false;
          const commit = () => {
            if (id !== seq) return;
            if (first) streams++;
            current = next;
            listeners.forEach((fn) => fn());
          };
          /** Only a change of the row order plays a transition; a push every second while a thread works does not. */
          if (!first && diff && diff.moved > 0 && prev && prev.conn !== "connecting") o.transition(commit, diff);
          else commit();
        },
      });
    },
  };
}

export type TreeStore = ReturnType<typeof treeStore>;

export const useTree = (store: TreeStore) => useSyncExternalStore(store.subscribe, store.tree);

const joins = (i: FlatItem, o?: FlatItem) =>
  i.kind === "thread" && o?.kind === "thread" && o.project.id === i.project.id;

/** The corner classes and the section of each item of a flat list, from one pass. */
export function flatFacts(items: FlatItem[]): Map<string, { corners: string; section: SectionPath | null }> {
  const facts = new Map<string, { corners: string; section: SectionPath | null }>();
  let section: SectionPath | null = null;
  items.forEach((i, at) => {
    facts.set(i.id, {
      corners: cn(!joins(i, items[at - 1]) && "rounded-tl-[8px]", !joins(i, items[at + 1]) && "rounded-bl-[8px]"),
      section: i.kind === "section" ? null : section,
    });
    if (i.kind === "section") section = i.of;
  });
  return facts;
}

const listsOf = new WeakMap<Map<string, string[]>, Map<string, string>>();

/** The section list that holds the unit `id`, or the whole flat list when none does. */
export function listOf(lists: Map<string, string[]>, id: string): string {
  let owner = listsOf.get(lists);
  if (!owner) {
    owner = new Map();
    for (const [key, ids] of lists)
      if (key !== FLAT && key !== pinnedList(FLAT)) for (const i of ids) if (!owner.has(i)) owner.set(i, key);
    listsOf.set(lists, owner);
  }
  return owner.get(id) ?? FLAT;
}

const indexes = new WeakMap<string[], Map<string, number>>();

/** The first index of `id` in `ids`, or -1. */
export function indexIn(ids: string[] | undefined, id: string): number {
  if (!ids) return -1;
  let at = indexes.get(ids);
  if (!at) {
    at = new Map();
    ids.forEach((i, n) => at!.has(i) || at!.set(i, n));
    indexes.set(ids, at);
  }
  return at.get(id) ?? -1;
}
