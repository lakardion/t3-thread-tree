import { NEEDS_YOU } from "../shared/status.ts";
import {
  allRuns,
  allThreads,
  bySince,
  flat,
  runsOf,
  type Group,
  type Status,
  type ThreadNode,
} from "../shared/tree.ts";
import { FACETS, type GroupFacet } from "../shared/views.ts";
import { mapFolds, stackRuns } from "./format.ts";
import { facetValues } from "./match.ts";
import { isLinear, pinFirst, pinIdOf, pinnedList, runUnitId, unitPinId } from "./order.ts";

export type SortBy = "manual" | "updated";
export type Layout = "tree" | "flat";
/** The flat Group by choice: no sections, or the sections of one facet. */
export type GroupBy = "none" | GroupFacet;
/** The facet value that a section holds. */
export type SectionOf = { facet: GroupFacet; value: string };

/** The Last run of a node as a time: a thread's `lastRun`, else its creation; a run node's `updatedAt`. `-Infinity` for a Map header or a bad value. */
export function lastRunOf(t: ThreadNode): number {
  if (t.map?.header) return -Infinity;
  const at = Date.parse((t.run ? t.updatedAt : (t.lastRun ?? t.detail.createdAt)) ?? "");
  return Number.isNaN(at) ? -Infinity : at;
}

/** The matched ids of the view. Without it, every node matches. */
export type Matched = ReadonlySet<string> | undefined;

/** The nodes whose time counts: the matched ones; when none, the unsettled ones; when none, all. */
export function counted(ts: ThreadNode[], matched?: Matched): ThreadNode[] {
  const live = ts.filter((t) => !t.settled);
  const hit = live.filter((t) => !matched || matched.has(t.id));
  return hit.length > 0 ? hit : live.length > 0 ? live : ts;
}

/** A time, with the node that gives it. `by` is null when there is none. */
export type Time = { at: number; by: ThreadNode | null };

/** The newest Last run over the counted nodes. The first node wins a tie. */
export function newest(ts: ThreadNode[], matched?: Matched): Time {
  return counted(ts, matched).reduce<Time>((m, t) => (lastRunOf(t) > m.at ? { at: lastRunOf(t), by: t } : m), {
    at: -Infinity,
    by: null,
  });
}

/** The time of a row: the newest Last run of its block. A run nests only at the top level or under a run, so it never lifts a thread's block. */
export const blockTime = (t: ThreadNode, matched?: Matched): Time => newest([...flat(t), ...runsOf(t)], matched);

/** The hover of a row age: what the time is, and the thread that gives it when that is not the row. */
export function ageTip(t: ThreadNode, { at, by }: Time): string | undefined {
  if (!by) return undefined;
  const what = by.run || by.lastRun ? "Last run" : "Created";
  return `${what} ${new Date(at).toLocaleString()}${by.id === t.id ? "" : ` · ${by.title}`}`;
}

/** The hover of a header, which shows no age: "Last run <date> · <title>". */
export const headerTip = ({ at, by }: Time): string | undefined =>
  by ? `Last run ${new Date(at).toLocaleString()} · ${by.title}` : undefined;

/** The time of a list of groups: a stack run or a map block. */
export const groupTime = (bs: Group[], matched?: Matched): Time =>
  newest(
    bs.flatMap((b) => [...allThreads(b), ...allRuns(b)]),
    matched,
  );

/** Stable sort, newest first. */
export const byNewest = <T>(items: T[], by: (t: T) => number): T[] =>
  items.toSorted((a, b) => Number(by(b) > by(a)) - Number(by(b) < by(a)));

/**
 * Sorts an arranged tree by Last run (`matched`: the nodes that count first, see `counted`). In the Linear shape, the top-level
 * items sort by block time, newest first. In the T3 shape, they keep their order.
 * In every container, the groups, stack runs and loose threads sort together, newest first; a stack run moves as one
 * block and keeps its inner order. Milestones of a Linear project keep their order.
 * Subthreads keep their order. Ties keep the input order. The input is not changed.
 * A pinned item leads its list; pins sort among themselves.
 */
export function sortTree(projects: Group[], matched?: Matched, pins: ReadonlySet<string> = new Set()): Group[] {
  const sortGroup = (b: Group): Group => (b.kind === "loose" || b.kind === "stack" ? b : sortList(b));
  const sortList = (b: Group): Group => ({
    ...b,
    groups: pinFirst(
      byNewest(stackRuns(b.groups), (run) => groupTime(run, matched).at),
      (run) => unitPinId(runUnitId(b.id, run), run),
      pins,
    ).flatMap((run) => (run[0].stack ? run : run.map(sortGroup))),
  });
  const top = projects.map((p) =>
    p.kind === "loose" ? p : p.kind === "linear-project" ? { ...p, groups: p.groups.map(sortList) } : sortList(p),
  );
  return isLinear(projects)
    ? pinFirst(
        byNewest(top, (p) => groupTime([p], matched).at),
        (p) => unitPinId(p.id, p),
        pins,
      )
    : top;
}

/** The `view-transition-name` of a thread row (`t`), a stack rail (`s`) or a section header (`sec`). */
export const vtName = (kind: "t" | "s" | "sec", id: string): string => `${kind}-${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;

/** How a push changes the row order: `moved` rows left their relative place, `stable` ids keep their place. */
export type OrderDiff = { moved: number; stable: Set<string> };

/** Above this many moved rows a push commits with no transition. */
export const MAX_MOVED = 60;

/** The names that stay off in a transition, or `null` when the transition must not run. No diff is a user switch. */
export const vtSkip = (diff?: OrderDiff): ReadonlySet<string> | null =>
  !diff ? new Set() : diff.moved > MAX_MOVED ? null : new Set([...diff.stable].map((id) => vtName("t", id)));

/** The surfaces that sit above the rows: fixed or sticky elements and popper menus. */
const LIFT = ".fixed, .sticky, [data-radix-popper-content-wrapper]";

/** The list scroller; it clips the row groups during a transition. */
const SCROLLER = "[data-list-scroller]";

/** The stable name of each lifted element, so it keeps one name between the old and new capture. */
const liftNames = new WeakMap<Element, string>();
let lifts = 0;

/**
 * Sets the `view-transition-name` of each `[data-vt]` row that is not in `skip` and not inside a leaving (`inert`) row.
 * In the flat layout `stable` also holds section keys; their `t-` names match no row. A name that an earlier row took
 * stays off the later rows: a unit in two sections shows twice, and a repeated name aborts the transition. Also names
 * the list scroller `list` and each lifted surface outside a leaving row, so the surface stays above the rows.
 */
export const nameRows = (root: ParentNode, skip: ReadonlySet<string>) => {
  const taken = new Set<string>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-vt]")) {
    const name = el.dataset.vt!;
    if (skip.has(name) || el.closest("[inert]") || taken.has(name)) continue;
    taken.add(name);
    el.style.viewTransitionName = name;
  }
  const scroller = root.querySelector<HTMLElement>(SCROLLER);
  if (scroller) scroller.style.viewTransitionName = "list";
  for (const el of root.querySelectorAll<HTMLElement>(LIFT)) {
    if (el.closest("[inert]")) continue;
    if (!liftNames.has(el)) liftNames.set(el, `lift-${++lifts}`);
    el.style.viewTransitionName = liftNames.get(el)!;
  }
};

/** Removes every `view-transition-name` that `nameRows` set. */
export const clearNames = (root: ParentNode) => {
  for (const el of root.querySelectorAll<HTMLElement>(`[data-vt], ${SCROLLER}, ${LIFT}`))
    el.style.viewTransitionName = "";
};

/** One row of the flat list: a thread, or a PR stack that moves as one block. */
export type FlatUnit =
  | { kind: "thread"; id: string; unit: string; t: ThreadNode; project: Group; review: boolean }
  | { kind: "stack"; id: string; unit: string; run: Group[]; project: Group };

export type FlatItem =
  | FlatUnit
  | {
      kind: "section";
      id: string;
      key: string;
      label: string;
      count: number;
      open: boolean;
      of: SectionOf;
    };

/** The pin id of a flat unit: a thread pins as in the tree, a stack by its unit id. */
export const flatPinId = (u: FlatUnit): string => (u.kind === "thread" ? pinIdOf(u.t) : u.unit);

const stackUnit = (run: Group[], project: Group): FlatUnit => {
  const id = `stack:${project.id}:${run[0].stack!.id}`;
  return { kind: "stack", id, unit: id, run, project };
};

const threadUnit = (t: ThreadNode, project: Group, review: boolean): FlatUnit => ({
  kind: "thread",
  id: `t:${t.id}`,
  unit: `t:${t.id}`,
  t,
  project,
  review,
});

/**
 * The units of an arranged tree, in order: per top-level item, a stack run (one unit), other groups walked in
 * order, then the threads of the item. Subthreads stay in `t.children`.
 */
export function flatten(projects: Group[]): FlatUnit[] {
  return projects.flatMap((p) => {
    const walk = (b: Group, review: boolean): FlatUnit[] => [
      ...stackRuns(b.groups).flatMap((run): FlatUnit[] =>
        run[0].stack ? [stackUnit(run, p)] : run.flatMap((g) => walk(g, review || g.kind === "review")),
      ),
      ...b.threads.map((t) => threadUnit(t, p, review)),
    ];
    return walk(p, p.kind === "review");
  });
}

/** All threads of a unit, subthreads at any depth. */
const everyThread = (u: FlatUnit): ThreadNode[] => (u.kind === "thread" ? flat(u.t) : u.run.flatMap(allThreads));

/** `everyThread` with the run nodes: the nodes that place a unit by status. */
const placing = (u: FlatUnit): ThreadNode[] => (u.kind === "thread" ? [...flat(u.t), ...runsOf(u.t)] : everyThread(u));

/** The id of the flat unit that holds thread `threadId`, settled subthreads included, or null. */
export const flatItemOf = (items: FlatItem[], threadId: string): string | null =>
  items.find((i) => i.kind !== "section" && placing(i).some((t) => t.id === threadId))?.id ?? null;

/**
 * The threads that place and sort a unit: all its threads, subthreads at any depth, without the settled ones.
 * When all are settled, all of them.
 */
const unitThreads = (u: FlatUnit): ThreadNode[] => {
  const all = placing(u);
  const live = all.filter((t) => !t.settled);
  return live.length > 0 ? live : all;
};

/** Sorts units across projects, newest first. A stack counts its newest thread. Ties keep the input order. */
export const sortFlat = (units: FlatUnit[], matched?: Matched): FlatUnit[] =>
  byNewest(units, (u) => (u.kind === "thread" ? blockTime(u.t, matched) : groupTime(u.run, matched)).at);

/** The status sections, most urgent first. */
export const SECTIONS: [key: string, label: string, statuses: Status[]][] = [
  ["needs-input", "Needs input", ["needs-input"]],
  ["plan-ready", "Plan ready", ["plan-ready"]],
  ["your-turn", "Your turn", ["your-turn"]],
  ["failed", "Failed", ["failed", "interrupted"]],
  ["working", "Working", ["working", "starting", "blocked"]],
  ["idle", "Idle and snoozed", ["idle", "snoozed"]],
  ["done", "Done", ["done"]],
];

/** A closed branch with this many threads or more shows counts, not one icon per thread. */
const COUNTS_FROM = 5;

/** The threads of a closed branch per status section, in section order, with the first status of the section for its icon. Empty with fewer than 5 threads. */
export const closedCounts = (ts: ThreadNode[]): { status: Status; label: string; n: number }[] =>
  ts.length < COUNTS_FROM
    ? []
    : SECTIONS.map(([, label, statuses]) => ({
        status: statuses[0],
        label: label.toLowerCase(),
        n: ts.filter((t) => statuses.includes(t.status)).length,
      })).filter((g) => g.n > 0);

/** The sections that sort by Wait, oldest first, and have no drag. */
export const WAIT_SECTIONS = new Set<string>(NEEDS_YOU.map((s) => `status:${s}`));

/** The values of one facet of a node as sections key them: label names fold to lower case. */
const sectionValues = (t: ThreadNode, facet: GroupFacet): string[] =>
  facetValues(t, facet).map((v) => (facet === "label" ? v.toLowerCase() : v));

/** The oldest `since` of the unit threads that have status value `value`. `null` when none has one. */
const waitOf = (u: FlatUnit, value: string): string | null =>
  unitThreads(u)
    .filter((t) => sectionValues(t, "status").includes(value))
    .map((t) => t.since)
    .toSorted(bySince)[0] ?? null;

type Section = { key: string; label: string; of: SectionOf; units: FlatUnit[] };

/**
 * The section values of a facet, in order: its fixed values, or for Watched label the Settings names then None. Values
 * that are in `seen` and not listed go last, in first-seen order.
 */
const facetOrder = (facet: GroupFacet, labels: string[], seen: string[]): { key: string; label: string }[] => {
  const listed =
    facet === "label"
      ? [...labels.map((name) => ({ key: name.toLowerCase(), label: name })), { key: "none", label: "None" }]
      : [...(FACETS[facet].values ?? [])];
  const known = new Set(listed.map((v) => v.key));
  return [...listed, ...seen.filter((v) => !known.has(v)).map((v) => ({ key: v, label: v }))];
};

/**
 * Groups units by the values of `facet`, in the facet order, and drops empty sections. A unit goes in the section of
 * each value that one of its counted members has: the matched nodes, or without `matched` the unsettled ones. Units
 * keep their input order, except in a waiting section: there the oldest Wait comes first, units with no Wait last, and
 * ties keep the input order. A pinned unit leads a waiting section.
 */
export function sections(
  units: FlatUnit[],
  facet: GroupFacet,
  matched?: Matched,
  labels: string[] = [],
  pins: ReadonlySet<string> = new Set(),
): Section[] {
  const valuesOf = (u: FlatUnit) =>
    new Set(
      (matched ? placing(u).filter((t) => matched.has(t.id)) : unitThreads(u)).flatMap((t) => sectionValues(t, facet)),
    );
  const held = units.map((u) => [u, valuesOf(u)] as const);
  const seen = [...new Set(held.flatMap(([, values]) => [...values]))];
  return facetOrder(facet, labels, seen)
    .map(({ key: value, label }): Section => {
      const key = `${facet}:${value}`;
      const inSection = held.filter(([, values]) => values.has(value)).map(([u]) => u);
      return {
        key,
        label,
        of: { facet, value },
        units: WAIT_SECTIONS.has(key)
          ? pinFirst(
              inSection.toSorted((a, b) => bySince(waitOf(a, value), waitOf(b, value))),
              flatPinId,
              pins,
            )
          : inSection,
      };
    })
    .filter((s) => s.units.length > 0);
}

/** True when the thread is a context row in section `s`: it is settled or lacks the value. */
export const isContext = (t: ThreadNode, s: SectionOf): boolean =>
  t.settled || !sectionValues(t, s.facet).includes(s.value);

/** True when a stack row folds in section `s`: it and all its subthreads are context rows. */
export const folds = (t: ThreadNode, s: SectionOf): boolean => flat(t).every((x) => isContext(x, s));

/**
 * The flat sequence: the units, or section headers each followed by its units. A header counts the nodes that have
 * its value and match the view, subthreads included and run rows left out. Context rows are not counted. A unit in several
 * sections shows in each with the id `<unit id>@<section key>`. A section in `shut` keeps its header and count and gives
 * no units. `shut` does nothing without grouping.
 */
export const sequence = (
  units: FlatUnit[],
  groupBy: GroupBy,
  shut: ReadonlySet<string> = new Set(),
  matched?: Matched,
  labels: string[] = [],
  pins: ReadonlySet<string> = new Set(),
): FlatItem[] =>
  groupBy === "none"
    ? units
    : sections(units, groupBy, matched, labels, pins).flatMap((s): FlatItem[] => {
        const open = !shut.has(s.key);
        return [
          {
            kind: "section",
            id: `sec:${s.key}`,
            key: s.key,
            label: s.label,
            count: s.units.flatMap(everyThread).filter((t) => !isContext(t, s.of) && (!matched || matched.has(t.id)))
              .length,
            open,
            of: s.of,
          },
          ...(open ? s.units.map((u): FlatUnit => ({ ...u, id: `${u.unit}@${s.key}` })) : []),
        ];
      });

/** The ids that a flat item puts in the row-order signature. */
export const itemIds = (i: FlatItem): string[] =>
  i.kind === "stack" ? [i.id, ...i.run.flatMap(allThreads).map((t) => t.id)] : [i.id];

/** The fold-all ids of the flat list: each Lineage group and Map head, outer folds first. Sections never fold. */
export const flatFoldIds = (projects: Group[]): string[] =>
  projects.flatMap(function heads(g: Group): string[] {
    return [...g.groups.flatMap(heads), ...g.threads.flatMap(mapFolds)];
  });

/** The stored order key of the flat list. It is kept apart from the tree lists. */
export const FLAT = "flat";
/** The drag list of one section. A row drags only inside its section. */
export const sectionList = (key: string) => `${FLAT}:${key}`;

/**
 * The drag lists of a flat sequence: each unit id once under `FLAT`, and the item ids of each section header. A
 * waiting section has no list, and its units are not under `FLAT`, so its rows have no drag. A pinned unit goes to
 * the pinned part of both lists, which exists only when it holds a unit.
 */
export function flatLists(items: FlatItem[], pins: ReadonlySet<string> = new Set()): Map<string, string[]> {
  const lists = new Map<string, string[]>([[FLAT, []]]);
  const listed = new Set<string>();
  let section: string | undefined;
  let waiting = false;
  const add = (list: string, id: string) => {
    if (!lists.has(list)) lists.set(list, []);
    lists.get(list)!.push(id);
  };
  for (const i of items) {
    if (i.kind === "section") {
      waiting = WAIT_SECTIONS.has(i.key);
      section = waiting ? undefined : sectionList(i.key);
      if (section) lists.set(section, []);
    } else if (!waiting) {
      const pinned = pins.has(flatPinId(i));
      if (!listed.has(i.unit)) {
        listed.add(i.unit);
        add(pinned ? pinnedList(FLAT) : FLAT, i.unit);
      }
      if (section) add(pinned ? pinnedList(section) : section, i.id);
    }
  }
  return lists;
}

/** The ids of the Map heads above thread `id` inside the top-level node `t`. */
const mapHeadsTo = (t: ThreadNode, id: string): string[] =>
  t.children.some((c) => flat(c).some((x) => x.id === id))
    ? [...(t.map ? [t.id] : []), ...t.children.flatMap((c) => mapHeadsTo(c, id))]
    : [];

/** The `branch:` fold of every chain in the groups of stack `stack` under `parent`. */
const branchFolds = (parent: Group, stack: string): string[] => [
  ...new Set(
    parent.groups.flatMap((g) =>
      g.stack?.id === stack ? g.threads.flatMap((t) => (t.branch ? [`branch:${stack}:${t.branch.chain}`] : [])) : [],
    ),
  ),
];

/**
 * The fold ids to open so that the row of thread `id` shows in the tree: every branch on the path to it, from the
 * project down, the rail and the branch folds of each PR stack on the path, and the Map heads above it. Empty when the thread is not in `projects`.
 */
export function pathFolds(projects: Group[], id: string): string[] {
  const walk = (b: Group): Group[] | null => {
    if (b.threads.some((t) => flat(t).some((x) => x.id === id))) return [b];
    for (const c of b.groups) {
      const path = walk(c);
      if (path) return [b, ...path];
    }
    return null;
  };
  for (const p of projects) {
    const path = walk(p);
    if (path)
      return [
        ...path.flatMap((b, i) =>
          b.kind === "loose"
            ? []
            : b.stack
              ? [b.id, `rail:${b.stack.id}`, `merged:${b.stack.id}`, ...branchFolds(path[i - 1], b.stack.id)]
              : [b.id],
        ),
        ...path.at(-1)!.threads.flatMap((t) => mapHeadsTo(t, id)),
      ];
  }
  return [];
}

/** The key of the first section whose unit holds thread `id`, subthreads at any depth. Null when no section does. */
export const sectionHolding = (
  units: FlatUnit[],
  groupBy: GroupBy,
  matched: Matched,
  labels: string[],
  id: string,
): string | null =>
  groupBy === "none"
    ? null
    : (sections(units, groupBy, matched, labels).find((s) =>
        s.units.some((u) => everyThread(u).some((t) => t.id === id)),
      )?.key ?? null);
