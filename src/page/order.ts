import { arrayMove } from "@dnd-kit/helpers";

import { allThreads, LINEAR_LOOSE, type Group, type ThreadNode } from "../shared/tree.ts";
import { stackRuns } from "./format.ts";

/** The stored order: list key to the ids of that list. */
export type Orders = Record<string, string[]>;

/** What one list holds: a group, a run of stacked key groups, or a thread. */
export type Unit = Group | Group[] | ThreadNode;

/** While a drag runs, the list `list` renders as `ids`; `units` keeps the units that a push removed. */
export type Freeze = { list: string; ids: string[]; units: Map<string, Unit> };

export type Arranged = {
  projects: Group[];
  /** List key to the ids of that list, in render order. */
  lists: Map<string, string[]>;
  /** List key to id to unit, in the same order. */
  units: Map<string, Map<string, Unit>>;
};

export const PROJECTS = "projects";
export const groupsKey = (parentId: string) => `groups:${parentId}`;
export const threadsKey = (groupId: string) => `threads:${groupId}`;
export const threadUnitId = (t: ThreadNode) => `t:${t.id}`;
/** A stack run moves as one block, so it has one id. */
export const runUnitId = (projectId: string, run: Group[]) =>
  run[0].stack ? `stack:${projectId}:${run[0].stack.id}` : run[0].id;

/** The drag list of the pinned part of list `list`. */
export const pinnedList = (list: string) => `${list}#pin`;
/** The stored list key of a drag list: the pinned part shares the key of its list. */
export const baseList = (list: string) => list.replace(/#pin$/, "");
/** The pin id of a thread: `map:<key>` for the head of one map, else its unit id. */
export const pinIdOf = (t: ThreadNode) => (t.map?.key ? `map:${t.map.key}` : threadUnitId(t));

/** The items that are in `pins` first, then the others. Each part keeps its order. */
export function pinFirst<T>(items: T[], pinOf: (t: T) => string, pins: ReadonlySet<string>): T[] {
  if (pins.size === 0) return items;
  return [...items.filter((t) => pins.has(pinOf(t))), ...items.filter((t) => !pins.has(pinOf(t)))];
}

/** True for the Linear tree: its top-level groups carry `linear`. */
export const isLinear = (projects: Group[]): boolean => projects.some((p) => p.linear);

const isRun = (u: Unit): u is Group[] => Array.isArray(u);
const isGroup = (u: Unit): u is Group => !Array.isArray(u) && "groups" in u;
const isThread = (u: Unit): u is ThreadNode => !Array.isArray(u) && "children" in u;
/** The pin id of a unit: a loose group that wraps one thread, alone in its run, pins as that thread. */
export const unitPinId = (id: string, u: Unit): string => {
  const one = isRun(u) ? (u.length === 1 ? u[0] : undefined) : u;
  const t = one && isGroup(one) ? (one.kind === "loose" && one.threads.length === 1 ? one.threads[0] : undefined) : one;
  return t && isThread(t) ? pinIdOf(t) : id;
};
const groupIds = (u: Unit): string[] => (isRun(u) ? u.map((b) => b.id) : [u.id]);

/** The oldest creation time in a run of groups. `Infinity` when no thread has one, so the run goes last. */
const createdAt = (run: Group[]): number =>
  Math.min(
    Infinity,
    ...run
      .flatMap(allThreads)
      .map((t) => Date.parse(t.detail.createdAt ?? ""))
      .filter((n) => !Number.isNaN(n)),
  );

/** A thread as a headerless group, so that every list holds groups only. */
const wrap = (t: ThreadNode, linear: boolean): Group => ({
  id: threadUnitId(t),
  label: t.key ?? "",
  kind: "loose",
  groups: [],
  threads: [t],
  ...(linear && { linear: {} }),
});

/** Merges two lists by oldest creation. A tie keeps the run first. */
function merge(runs: Group[][], loose: Group[][]): Group[] {
  const out: Group[][] = [];
  let i = 0;
  for (const run of runs) {
    while (i < loose.length && createdAt(loose[i]) < createdAt(run)) out.push(loose[i++]);
    out.push(run);
  }
  return [...out, ...loose.slice(i)].flat();
}

/**
 * Turns the threads of every container into one-thread `loose` groups, merged by creation with its groups and stack runs.
 * The Linear loose branch merges into the top level. Calling it again changes nothing.
 */
function spread(projects: Group[]): Group[] {
  const container = (b: Group): Group => {
    if (b.kind === "key" || b.kind === "stack" || b.kind === "loose") return b;
    const own = b.threads.map((t) => [wrap(t, !!b.linear)]);
    return { ...b, groups: merge(stackRuns(b.groups.map(container)), own), threads: [] };
  };
  const loose = projects.find((p) => p.id === LINEAR_LOOSE);
  const rest = projects.filter((p) => p !== loose).map(container);
  if (!loose) return rest;
  const items = [
    ...stackRuns(loose.groups).map((run): Group[] => [
      { id: runUnitId(LINEAR_LOOSE, run), label: "", kind: "loose", linear: {}, groups: run, threads: [] },
    ]),
    ...loose.threads.map((t) => [wrap(t, true)]),
  ].toSorted((a, b) => Number(createdAt(a) > createdAt(b)) - Number(createdAt(a) < createdAt(b)));
  return merge(
    rest.map((r) => [r]),
    items,
  );
}

/** The stored ids that still exist, in stored order, then the other items in base order. */
export function applyOrder<T>(items: T[], idOf: (t: T) => string, stored: string[] | undefined): T[] {
  if (!stored) return items;
  const byId = new Map(items.map((t) => [idOf(t), t]));
  const known = stored.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  const placed = new Set(stored);
  return [...known, ...items.filter((t) => !placed.has(idOf(t)))];
}

/**
 * Renders the frozen list in its frozen order: a unit that a push removed stays in its slot, and a new unit goes last.
 * A frozen unit that no longer exists shows only when none of its groups sits in a current unit.
 */
function applyFreeze<T extends Unit>(
  items: T[],
  idOf: (t: T) => string,
  freeze: Freeze,
  fits: (u: Unit) => u is T,
): T[] {
  const byId = new Map(items.map((t) => [idOf(t), t]));
  const live = new Set(items.flatMap(groupIds));
  const kept: T[] = [];
  for (const id of freeze.ids) {
    const now = byId.get(id);
    const old = freeze.units.get(id);
    if (now) kept.push(now);
    else if (old && fits(old) && !groupIds(old).some((g) => live.has(g))) kept.push(old);
  }
  const placed = new Set(freeze.ids);
  return [...kept, ...items.filter((t) => !placed.has(idOf(t)))];
}

/**
 * The tree with the user order applied at each level, and the ids and units of each list.
 * Every list holds groups, stack runs and loose threads, and the user can move each.
 * Subthreads keep the base order. The input is not changed.
 * A Linear project keeps its milestones in order.
 * A unit in `pins` leads its list. The list then has two drag lists: the unpinned part under its key and the pinned part under `pinnedList(key)`.
 */
export function arrange(
  input: Group[],
  orders: Orders,
  freeze?: Freeze,
  pins: ReadonlySet<string> = new Set(),
): Arranged {
  const lists = new Map<string, string[]>();
  const units = new Map<string, Map<string, Unit>>();
  const put = <T extends Unit>(
    key: string,
    items: T[],
    idOf: (t: T) => string,
    fits: (u: Unit) => u is T,
    pinnable = true,
  ): T[] => {
    const ordered = applyOrder(items, idOf, orders[key]);
    const isPinned = (t: T) => pinnable && pins.has(unitPinId(idOf(t), t));
    const part = (list: string, own: T[]): T[] => {
      const out = freeze?.list === list ? applyFreeze(own, idOf, freeze, fits) : own;
      lists.set(list, out.map(idOf));
      units.set(list, new Map(out.map((t) => [idOf(t), t])));
      return out;
    };
    const unpinned = part(
      key,
      ordered.filter((t) => !isPinned(t)),
    );
    const pinned = ordered.some(isPinned) ? part(pinnedList(key), ordered.filter(isPinned)) : [];
    return [...pinned, ...unpinned];
  };
  const container = (b: Group): Group => {
    if (b.kind === "loose") return b;
    if (b.kind === "key" || b.kind === "stack")
      return { ...b, threads: put(threadsKey(b.id), b.threads, threadUnitId, isThread, b.kind === "key") };
    if (b.kind === "linear-project") return { ...b, groups: b.groups.map(container) };
    return {
      ...b,
      groups: put(groupsKey(b.id), stackRuns(b.groups), (r) => runUnitId(b.id, r), isRun)
        .flat()
        .map(container),
    };
  };
  const projects = put(PROJECTS, spread(input), (b) => b.id, isGroup).map(container);
  return { projects, lists, units };
}

/**
 * The new stored order after a drop. `visible` is the rendered list and `full` the whole list.
 * Hidden ids keep their slots, and ids that are not in `full` drop out.
 */
export function reorder(full: string[], visible: string[], from: number, to: number): string[] {
  const moved = arrayMove(visible, from, to).filter((id) => full.includes(id));
  const shown = new Set(visible);
  let next = 0;
  return full.map((id) => (shown.has(id) ? moved[next++] : id));
}

/**
 * The index in `visible` of `source` after a drag. `local` is the ids of the mounted rows in their order after the drag.
 * `source` goes before the mounted row that follows it, or after the one that precedes it. Unmounted rows keep their place.
 */
export function dropIndex(visible: string[], local: string[], source: string): number {
  const at = local.indexOf(source);
  const rest = visible.filter((id) => id !== source);
  const next = rest.indexOf(local[at + 1]);
  if (at >= 0 && next >= 0) return next;
  const prev = rest.indexOf(local[at - 1]);
  if (at > 0 && prev >= 0) return prev + 1;
  return visible.indexOf(source);
}

/** The stored orders from JSON text. Keeps only the entries that are arrays of strings. */
export function parseOrders(raw: string | null): Orders {
  try {
    const data: unknown = JSON.parse(raw ?? "{}");
    if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
    return Object.fromEntries(
      Object.entries(data).filter(
        (e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((id) => typeof id === "string"),
      ),
    );
  } catch {
    return {};
  }
}

/** Each stored list keeps only the ids that still exist. A list that no longer exists is removed. */
export function prune(orders: Orders, lists: Map<string, string[]>): Orders {
  return Object.fromEntries(
    Object.entries(orders).flatMap(([key, ids]) => {
      const live = lists.get(key);
      return live ? [[key, ids.filter((id) => live.includes(id))]] : [];
    }),
  );
}
