import { describe, expect, test } from "bun:test";

import { foldIds } from "../src/page/format.ts";
import { applyOrder, arrange, pinFirst, pinnedList } from "../src/page/order.ts";
import {
  activity,
  ageTip,
  blockTime,
  clearNames,
  closedCounts,
  counted,
  FLAT,
  flatFoldIds,
  flatItemOf,
  flatLists,
  flatPinId,
  flatten,
  folds,
  groupTime,
  headerTip,
  isContext,
  itemIds,
  lastRunOf,
  MAX_MOVED,
  nameRows,
  pathFolds,
  sectionHolding,
  sectionList,
  sections,
  sequence,
  sortFlat,
  sortTree,
  subgroupOf,
  subHolding,
  subLists,
  subsections,
  unAt,
  vtName,
  vtSkip,
  type FlatUnit,
} from "../src/page/view.ts";
import { allThreads, REVIEWS, type Group, type GroupKind, type Status, type ThreadNode } from "../src/shared/tree.ts";
import type { GroupFacet } from "../src/shared/views.ts";

const T = (n: number) => `2026-11-12T12:00:${String(n).padStart(2, "0")}.000Z`;
const thread = (
  id: string,
  run: number | null = null,
  children: ThreadNode[] = [],
  status: Status = "working",
): ThreadNode => ({
  id,
  href: `/${id}`,
  title: id,
  key: null,
  linear: null,
  status,
  phrase: status,
  since: null,
  raw: status,
  updatedAt: T(0),
  lastRun: run === null ? null : T(run),
  settled: false,
  review: false,
  input: false,
  snoozedUntil: null,
  stack: null,
  prs: [],
  detail: {} as ThreadNode["detail"],
  children,
});
const branch = (
  id: string,
  threads: ThreadNode[] = [],
  groups: Group[] = [],
  stack?: string,
  kind: GroupKind = "stack",
): Group => ({
  id,
  label: id,
  kind,
  ...(stack && { stack: { id: stack, total: 2, base: null } }),
  groups,
  threads,
});
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
const project = (id: string, groups: Group[]) => branch(id, [], groups, undefined, "project");
/** A one-thread headerless group, as the page builds it for a loose thread. */
const loose = (t: ThreadNode) => branch(`t:${t.id}`, [t], [], undefined, "loose");

/** A thread with no run, created at second `n`. */
const created = (id: string, n: number, children: ThreadNode[] = []): ThreadNode => {
  const t = thread(id, null, children);
  t.detail = { createdAt: T(n) } as ThreadNode["detail"];
  return t;
};
const settledT = (t: ThreadNode): ThreadNode => ({ ...t, settled: true });
const snoozedT = (t: ThreadNode): ThreadNode => ({ ...t, status: "snoozed" });
const runAt = (id: string, updated: number, children: ThreadNode[] = []): ThreadNode => ({
  ...thread(id, null, children),
  updatedAt: T(updated),
  run: {} as ThreadNode["run"],
});
const mapHeader = (id: string, children: ThreadNode[]): ThreadNode => ({
  ...thread(id, null, children),
  map: { name: id, header: true, href: null },
});

describe("lastRunOf", () => {
  test("is the Last run of a thread", () => {
    expect(lastRunOf(thread("a", 4))).toBe(Date.parse(T(4)));
  });
  test("is the creation time when the thread has no run", () => {
    expect(lastRunOf(created("a", 3))).toBe(Date.parse(T(3)));
  });
  test("is updatedAt for a run node", () => {
    expect(lastRunOf(runAt("r", 6))).toBe(Date.parse(T(6)));
  });
  test("is -Infinity for a Map header and for a missing time", () => {
    expect(lastRunOf(mapHeader("m", [thread("a", 5)]))).toBe(-Infinity);
    expect(lastRunOf(thread("a"))).toBe(-Infinity);
  });
});

describe("counted", () => {
  test("drops settled nodes unless all are settled", () => {
    const [a, b] = [thread("a", 1), settledT(thread("b", 2))];
    expect(ids(counted([a, b]))).toEqual(["a"]);
    expect(ids(counted([b]))).toEqual(["b"]);
  });
  test("takes the matched nodes, and the unsettled ones when none is matched", () => {
    const [a, b] = [thread("a", 1), thread("b", 2)];
    expect(ids(counted([a, b]))).toEqual(["a", "b"]);
    expect(ids(counted([a, b], new Set(["a"])))).toEqual(["a"]);
    expect(ids(counted([a, settledT(b)], new Set(["b"])))).toEqual(["a"]);
    expect(ids(counted([settledT(a), settledT(b)], new Set()))).toEqual(["a", "b"]);
  });
});

describe("blockTime", () => {
  test("gives the newest subthread as by", () => {
    const c = thread("c", 5);
    const time = blockTime(thread("a", 1, [c, thread("d", 3)]));
    expect(time.at).toBe(Date.parse(T(5)));
    expect(time.by).toBe(c);
  });
  test("a thread with no subthreads gives itself", () => {
    const a = thread("a", 2);
    expect(blockTime(a).by).toBe(a);
  });
  test("a run node takes the newer step thread", () => {
    const step = thread("s", 7);
    expect(blockTime(runAt("r", 2, [step])).by).toBe(step);
    expect(blockTime(runAt("r", 9, [step])).at).toBe(Date.parse(T(9)));
  });
  test("a map thread node takes a newer member", () => {
    const m = thread("m", 8);
    const head = { ...thread("h", 1, [m]), map: { name: "h", header: false, href: null } };
    expect(blockTime(head).by).toBe(m);
  });
  test("a Map header node takes its newest member", () => {
    const m = thread("m", 8);
    expect(blockTime(mapHeader("h", [thread("x", 1), m])).by).toBe(m);
  });
});

describe("ageTip and headerTip", () => {
  const at = Date.parse(T(5));
  const date = new Date(at).toLocaleString();
  test("name the time, and the thread that gives it", () => {
    const [a, c] = [thread("a", 1), thread("c", 5)];
    expect(ageTip(a, { at, by: a })).toBe(`Last run ${date}`);
    expect(ageTip(a, { at, by: c })).toBe(`Last run ${date} · c`);
    expect(headerTip({ at, by: c })).toBe(`Last run ${date} · c`);
  });
  test("add no suffix for a copy of the row with the same id", () => {
    const a = thread("a", 5);
    expect(ageTip({ ...a, children: [] }, { at, by: a })).toBe(`Last run ${date}`);
  });
  test("say Created for a thread with no run, and nothing with no time", () => {
    const a = created("a", 5);
    expect(ageTip(a, { at, by: a })).toBe(`Created ${date}`);
    expect(ageTip(a, { at: -Infinity, by: null })).toBeUndefined();
    expect(headerTip({ at: -Infinity, by: null })).toBeUndefined();
  });
});

describe("groupTime", () => {
  test("is the newest counted thread of the groups", () => {
    const b = thread("b", 6);
    expect(groupTime([branch("g1", [thread("a", 2)]), branch("g2", [b])]).by).toBe(b);
  });
});

describe("sortTree", () => {
  test("sorts threads newest first, null last, ties in input order", () => {
    const [p] = sortTree([
      project("p", [
        loose(thread("old", 1)),
        loose(thread("none")),
        loose(thread("new", 9)),
        loose(thread("tie1", 4)),
        loose(thread("tie2", 4)),
      ]),
    ]);
    expect(ids(p.groups)).toEqual(["t:new", "t:tie1", "t:tie2", "t:old", "t:none"]);
  });

  test("sorts groups by their newest thread, a subthread included", () => {
    const [p] = sortTree([
      project("p", [
        branch("g1", [thread("a", 2)]),
        branch("g2", [thread("b", 1, [thread("c", 8)])]),
        branch("g3", [thread("d", 5)]),
      ]),
    ]);
    expect(ids(p.groups)).toEqual(["g2", "g3", "g1"]);
  });

  test("sorts a thread with no run by its creation, not last", () => {
    const [p] = sortTree([project("p", [loose(thread("old", 1)), loose(created("c", 5)), loose(thread("none"))])]);
    expect(ids(p.groups)).toEqual(["t:c", "t:old", "t:none"]);
  });

  test("a settled newer subthread does not lift its parent", () => {
    const [p] = sortTree([project("p", [loose(thread("a", 2, [settledT(thread("s", 9))])), loose(thread("b", 5))])]);
    expect(ids(p.groups)).toEqual(["t:b", "t:a"]);
  });

  test("a newer subthread that is not matched lifts its parent only when no thread of the block is matched", () => {
    const tree = () => [project("p", [loose(thread("a", 2, [snoozedT(thread("s", 9))])), loose(thread("b", 5))])];
    expect(ids(sortTree(tree())[0].groups)).toEqual(["t:a", "t:b"]);
    expect(ids(sortTree(tree(), new Set(["a", "b"]))[0].groups)).toEqual(["t:b", "t:a"]);
    expect(ids(sortTree(tree(), new Set(["b"]))[0].groups)).toEqual(["t:a", "t:b"]);
  });

  test("sorts the stack runs and loose threads of a milestone together by block time", () => {
    const lin = (b: Group): Group => ({ ...b, linear: {} });
    const p = lin(
      branch(
        "lp:s",
        [],
        [
          lin(
            branch(
              "lm:m",
              [],
              [
                branch("lm:m:K1", [thread("a", 1)], [], "s1"),
                loose(thread("l", 5)),
                branch("lm:m:K2", [thread("b", 9)], [], "s2"),
              ],
              undefined,
              "milestone",
            ),
          ),
        ],
        undefined,
        "linear-project",
      ),
    );
    expect(ids(sortTree([p])[0].groups[0].groups)).toEqual(["lm:m:K2", "t:l", "lm:m:K1"]);
  });

  test("sorts Reviews, stack groups and loose threads together, and sorts inside them", () => {
    const [p] = sortTree([
      project("p", [
        loose(thread("n", 9)),
        branch("g", [thread("a", 5)]),
        branch(REVIEWS, [], [loose(thread("x", 1)), loose(thread("z", 7)), loose(thread("y", 2))], undefined, "review"),
      ]),
    ]);
    expect(ids(p.groups)).toEqual(["t:n", REVIEWS, "g"]);
    expect(ids(p.groups[1].groups)).toEqual(["t:z", "t:y", "t:x"]);
  });

  test("moves a stack run as one block and keeps its inner order", () => {
    const [p] = sortTree([
      project("p", [
        branch("s1", [thread("a", 1), thread("b", 2)], [], "st"),
        branch("s2", [thread("c", 3), thread("d", 9)], [], "st"),
        branch("g", [thread("e", 5)]),
        branch("h", [thread("f", 4)]),
      ]),
    ]);
    expect(ids(p.groups)).toEqual(["s1", "s2", "g", "h"]);
    expect(ids(p.groups[0].threads)).toEqual(["a", "b"]);
    expect(ids(p.groups[1].threads)).toEqual(["c", "d"]);
    const [q] = sortTree([
      project("p", [
        branch("g", [thread("e", 10)]),
        branch("s1", [thread("a", 1)], [], "st"),
        branch("s2", [thread("c", 3), thread("d", 9)], [], "st"),
      ]),
    ]);
    expect(ids(q.groups)).toEqual(["g", "s1", "s2"]);
    const [r] = sortTree([
      project("p", [
        branch("g", [thread("e", 2)]),
        branch("s1", [thread("a", 1)], [], "st"),
        branch("s2", [thread("c", 3), thread("d", 9)], [], "st"),
      ]),
    ]);
    expect(ids(r.groups)).toEqual(["s1", "s2", "g"]);
  });

  test("keeps the thread order in a stack run of one group", () => {
    const [p] = sortTree([
      project("p", [branch("g", [thread("e", 2)]), branch("s1", [thread("a", 1), thread("b", 9)], [], "st")]),
    ]);
    expect(ids(p.groups)).toEqual(["s1", "g"]);
    expect(ids(p.groups[0].threads)).toEqual(["a", "b"]);
  });

  test("keeps subthread order and project order", () => {
    const out = sortTree([
      project("p1", [branch("g", [thread("a", 1, [thread("c1", 1), thread("c2", 9)])])]),
      project("p2", [branch("g", [thread("b", 9)])]),
    ]);
    expect(ids(out)).toEqual(["p1", "p2"]);
    expect(ids(out[0].groups[0].threads[0].children)).toEqual(["c1", "c2"]);
  });

  test("does not change the input", () => {
    const input = [project("p", [branch("g", [thread("a", 1), thread("b", 2)])])];
    sortTree(input);
    expect(ids(input[0].groups[0].threads)).toEqual(["a", "b"]);
  });
});

describe("vtName", () => {
  test("replaces characters that a CSS name cannot hold", () => {
    expect(vtName("t", "env:1/abc.d")).toBe("t-env_1_abc_d");
    expect(vtName("s", "stack:p:1")).toBe("s-stack_p_1");
  });
});

describe("vtSkip", () => {
  const diff = (moved: number, keep: string[] = []) => ({ moved, stable: new Set(keep) });
  test("more than the cap of moved rows skips the transition", () => {
    expect(vtSkip(diff(MAX_MOVED + 1))).toBeNull();
    expect(vtSkip(diff(MAX_MOVED))).toBeInstanceOf(Set);
  });
  test("the stable ids become thread names", () => {
    expect(vtSkip(diff(1, ["a", "c"]))).toEqual(new Set(["t-a", "t-c"]));
  });
});

describe("nameRows and clearNames", () => {
  type Fake = {
    dataset: { vt?: string };
    style: { viewTransitionName: string };
    closest: (s: string) => unknown;
  };
  const el = (vt?: string, inert = false): Fake => ({
    dataset: { vt },
    style: { viewTransitionName: "" },
    closest: (s) => (s === "[inert]" && inert ? {} : null),
  });
  /** Each selector returns its own elements. */
  const root = (rows: Fake[], scroller: Fake | null = null, lifts: Fake[] = []) =>
    ({
      querySelectorAll: (s: string) =>
        s === "[data-vt]"
          ? rows
          : s.startsWith("[data-vt],")
            ? [...rows, ...(scroller ? [scroller] : []), ...lifts]
            : lifts,
      querySelector: () => scroller,
    }) as unknown as ParentNode;
  test("names every row except a skipped one and one inside an inert row", () => {
    const [skipped, leaving, row, rail, section] = [el("t-a"), el("t-b", true), el("t-c"), el("s-x"), el("sec-y")];
    nameRows(root([skipped, leaving, row, rail, section]), new Set(["t-a"]));
    expect(skipped.style.viewTransitionName).toBe("");
    expect(leaving.style.viewTransitionName).toBe("");
    expect(row.style.viewTransitionName).toBe("t-c");
    expect(rail.style.viewTransitionName).toBe("s-x");
    expect(section.style.viewTransitionName).toBe("sec-y");
  });
  test("names a repeated data-vt once, on its first row", () => {
    const els = [el("t-a"), el("t-b"), el("t-a")];
    nameRows(root(els), new Set());
    expect(els.map((e) => e.style.viewTransitionName)).toEqual(["t-a", "t-b", ""]);
  });
  test("names the list scroller and keeps a stable name per lifted surface, skipping one in an inert row", () => {
    const [scroller, bar, hidden] = [el(), el(), el(undefined, true)];
    nameRows(root([], scroller, [bar, hidden]), new Set());
    const name = bar.style.viewTransitionName;
    expect(scroller.style.viewTransitionName).toBe("list");
    expect(name).toMatch(/^lift-\d+$/);
    expect(hidden.style.viewTransitionName).toBe("");
    bar.style.viewTransitionName = "";
    nameRows(root([], scroller, [bar]), new Set());
    expect(bar.style.viewTransitionName).toBe(name);
  });
  test("clearNames empties row, list and lift names", () => {
    const [row, scroller, bar] = [el("t-a"), el(), el()];
    const r = root([row], scroller, [bar]);
    nameRows(r, new Set());
    clearNames(r);
    expect([row, scroller, bar].map((e) => e.style.viewTransitionName)).toEqual(["", "", ""]);
  });
});

describe("flatten", () => {
  const sample = () => [
    project("p1", [
      branch(REVIEWS, [], [branch("r1", [thread("rv")])], undefined, "review"),
      branch("g1", [thread("a", 1, [thread("sub")]), thread("b")]),
      branch("s1", [thread("c")], [], "st"),
      branch("s2", [thread("d")], [], "st"),
      branch("g2", [thread("e")]),
      loose(thread("n")),
    ]),
    project("p2", [branch("g3", [thread("f")])]),
  ];
  const out = flatten(sample());

  test("goes project by project, each list in order", () => {
    expect(ids(out)).toEqual(["t:rv", "t:a", "t:b", "stack:p1:st", "t:e", "t:n", "t:f"]);
  });
  test("flags review threads and names the project", () => {
    const flags = out.flatMap((u) => (u.kind === "thread" ? [[u.id, u.review, u.project.id]] : []));
    expect(flags[0]).toEqual(["t:rv", true, "p1"]);
    expect(flags.at(-1)).toEqual(["t:f", false, "p2"]);
  });
  test("a unit with branch threads is one stack unit", () => {
    const virtual = {
      ...thread("v"),
      stack: null,
      branch: { kind: "virtual", pos: 1, total: 1, parent: 2 },
    } as ThreadNode;
    const [unit] = flatten([project("p", [branch("s1", [thread("c"), virtual], [], "st")])]);
    expect(unit.kind === "stack" && unit.run.flatMap((g) => g.threads.map((t) => t.id))).toEqual(["c", "v"]);
  });
  test("makes a stack run one unit and leaves subthreads in place", () => {
    const stack = out.find((u) => u.kind === "stack");
    expect(stack?.kind === "stack" && ids(stack.run)).toEqual(["s1", "s2"]);
    expect(out.some((u) => u.id === "t:sub")).toBe(false);
  });
});

describe("sortFlat", () => {
  test("sorts across projects, a stack by its newest thread, and keeps ties", () => {
    const units = flatten([
      project("p1", [branch("g1", [thread("a", 1), thread("b", 5)]), branch("s1", [thread("c", 9)], [], "st")]),
      project("p2", [branch("g2", [thread("d", 5), thread("e", 7)])]),
    ]);
    expect(ids(sortFlat(units))).toEqual(["stack:p1:st", "t:e", "t:b", "t:d", "t:a"]);
  });
});

describe("sections", () => {
  const unit = (id: string, status: Status) =>
    flatten([project("p", [branch(`g${id}`, [thread(id, 1, [], status)])])])[0];
  const withPrs = (id: string, prs: Partial<ThreadNode["prs"][number]>[]): ThreadNode =>
    ({ ...thread(id, 1), prs: prs.map((p) => ({ state: "open", labels: [], ...p })) }) as ThreadNode;
  const keys = (units: ReturnType<typeof flatten>, facet: GroupFacet, matched?: Set<string>, labels: string[] = []) =>
    sections(units, facet, matched, labels).map((s) => [s.key, ids(s.units)]);
  test("orders sections, hides empty ones, and maps statuses", () => {
    const units = [
      unit("a", "done"),
      unit("b", "interrupted"),
      unit("c", "starting"),
      unit("d", "snoozed"),
      unit("e", "idle"),
      unit("f", "blocked"),
      unit("g", "needs-input"),
    ];
    expect(keys(units, "status")).toEqual([
      ["status:needs-input", ["t:g"]],
      ["status:failed", ["t:b"]],
      ["status:working", ["t:c", "t:f"]],
      ["status:idle", ["t:e"]],
      ["status:snoozed", ["t:d"]],
      ["status:done", ["t:a"]],
    ]);
  });
  test("shows a unit under the status of each member, and the other members are context rows", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    expect(keys([u], "status")).toEqual([
      ["status:working", ["t:a"]],
      ["status:idle", ["t:a"]],
    ]);
    expect(isContext(thread("c", 1, [], "idle"), [{ facet: "status", value: "working" }])).toBe(true);
    expect(isContext(thread("a", 1, [], "working"), [{ facet: "status", value: "working" }])).toBe(false);
  });
  test("places a unit by a subthread at any depth", () => {
    const deep = flatten([
      project("p", [branch("g", [thread("a", 1, [thread("b", 1, [thread("c", 1, [], "working")], "idle")], "idle")])]),
    ])[0];
    expect(keys([unit("x", "idle"), deep], "status")).toEqual([
      ["status:working", ["t:a"]],
      ["status:idle", ["t:x", "t:a"]],
    ]);
  });
  test("does not place a unit by a settled subthread", () => {
    const settled = { ...thread("c", 1, [], "needs-input"), settled: true };
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [settled], "done")])])]);
    expect(keys([u], "status")).toEqual([["status:done", ["t:a"]]]);
  });
  test("places a unit with only settled threads by all of them", () => {
    const child = { ...thread("c", 1, [], "needs-input"), settled: true };
    const [u] = flatten([project("p", [branch("g", [{ ...thread("a", 1, [child], "done"), settled: true }])])]);
    expect(keys([u], "status")).toEqual([
      ["status:needs-input", ["t:a"]],
      ["status:done", ["t:a"]],
    ]);
  });
  test("does not place a unit by an unmatched thread", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    expect(keys([u], "status", new Set(["c"]))).toEqual([["status:idle", ["t:a"]]]);
  });
  test("places a stack by a subthread of its thread", () => {
    const [stack] = flatten([
      project("p", [branch("s1", [thread("a", 1, [thread("c", 1, [], "needs-input")], "done")], [], "st")]),
    ]);
    expect(keys([stack], "status")).toEqual([
      ["status:needs-input", ["stack:p:st"]],
      ["status:done", ["stack:p:st"]],
    ]);
  });
  test("shows a stack with Passing and Failing members under Failing, then Passing", () => {
    const [stack] = flatten([
      project("p", [
        branch("s1", [withPrs("a", [{ checks: "passing" }])], [], "st"),
        branch("s2", [withPrs("b", [{ checks: "failing" }])], [], "st"),
      ]),
    ]);
    expect(keys([stack], "checks")).toEqual([
      ["checks:failing", ["stack:p:st"]],
      ["checks:passing", ["stack:p:st"]],
    ]);
  });
  test("orders the Watched label sections as in Settings, then None, folding case", () => {
    const labelled = (id: string, ...names: string[]) =>
      flatten([
        project("p", [branch(`g${id}`, [withPrs(id, [{ labels: names.map((name) => ({ name })) as never }])])]),
      ])[0];
    const units = [labelled("a", "bug"), labelled("b", "Ship"), labelled("c"), labelled("d", "Bug")];
    const out = sections(units, "label", undefined, ["Ship", "Bug"]);
    expect(out.map((s) => [s.key, s.label, ids(s.units)])).toEqual([
      ["label:ship", "Ship", ["t:b"]],
      ["label:bug", "Bug", ["t:a", "t:d"]],
      ["label:none", "None", ["t:c"]],
    ]);
  });
  test("puts a value that is not listed last", () => {
    const labelled = flatten([project("p", [branch("g", [withPrs("a", [{ labels: [{ name: "x" }] as never }])])])]);
    expect(sections(labelled, "label", undefined, ["Bug"]).map((s) => s.key)).toEqual(["label:x"]);
  });
  test("sequence adds a header with a count before each section, or none without grouping", () => {
    const units = [unit("a", "done"), unit("b", "done")];
    expect(sequence(units, "none")).toEqual(units);
    expect(sequence(units, "status").map((i) => [i.kind, i.id])).toEqual([
      ["section", "sec:status:done"],
      ["thread", "t:a@status:done"],
      ["thread", "t:b@status:done"],
    ]);
    const header = sequence(units, "status")[0];
    expect(header.kind === "section" && header.count).toBe(2);
    expect(header).toMatchObject({ label: "Done", of: [{ facet: "status", value: "done" }] });
  });
  test("sequence gives a unit in two sections a unique id and counts it in each", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    const items = sequence([u], "status");
    expect(items.map((i) => i.id)).toEqual([
      "sec:status:working",
      "t:a@status:working",
      "sec:status:idle",
      "t:a@status:idle",
    ]);
    expect(items.flatMap((i) => (i.kind === "section" ? [i.count] : []))).toEqual([1, 1]);
    expect(items.flatMap((i) => (i.kind === "section" ? [] : [i.unit]))).toEqual(["t:a", "t:a"]);
  });
  test("sequence counts the matching threads, subthreads included, without settled and context rows", () => {
    const needs = (id: string, kids: ThreadNode[] = []) => thread(id, 1, kids, "needs-input");
    const [a, stack] = flatten([
      project("p", [
        branch("g", [thread("a", 1, [needs("c", [needs("d")])], "idle")]),
        branch("s1", [needs("s1")], [], "st"),
        branch("s2", [thread("s2", 1, [], "done")], [], "st"),
        branch("s3", [{ ...needs("s3"), settled: true }], [], "st"),
      ]),
    ]);
    const header = sequence([a, stack], "status")[0];
    expect(header.kind === "section" && header.count).toBe(3);
  });
  test("folds a stack row only when it and its subthreads are context rows", () => {
    const needs = (kids: ThreadNode[] = []) => thread("n", 1, kids, "needs-input");
    const of = [{ facet: "status", value: "needs-input" }] as const;
    expect(folds(thread("a", 1, [], "done"), of)).toBe(true);
    expect(folds(thread("a", 1, [needs()], "done"), of)).toBe(false);
    expect(folds({ ...needs(), settled: true }, of)).toBe(true);
    expect(folds(needs(), of)).toBe(false);
  });
  describe("waiting sections", () => {
    const waiting = (
      id: string,
      since: number | null,
      status: Status = "your-turn",
      children: ThreadNode[] = [],
      run = 1,
    ) =>
      flatten([
        project("p", [
          branch(`g${id}`, [{ ...thread(id, run, children, status), since: since === null ? null : T(since) }]),
        ]),
      ])[0];
    const first = (units: ReturnType<typeof flatten>) => ids(sections(units, "status")[0].units);
    test("sorts Needs input, Plan ready and Your turn by the oldest since first", () => {
      for (const status of ["needs-input", "plan-ready", "your-turn"] as const)
        expect(first([waiting("a", 5, status), waiting("b", 2, status), waiting("c", 9, status)])).toEqual([
          "t:b",
          "t:a",
          "t:c",
        ]);
    });
    test("puts a unit with no since last and keeps ties in input order", () => {
      expect(
        first([waiting("a", null), waiting("b", 3), waiting("c", 3), waiting("d", null), waiting("e", 1)]),
      ).toEqual(["t:e", "t:b", "t:c", "t:a", "t:d"]);
    });
    test("sorts a stack by the oldest since of its threads in the section statuses", () => {
      const [stack] = flatten([
        project("p", [
          branch(
            "s1",
            [
              { ...thread("x", 1, [], "your-turn"), since: T(7) },
              { ...thread("z", 1, [], "your-turn"), since: T(3) },
              { ...thread("y", 1, [], "done"), since: T(1) },
            ],
            [],
            "st",
          ),
        ]),
      ]);
      expect(first([waiting("a", 5), stack, waiting("b", 9)])).toEqual(["stack:p:st", "t:a", "t:b"]);
    });
    test("sorts a unit by the since of its subthread", () => {
      const sub = { ...thread("c", 1, [], "your-turn"), since: T(1) };
      expect(first([waiting("a", 5, "your-turn", [sub]), waiting("b", 3)])).toEqual(["t:a", "t:b"]);
    });
    test("does not sort a unit by the since of a settled subthread", () => {
      const sub = { ...thread("c", 1, [], "your-turn"), since: T(1), settled: true };
      expect(first([waiting("a", 5, "your-turn", [sub]), waiting("b", 3)])).toEqual(["t:b", "t:a"]);
    });
    test("keeps the input order in other sections", () => {
      const units = [waiting("a", 5, "working"), waiting("b", 2, "working")];
      expect(first(units)).toEqual(["t:a", "t:b"]);
    });
    test("sorts by Wait for the manual and the last-updated order", () => {
      const units = [waiting("a", 5), waiting("b", 2), waiting("c", 9)];
      expect(first(units)).toEqual(["t:b", "t:a", "t:c"]);
      expect(first(sortFlat(units))).toEqual(["t:b", "t:a", "t:c"]);
      const tied = [waiting("d", 4), waiting("e", 4, "your-turn", [], 9)];
      expect(first(tied)).toEqual(["t:d", "t:e"]);
      expect(first(sortFlat(tied))).toEqual(["t:e", "t:d"]);
    });
    test("a run row with a matched status places its unit but adds no count", () => {
      const run = {
        ...thread("r", null, [], "needs-input"),
        run: { runId: "r", workflow: "w", state: "running", steps: [], detail: null },
      } as ThreadNode;
      const [u] = flatten([project("p", [branch("g", [run])])]);
      const header = sequence([u], "status", new Set(), new Set(["r"]))[0];
      expect(header).toMatchObject({ key: "status:needs-input", count: 0 });
    });
    test("keeps the input order without grouping", () => {
      const units = [waiting("a", 5), waiting("b", 2)];
      expect(sequence(units, "none")).toEqual(units);
    });
    test("puts a row that stops waiting back at its stored place", () => {
      const units = [waiting("a", 5), waiting("b", 2), waiting("c", 9, "working")];
      const stored = ["t:c", "t:a", "t:b"];
      const [, working] = sections(
        applyOrder(units, (u) => u.id, stored),
        "status",
      );
      expect(ids(working.units)).toEqual(["t:c"]);
      const stopped = [waiting("a", 5, "working"), units[1], units[2]];
      expect(
        sections(
          applyOrder(stopped, (u) => u.id, stored),
          "status",
        ).map((s) => [s.key, ids(s.units)]),
      ).toEqual([
        ["status:your-turn", ["t:b"]],
        ["status:working", ["t:c", "t:a"]],
      ]);
    });
  });
  test("itemIds lists a stack with its threads", () => {
    const [stack] = flatten([project("p", [branch("s1", [thread("a")], [], "st")])]);
    expect(itemIds(stack)).toEqual(["stack:p:st", "a"]);
  });
});

describe("flatLists", () => {
  const units = flatten([project("p", [branch("g", [thread("a", 1, [], "done"), thread("b", 1, [], "working")])])]);
  test("holds all unit ids under the flat key when ungrouped", () => {
    expect([...flatLists(sequence(units, "none"))]).toEqual([["flat", ["t:a", "t:b"]]]);
  });
  test("gives a waiting section no list and keeps its ids out of the flat list", () => {
    const mixed = flatten([
      project("p", [branch("g", [thread("a", 1, [], "your-turn"), thread("b", 1, [], "working")])]),
    ]);
    expect([...flatLists(sequence(mixed, "status"))]).toEqual([
      ["flat", ["t:b"]],
      ["flat:status:working", ["t:b@status:working"]],
    ]);
  });
  test("adds the item ids of each section when grouped", () => {
    expect([...flatLists(sequence(units, "status"))]).toEqual([
      ["flat", ["t:b", "t:a"]],
      ["flat:status:working", ["t:b@status:working"]],
      ["flat:status:done", ["t:a@status:done"]],
    ]);
  });
  test("holds a unit that shows in two sections once under the flat key", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    expect([...flatLists(sequence([u], "status"))]).toEqual([
      ["flat", ["t:a"]],
      ["flat:status:working", ["t:a@status:working"]],
      ["flat:status:idle", ["t:a@status:idle"]],
    ]);
  });
});

describe("closed sections", () => {
  const units = flatten([
    project("p", [
      branch("g", [thread("a", 1, [], "working"), thread("b", 1, [], "idle"), thread("c", 1, [], "done")]),
    ]),
  ]);
  const shut = new Set(["status:idle"]);
  test("keeps the header with the open count and drops the units", () => {
    const items = sequence(units, "status", shut);
    expect(items.map((i) => i.id)).toEqual([
      "sec:status:working",
      "t:a@status:working",
      "sec:status:idle",
      "sec:status:done",
      "t:c@status:done",
    ]);
    expect(items.find((i) => i.id === "sec:status:idle")).toMatchObject({ open: false, count: 1 });
    expect(items.find((i) => i.id === "sec:status:done")).toMatchObject({ open: true, count: 1 });
  });
  test("gives its units no drag", () => {
    const lists = flatLists(sequence(units, "status", shut));
    expect([...lists.values()].flat()).not.toContain("t:b");
    expect(lists.get("flat:status:idle")).toEqual([]);
  });
  test("does nothing with Group by None", () => {
    expect(sequence(units, "none", shut)).toEqual(units);
  });
});

describe("matched threads in sections", () => {
  const units = flatten([project("p", [branch("g", [thread("s", 1, [thread("d", 1, [], "done")], "snoozed")])])]);
  test("a unit places by its matched thread, and the section counts matched threads only", () => {
    const items = sequence(units, "status", new Set(), new Set(["d"]));
    expect(items.map((i) => i.id)).toEqual(["sec:status:done", "t:s@status:done"]);
    expect(items[0]).toMatchObject({ count: 1 });
  });
  test("with every thread matched, a snoozed parent and its done subthread show in two sections", () => {
    expect(sequence(units, "status").map((i) => i.id)).toEqual([
      "sec:status:snoozed",
      "t:s@status:snoozed",
      "sec:status:done",
      "t:s@status:done",
    ]);
  });
  test("a thread that is not matched is not counted", () => {
    const items = sequence(units, "status", new Set(), new Set(["s"]));
    expect(items[0]).toMatchObject({ id: "sec:status:snoozed", count: 1 });
  });
});

describe("closedCounts", () => {
  const some = (...st: Status[]) => st.map((s, i) => thread(`t${i}`, null, [], s));
  test("is empty with 4 threads", () => {
    expect(closedCounts(some("working", "working", "done", "done"))).toEqual([]);
  });
  test("counts a status group in section order, with the first status, a lower-case label, and no empty group", () => {
    const ts = some("done", "interrupted", "needs-input", "failed", "your-turn", "needs-input");
    expect(closedCounts(ts)).toEqual([
      { status: "needs-input", label: "needs input", n: 2 },
      { status: "your-turn", label: "your turn", n: 1 },
      { status: "failed", label: "failed", n: 2 },
      { status: "done", label: "done", n: 1 },
    ]);
  });
  test("counts subthreads toward the threshold", () => {
    const ts = [thread("a", null, some("working", "working", "working", "working"))];
    expect(closedCounts(allThreads(branch("b", ts))).length).toBe(1);
  });
});

const railed = (id: string, extra: object = {}): ThreadNode => ({
  ...thread(id),
  rail: { id: "r", total: 2, base: null },
  ...extra,
});
const mapHead = (children: ThreadNode[]): ThreadNode => ({
  ...thread("h", null, children),
  map: { name: "m", header: false, href: null },
});
describe("pathFolds", () => {
  const tree = [
    project("p1", [branch("g1", [thread("a")])]),
    project("p2", [
      branch(REVIEWS, [], [branch("r", [thread("x")])], undefined, "review"),
      branch("s1", [thread("b", null, [thread("c")])], [], "st"),
    ]),
  ];
  test("lists the groups from the project down", () => expect(pathFolds(tree, "x")).toEqual(["p2", REVIEWS, "r"]));
  test("adds the rail of a stack, and finds a subthread", () =>
    expect(pathFolds(tree, "c")).toEqual(["p2", "s1", "rail:st", "merged:st"]));
  test("opens the branch folds of a stack group that holds a branch thread", () => {
    const b = { ...thread("v"), branch: { kind: "virtual", pos: 1, total: 1, depth: 1, parent: 1, chain: 7, at: 0 } };
    const t = [
      project("p", [branch("s", [thread("m", 1), b as ThreadNode, { ...b, id: "v2" } as ThreadNode], [], "st")]),
    ];
    expect(pathFolds(t, "m")).toEqual(["p", "s", "rail:st", "merged:st", "branch:st:7"]);
  });
  test("is empty for an unknown thread", () => expect(pathFolds(tree, "zz")).toEqual([]));
  test("opens the rail of a merged member inside a Map head", () => {
    const projects = [project("p", [loose(mapHead([railed("a"), railed("b")]))])];
    expect(pathFolds(projects, "a")).toEqual(["p", "h", "rail:r", "merged:r"]);
  });
  test("opens the branch fold of a branch member in the rail of a Map head", () => {
    const b = { branch: { kind: "virtual", pos: 1, total: 1, depth: 1, parent: 1, chain: 7, at: 0 } };
    const projects = [project("p", [loose(mapHead([railed("a"), railed("b", b), railed("c", b)]))])];
    expect(pathFolds(projects, "a")).toEqual(["p", "h", "rail:r", "merged:r", "branch:r:7"]);
  });
  test("opens the rail among the children of a plain thread", () => {
    const projects = [project("p", [loose(thread("t", null, [railed("a"), railed("b")]))])];
    expect(pathFolds(projects, "a")).toEqual(["p", "rail:r", "merged:r"]);
  });
  test("with groups off, leaves out the plain group ids and keeps heads and rails", () => {
    const projects = [project("p", [branch("g", [mapHead([railed("a")])]), branch("s", [thread("m", 1)], [], "st")])];
    expect(pathFolds(projects, "a", false)).toEqual(["h", "rail:r", "merged:r"]);
    expect(pathFolds(projects, "m", false)).toEqual(["rail:st", "merged:st"]);
  });
  test("leaves out a loose wrapper but keeps the Map heads of its thread", () => {
    const head: ThreadNode = {
      ...thread("h", null, [thread("deep")]),
      map: { name: "m", header: false, href: null },
    };
    expect(pathFolds([project("p", [loose(head)])], "deep")).toEqual(["p", "h"]);
    expect(pathFolds([project("p", [loose(thread("a"))])], "a")).toEqual(["p"]);
  });
});

describe("sectionHolding", () => {
  const units = flatten([
    project("p", [branch("g", [thread("a", null, [], "done")]), branch("h", [thread("b", null, [thread("c")])])]),
  ]);
  test("is the section of the unit that holds the thread", () => {
    expect(sectionHolding(units, "status", "off", undefined, [], "a")).toEqual(["status:done"]);
    expect(sectionHolding(units, "status", "off", undefined, [], "c")).toEqual(["status:working"]);
  });
  test("is the first section where the thread is not a context row", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    expect(sectionHolding([u], "status", "off", undefined, [], "c")).toEqual(["status:idle"]);
  });
  test("falls back to the first section that holds a settled thread", () => {
    const h = mapHead([thread("a", null, [], "done"), thread("b", null, [], "working")]);
    const mapUnits = flatten([project("p", [loose(h)])]);
    expect(sectionHolding(mapUnits, "status", "off", undefined, [], "a")).toEqual(["status:done"]);
  });
  test("is empty for an unknown thread and with Group by None", () => {
    expect(sectionHolding(units, "status", "off", undefined, [], "zz")).toEqual([]);
    expect(sectionHolding(units, "none", "off", undefined, [], "a")).toEqual([]);
  });
  test("is the section and the subsection of the first innermost section that holds the thread", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "idle")], "working")])])]);
    expect(sectionHolding([u], "status", "checks", undefined, [], "c")).toEqual([
      "status:idle",
      "status:idle/checks:none",
    ]);
    expect(sectionHolding([u], "status", "checks", undefined, [], "zz")).toEqual([]);
  });
});

describe("Linear tree", () => {
  const lin = (b: Group): Group => ({ ...b, linear: {} });
  const ms = (id: string, threads: ThreadNode[], groups: Group[] = []) =>
    lin(branch(id, threads, groups, undefined, "milestone"));
  const proj = (id: string, groups: Group[]) => lin(branch(id, [], groups, undefined, "linear-project"));
  const tree = () => [
    proj("lp:a", [ms("lm:m1", [thread("old", 1), thread("new", 5)]), ms("lm:m2", [thread("x", 9)])]),
    proj("lp:b", [ms("lm:m3", [thread("y", 20)])]),
    lin(
      branch(
        "lf:reviews",
        [],
        [branch("lf:reviews:K", [thread("r1", 2)]), branch("lf:reviews:L", [thread("r2", 8)])],
        undefined,
        "review",
      ),
    ),
    lin(branch("lf:none", [thread("n1", 3), thread("n2", 7)], [], undefined, "no-project")),
  ];
  const sorted = () => sortTree(arrange(tree(), {}).projects);

  test("sortTree sorts the top level newest first, keeps milestone order and sorts loose threads newest first", () => {
    const out = sorted();
    expect(ids(out)).toEqual(["lp:b", "lp:a", "lf:reviews", "lf:none"]);
    expect(ids(out[1].groups)).toEqual(["lm:m1", "lm:m2"]);
    expect(ids(out[1].groups[0].groups)).toEqual(["t:new", "t:old"]);
    expect(ids(out[3].groups)).toEqual(["t:n2", "t:n1"]);
  });

  test("sortTree sorts the Reviews subgroups newest first", () => {
    expect(ids(sorted()[2].groups)).toEqual(["lf:reviews:L", "lf:reviews:K"]);
  });

  const onChain = (t: ThreadNode): ThreadNode => ({ ...t, branch: { chain: 9 } }) as unknown as ThreadNode;
  const stacked = () =>
    proj("lp:s", [
      ms(
        "lm:m",
        [thread("p", 1)],
        [branch("lm:m:K", [thread("a", 3), onChain(thread("b", 2)), onChain(thread("c", 1))], [], "st")],
      ),
    ]);

  test("sortTree keeps the stack key groups of a milestone in stack order, against recency", () => {
    const p = proj("lp:s", [
      ms(
        "lm:m",
        [thread("p", 1)],
        [branch("lm:m:K1", [thread("a", 1)], [], "st"), branch("lm:m:K2", [thread("b", 9)], [], "st")],
      ),
    ]);
    expect(ids(sortTree([p])[0].groups[0].groups)).toEqual(["lm:m:K1", "lm:m:K2"]);
  });

  test("sortTree keeps the stack groups of No project as is", () => {
    const none = lin(
      branch(
        "lf:none",
        [],
        [
          branch("lf:none:K1", [thread("a", 1), thread("c", 5)], [], "st"),
          branch("lf:none:K2", [thread("b", 9)], [], "st"),
        ],
        undefined,
        "no-project",
      ),
    );
    const [out] = sortTree([none]);
    expect(ids(out.groups)).toEqual(["lf:none:K1", "lf:none:K2"]);
    expect(ids(out.groups[0].threads)).toEqual(["a", "c"]);
  });

  test("sortTree sorts the Linear top level newest first, a loose item among the groups", () => {
    const top = [loose(thread("l1", 1)), ...tree(), loose(thread("l2", 9))];
    expect(ids(sortTree(top))).toEqual(["lp:b", "lp:a", "t:l2", "lf:reviews", "lf:none", "t:l1"]);
  });

  test("sortTree leads the Linear top level with a pinned loose item, against recency", () => {
    const top = [...tree(), loose(thread("l1", 1))];
    expect(ids(sortTree(top, undefined, new Set(["t:l1"])))[0]).toBe("t:l1");
  });

  test("sortTree keeps the top level order of the T3 shape", () => {
    const top = [project("p1", [branch("g1", [thread("a", 1)])]), project("p2", [branch("g2", [thread("b", 9)])])];
    expect(ids(sortTree(top))).toEqual(["p1", "p2"]);
  });

  test("foldIds and pathFolds reach the rail of a stack in a milestone", () => {
    expect(foldIds(stacked())).toEqual(["lm:m", "rail:st", "merged:st", "branch:st:9"]);
    expect(pathFolds([stacked()], "b")).toEqual(["lp:s", "lm:m", "lm:m:K", "rail:st", "merged:st", "branch:st:9"]);
  });

  test("pathFolds opens the rail of a Map head member in a milestone", () => {
    const t = [proj("lp:s", [ms("lm:m", [mapHead([railed("a"), railed("b")])])])];
    expect(pathFolds(t, "a")).toEqual(["lp:s", "lm:m", "h", "rail:r", "merged:r"]);
  });

  test("foldIds and pathFolds cover the milestones", () => {
    expect(foldIds(tree()[0])).toEqual(["lm:m1", "lm:m2"]);
    expect(pathFolds(tree(), "x")).toEqual(["lp:a", "lm:m2"]);
    expect(pathFolds(tree(), "n1")).toEqual(["lf:none"]);
  });
});

describe("runs in the flat view", () => {
  const runNode = (id: string, status: Status, children: ThreadNode[] = []): ThreadNode => ({
    ...thread(id, null, children, status),
    run: { runId: id, workflow: "w", state: "running", steps: [], detail: null },
  });
  const secOf = (units: ReturnType<typeof flatten>, id: string) =>
    sections(units, "status").find((s) => s.units.some((u) => u.id === `t:${id}`))?.key;
  const units = (...threads: ThreadNode[]) => flatten([project("p", [branch("g", threads)])]);

  test("a run with an open question goes to Needs input, even with a working step thread", () => {
    expect(secOf(units(runNode("r", "needs-input", [thread("s", null, [], "working")])), "r")).toBe(
      "status:needs-input",
    );
  });

  test("a child run with an open question places the unit", () => {
    const child = runNode("c", "needs-input");
    expect(secOf(units(runNode("r", "working", [child, thread("s", null, [], "working")])), "r")).toBe(
      "status:needs-input",
    );
  });

  test("a running run alone goes to Working", () => {
    expect(secOf(units(runNode("r", "working")), "r")).toBe("status:working");
  });

  test("a running run with a needs-input step thread goes to Needs input", () => {
    expect(secOf(units(runNode("r", "working", [thread("s", null, [], "needs-input")])), "r")).toBe(
      "status:needs-input",
    );
  });

  test("the header count leaves the run node out", () => {
    const [head] = sequence(units(runNode("r", "working", [thread("s", null, [], "working")])), "status");
    expect(head).toMatchObject({ kind: "section", key: "status:working", count: 1 });
  });
});

describe("Map groups in the views", () => {
  const map = { name: "m", header: false, href: null };
  const header = (id: string, children: ThreadNode[]): ThreadNode => ({
    ...thread(id, null, children, "needs-input"),
    map: { ...map, header: true },
  });
  const head = (id: string, children: ThreadNode[], status: Status = "idle"): ThreadNode => ({
    ...thread(id, null, children, status),
    map,
  });
  test("a header is no thread: not in allThreads, not in a section count or placement", () => {
    const projects = [project("p", [loose(header("h", [thread("a"), thread("b", null, [], "done")]))])];
    expect(allThreads(projects[0]).map((t) => t.id)).toEqual(["a", "b"]);
    const items = sequence(flatten(projects), "status");
    expect(items.filter((i) => i.kind === "section").map((i) => [i.key, i.count])).toEqual([
      ["status:working", 1],
      ["status:done", 1],
    ]);
  });

  test("a status unit shows under each member status and folds context rows by thread", () => {
    const h = head("m", [thread("a", null, [], "done"), thread("b", null, [], "working")]);
    const [first] = sections(flatten([project("p", [loose(h)])]), "status");
    expect(first.key).toBe("status:working");
    const of = [{ facet: "status", value: "working" }] as const;
    expect(folds(h.children[0], of)).toBe(true);
    expect(folds(h.children[1], of)).toBe(false);
  });

  test("pathFolds adds each Map head above the thread, not the thread itself", () => {
    const inner = head("inner", [thread("deep")]);
    const projects = [project("p", [branch("g", [head("outer", [inner, thread("x")])])])];
    expect(pathFolds(projects, "deep")).toEqual(["p", "g", "outer", "inner"]);
    expect(pathFolds(projects, "x")).toEqual(["p", "g", "outer"]);
    expect(pathFolds(projects, "outer")).toEqual(["p", "g"]);
  });

  test("a header adds no run to Last updated: the group sorts by its members", () => {
    const [p] = sortTree([
      project("p", [
        loose(thread("old", 1)),
        loose({ ...header("h", [thread("m", 7)]), lastRun: null }),
        loose(thread("mid", 4)),
      ]),
    ]);
    expect(ids(p.groups)).toEqual(["t:h", "t:mid", "t:old"]);
  });
});

describe("pins in the view", () => {
  const pin = (...p: string[]) => new Set(p);

  test("sortTree puts pinned runs, groups and threads first, newest first among pins", () => {
    const tree = [
      project("p", [
        branch("g1", [thread("a", 5)]),
        branch("g2", [thread("b", 1)]),
        branch("g3", [thread("c", 3)]),
        loose(thread("l", 2)),
      ]),
    ];
    expect(ids(sortTree(tree)[0].groups)).toEqual(["g1", "g3", "t:l", "g2"]);
    expect(ids(sortTree(tree, undefined, pin("g2", "t:l"))[0].groups)).toEqual(["t:l", "g2", "g1", "g3"]);
  });

  test("sections puts a pinned unit before the Wait order in a waiting section", () => {
    const waiting = (id: string, since: string) => ({ ...thread(id, 1, [], "your-turn"), since });
    const units = flatten([project("p", [branch("g", [waiting("a", T(1)), waiting("b", T(5))])])]);
    expect(sections(units, "status").map((s) => ids(s.units))).toEqual([["t:a", "t:b"]]);
    expect(sections(units, "status", undefined, [], pin("t:b")).map((s) => ids(s.units))).toEqual([["t:b", "t:a"]]);
  });

  describe("flatLists", () => {
    const units = flatten([
      project("p", [
        branch("g", [thread("a", 1, [], "working"), thread("b", 1, [], "working"), thread("c", 1, [], "done")]),
      ]),
    ]);
    test("puts a pinned unit in flat#pin and in one section pin list", () => {
      const lists = flatLists(sequence(units, "status", new Set(), undefined, [], pin("t:b")), pin("t:b"));
      expect(lists.get(pinnedList(FLAT))).toEqual(["t:b"]);
      expect(lists.get(FLAT)).toEqual(["t:a", "t:c"]);
      expect(lists.get(pinnedList(sectionList("status:working")))).toEqual(["t:b@status:working"]);
      expect(lists.get(sectionList("status:working"))).toEqual(["t:a@status:working"]);
    });
    test("a stack pinned by its unit id leads the list of each section that shows it", () => {
      const [stack, ...rest] = flatten([
        project("p", [
          branch("s1", [thread("a", 1, [], "working")], [], "st"),
          branch("s2", [thread("b", 1, [], "idle")], [], "st"),
          branch("g", [thread("c", 1, [], "working"), thread("d", 1, [], "idle")]),
        ]),
      ]);
      const pins = pin("stack:p:st");
      const items = sequence(pinFirst([...rest, stack], flatPinId, pins), "status", new Set(), undefined, [], pins);
      expect(items.filter((i) => i.kind !== "section").map((i) => i.id)).toEqual([
        "stack:p:st@status:working",
        "t:c@status:working",
        "stack:p:st@status:idle",
        "t:d@status:idle",
      ]);
      const lists = flatLists(items, pins);
      expect(lists.get(pinnedList(FLAT))).toEqual(["stack:p:st"]);
      expect(lists.get(pinnedList(sectionList("status:idle")))).toEqual(["stack:p:st@status:idle"]);
      expect(flatPinId(items.find((i) => i.id === "stack:p:st@status:idle") as FlatUnit)).toBe("stack:p:st");
    });
    test("puts a pinned unit of a waiting section in no list", () => {
      const waiting = flatten([project("p", [branch("g", [thread("a", 1, [], "your-turn")])])]);
      const lists = flatLists(sequence(waiting, "status"), pin("t:a"));
      expect([...lists.values()].flat()).toEqual([]);
    });
    test("a group id pins no flat unit", () => {
      const lists = flatLists(sequence(units, "none"), pin("g", "p"));
      expect(lists.has(pinnedList(FLAT))).toBe(false);
    });
  });
});

describe("flatFoldIds", () => {
  const projects = [project("p", [branch("g", [mapHeader("h", [mapHeader("inner", [thread("a")])])])])];
  test("is the Map heads, outer first", () => {
    expect(flatFoldIds(projects)).toEqual(["h", "inner"]);
  });
  test("is empty with no Map head", () => {
    expect(flatFoldIds([project("p", [branch("g", [thread("a")])])])).toEqual([]);
  });
});

describe("flatItemOf", () => {
  const items = flatten([
    project("p", [
      branch("g", [thread("a", 1, [thread("b", 1, [{ ...thread("c", 1), settled: true }])])]),
      branch("s1", [thread("s1", 1)], [], "st"),
      branch("s2", [thread("s2", 1)], [], "st"),
    ]),
  ]);
  const idOf = (threadId: string) => flatItemOf(items, threadId);
  test("finds the unit of a top thread and of a subthread", () => {
    expect(idOf("a")).toBe("t:a");
    expect(idOf("b")).toBe("t:a");
  });
  test("finds the unit of a settled subthread of a live unit", () => {
    expect(idOf("c")).toBe("t:a");
  });
  test("finds the stack unit of a thread in a stack", () => {
    expect(idOf("s2")).toBe(items.find((i) => i.kind === "stack")!.id);
  });
  test("is null for an unknown id and skips section headers", () => {
    expect(idOf("zzz")).toBeNull();
    expect(flatItemOf(sequence(items, "status"), "a")).toBe("t:a@status:working");
  });
  test("prefers the copy in the section at `at`", () => {
    const h = mapHead([thread("a", null, [], "done"), thread("b", null, [], "working")]);
    const seq = sequence(flatten([project("p", [loose(h)])]), "status");
    expect(flatItemOf(seq, "a")).toBe("t:h@status:working");
    expect(flatItemOf(seq, "a", "status:done")).toBe("t:h@status:done");
    expect(flatItemOf(seq, "a", "status:zz")).toBe("t:h@status:working");
  });
});

describe("subgroupOf", () => {
  test("is off with Group by None or the same facet, else the saved value", () => {
    expect(subgroupOf("none", "checks")).toBe("off");
    expect(subgroupOf("checks", "checks")).toBe("off");
    expect(subgroupOf("status", "checks")).toBe("checks");
    expect(subgroupOf("t3", "checks")).toBe("checks");
    expect(subgroupOf("linear", "off")).toBe("off");
  });
});

describe("subgroups", () => {
  /** A thread with one open PR whose checks are `checks`. */
  const ck = (id: string, status: Status, checks: string, since: number | null = null): ThreadNode =>
    ({
      ...thread(id, 1, [], status),
      since: since === null ? null : T(since),
      prs: [{ state: "open", labels: [], checks }],
    }) as unknown as ThreadNode;
  const units = (...ts: ThreadNode[]) =>
    flatten([
      project(
        "p",
        ts.map((t) => branch(`g${t.id}`, [t])),
      ),
    ]);
  const pairs = (items: ReturnType<typeof sequence>) => items.map((i) => (i.kind === "section" ? i.key : i.id));
  const fail = ck("a", "working", "failing");
  const pass = ck("b", "working", "passing");
  const idle = ck("c", "idle", "failing");

  test("sequence lists, per section, a header per subsection and its units", () => {
    const items = sequence(units(fail, pass, idle), "status", new Set(), undefined, [], new Set(), "checks");
    expect(pairs(items)).toEqual([
      "status:working",
      "status:working/checks:failing",
      "t:a@status:working/checks:failing",
      "status:working/checks:passing",
      "t:b@status:working/checks:passing",
      "status:idle",
      "status:idle/checks:failing",
      "t:c@status:idle/checks:failing",
    ]);
    const heads = items.flatMap((i) => (i.kind === "section" ? [[i.key, i.count, i.of.length]] : []));
    expect(heads).toEqual([
      ["status:working", 2, 1],
      ["status:working/checks:failing", 1, 2],
      ["status:working/checks:passing", 1, 2],
      ["status:idle", 1, 1],
      ["status:idle/checks:failing", 1, 2],
    ]);
    expect(items[1]).toMatchObject({ id: "sec:status:working/checks:failing", label: "Failing" });
  });
  test("a unit is in section S, subsection T only when one counted member has both values", () => {
    const [stack] = flatten([
      project("p", [branch("s", [ck("x", "working", "failing"), ck("y", "idle", "passing")], [], "st")]),
    ]);
    const items = sequence([stack], "status", new Set(), undefined, [], new Set(), "checks");
    expect(pairs(items)).toEqual([
      "status:working",
      "status:working/checks:failing",
      "stack:p:st@status:working/checks:failing",
      "status:idle",
      "status:idle/checks:passing",
      "stack:p:st@status:idle/checks:passing",
    ]);
  });
  test("a shut section gives no subsection headers and a shut subsection gives its header only", () => {
    const run = (key: string) =>
      pairs(sequence(units(fail, pass), "status", new Set([key]), undefined, [], new Set(), "checks"));
    expect(run("status:working")).toEqual(["status:working"]);
    expect(run("status:working/checks:failing")).toEqual([
      "status:working",
      "status:working/checks:failing",
      "status:working/checks:passing",
      "t:b@status:working/checks:passing",
    ]);
  });
  test("sorts by Wait in the innermost section only", () => {
    const a = ck("a", "needs-input", "failing", 5);
    const b = ck("b", "needs-input", "failing", 2);
    const outer = sequence(units(a, b), "status", new Set(), undefined, [], new Set(), "checks");
    expect(pairs(outer).filter((i) => i.startsWith("t:"))).toEqual([
      "t:a@status:needs-input/checks:failing",
      "t:b@status:needs-input/checks:failing",
    ]);
    const inner = sequence(units(a, b), "checks", new Set(), undefined, [], new Set(), "status");
    expect(pairs(inner).filter((i) => i.startsWith("t:"))).toEqual([
      "t:b@checks:failing/status:needs-input",
      "t:a@checks:failing/status:needs-input",
    ]);
  });
  test("flatLists puts units in the innermost list, none for a waiting one, and each unit once under flat", () => {
    const wait = ck("w", "your-turn", "failing", 1);
    const items = sequence(units(fail, pass, wait), "checks", new Set(), undefined, [], new Set(), "status");
    expect([...flatLists(items)]).toEqual([
      ["flat", ["t:a", "t:b"]],
      ["flat:checks:failing/status:working", ["t:a@checks:failing/status:working"]],
      ["flat:checks:passing/status:working", ["t:b@checks:passing/status:working"]],
    ]);
  });
  test("isContext checks every part of a path", () => {
    const path = [
      { facet: "status", value: "working" },
      { facet: "checks", value: "failing" },
    ] as const;
    expect(isContext(fail, path)).toBe(false);
    expect(isContext(pass, path)).toBe(true);
    expect(isContext(idle, path)).toBe(true);
    expect(isContext({ ...fail, settled: true }, path)).toBe(true);
  });
});

describe("tree subsections", () => {
  const ck = (id: string, status: Status, since: number | null = null): ThreadNode => ({
    ...thread(id, 1, [], status),
    since: since === null ? null : T(since),
  });
  const split = (
    ps: Group[],
    o: { matched?: Set<string>; pins?: Set<string>; shut?: Set<string> } = {},
  ): ReturnType<typeof subsections> =>
    subsections(ps, "status", o.matched, [], o.pins ?? new Set(), o.shut ?? new Set());
  const keys = (m: ReturnType<typeof subsections>, node: string) =>
    (m.get(node) ?? []).map((s) => [s.key, s.count, ids(s.b.groups)]);
  const p = () => project("p", [loose(ck("a", "working")), loose(ck("b", "idle")), loose(ck("c", "working"))]);

  test("splits one project by facet value", () => {
    const subs = split([p()]).get("p")!;
    expect(keys(split([p()]), "p")).toEqual([
      ["status:working", 2, ["t:a", "t:c"]],
      ["status:idle", 1, ["t:b"]],
    ]);
    expect(subs[0]).toMatchObject({
      label: "Working",
      open: true,
      at: "@status%3Aworking",
      of: [{ facet: "status", value: "working" }],
    });
    expect(subs[0].b).toMatchObject({ id: "p", kind: "project" });
  });
  test("keeps the count of a shut subsection", () => {
    const [working] = split([p()], { shut: new Set(["status:working"]) }).get("p")!;
    expect(working).toMatchObject({ open: false, count: 2 });
  });
  test("a stack is one unit, placed by its counted members only", () => {
    const stack = branch("s", [ck("x", "working"), settledT(ck("y", "idle")), ck("z", "done")], [], "st");
    const q = project("p", [stack]);
    expect(keys(split([q]), "p").map(([k]) => k)).toEqual(["status:working", "status:done"]);
    expect(keys(split([q], { matched: new Set(["x"]) }), "p").map(([k]) => k)).toEqual(["status:working"]);
  });
  test("a nested group repeats in each subsection that holds a unit of it and drops when empty", () => {
    const review = branch("rv", [], [loose(ck("a", "working")), loose(ck("b", "idle"))], undefined, "review");
    const q = project("p", [review, loose(ck("c", "idle"))]);
    const [working, idle] = split([q]).get("p")!;
    expect(ids(working.b.groups)).toEqual(["rv"]);
    expect(ids(working.b.groups[0].groups)).toEqual(["t:a"]);
    expect(ids(idle.b.groups)).toEqual(["rv", "t:c"]);
    expect(ids(idle.b.groups[0].groups)).toEqual(["t:b"]);
    const lone = project("p", [
      branch("rv", [], [loose(ck("a", "working"))], undefined, "review"),
      loose(ck("c", "idle")),
    ]);
    expect(ids(split([lone]).get("p")![1].b.groups)).toEqual(["t:c"]);
  });
  test("a Linear tree splits each milestone and a group with no milestone, and leaves loose rows", () => {
    const lin = (b: Group): Group => ({ ...b, linear: {} });
    const m = (id: string, ts: ThreadNode[]) => lin(branch(id, ts, [], undefined, "milestone"));
    const tree = [
      lin(
        branch(
          "lp:a",
          [],
          [m("lm:1", [ck("a", "working"), ck("b", "idle")]), m("lm:2", [ck("c", "done")])],
          undefined,
          "linear-project",
        ),
      ),
      lin(branch("lf:none", [ck("d", "working")], [], undefined, "no-project")),
      lin(loose(ck("e", "working"))),
    ];
    const out = split(tree);
    expect([...out.keys()]).toEqual(["lm:1", "lm:2", "lf:none"]);
    expect(keys(out, "lm:1").map(([k]) => k)).toEqual(["status:working", "status:idle"]);
    expect(keys(out, "lf:none").map(([k]) => k)).toEqual(["status:working"]);
  });
  test("a waiting subsection sorts its top-level items by the oldest Wait, pinned first", () => {
    const q = project("p", [
      loose(ck("a", "needs-input", 5)),
      loose(ck("b", "needs-input", 2)),
      loose(ck("c", "needs-input", 9)),
    ]);
    expect(ids(split([q]).get("p")![0].b.groups)).toEqual(["t:b", "t:a", "t:c"]);
    expect(ids(split([q], { pins: new Set(["t:c"]) }).get("p")![0].b.groups)).toEqual(["t:c", "t:b", "t:a"]);
  });

  test("a waiting subsection sorts the units inside a nested group by Wait", () => {
    const review = branch(
      "rv",
      [],
      [loose(ck("a", "needs-input", 5)), loose(ck("b", "needs-input", 2))],
      undefined,
      "review",
    );
    const [sub] = split([project("p", [review])]).get("p")!;
    expect(ids(sub.b.groups[0].groups)).toEqual(["t:b", "t:a"]);
  });

  describe("subLists", () => {
    test("carries the subsection part in list keys and ids, and keeps the pinned part", () => {
      const pins = new Set(["t:a"]);
      const { projects, lists } = arrange([p()], {}, undefined, pins);
      const extra = subLists(split(projects, { pins }), lists);
      expect(extra.get("groups:p@status%3Aworking")).toEqual(["t:c@status%3Aworking"]);
      expect(extra.get("groups:p@status%3Aworking#pin")).toEqual(["t:a@status%3Aworking"]);
      expect(extra.get("groups:p@status%3Aidle")).toEqual(["t:b@status%3Aidle"]);
      expect(extra.has("groups:p@status%3Aidle#pin")).toBe(false);
    });
    test("gives a waiting subsection no list", () => {
      const q = project("p", [loose(ck("a", "needs-input", 1)), loose(ck("b", "needs-input", 2))]);
      const { projects, lists } = arrange([q], {});
      expect([...subLists(split(projects), lists)]).toEqual([]);
    });
  });

  test("unAt cuts the last @ part, before a pinned mark", () => {
    expect(unAt("groups:p@status%3Aworking")).toBe("groups:p");
    expect(unAt("groups:p@status%3Aworking#pin")).toBe("groups:p#pin");
    expect(unAt("stack:p:a@b@status%3Aidle")).toBe("stack:p:a@b");
    expect(unAt("groups:p")).toBe("groups:p");
  });
  test("subHolding is the key of the first subsection where the thread is not a context row", () => {
    const q = project("p", [loose({ ...ck("a", "working"), children: [ck("s", "idle")] })]);
    const subs = split([q]);
    expect(subHolding(subs, "s")).toBe("status:idle");
    expect(subHolding(subs, "zz")).toBeNull();
  });
  test("subHolding falls back to the first subsection that holds a settled thread", () => {
    const q = project("p", [loose({ ...ck("a", "working"), children: [settledT(ck("s", "idle"))] })]);
    const subs = split([q]);
    const first = [...subs.values()].flat().find((x) => allThreads(x.b).some((t) => t.id === "s"));
    expect(subHolding(subs, "s")).toBe(first!.key);
  });
});

describe("activity", () => {
  const st = (id: string, status: Status, over: Partial<ThreadNode> = {}) => ({
    ...thread(id, 1, [], status),
    ...over,
  });

  test("counts questions and busy threads, and leaves settled ones out", () => {
    const ts = [st("a", "needs-input"), st("b", "working"), st("c", "starting"), st("d", "working", { settled: true })];
    expect(activity(ts)).toEqual({ asks: 1, busy: 2, turns: true });
  });
  test("a blocked thread is busy and does not turn the loader", () => {
    expect(activity([st("a", "blocked")])).toEqual({ asks: 0, busy: 1, turns: false });
  });
  test("a plan or a finished thread is no mark", () => {
    expect(activity([st("a", "plan-ready"), st("b", "your-turn"), st("c", "done")])).toEqual({
      asks: 0,
      busy: 0,
      turns: false,
    });
  });
  test("a section header and a subsection carry the marks only for a facet other than status", () => {
    const q = project("p", [loose(st("a", "needs-input")), loose(st("b", "working")), loose(st("c", "done"))]);
    const units = flatten([q]);
    const byStatus = sequence(units, "status", new Set(["status:working"])).find((i) => i.id === "sec:status:working");
    expect(byStatus).toMatchObject({ asks: 0, busy: 0, turns: false });
    const byProject = sequence(units, "checks", new Set(["checks:none"]))[0];
    expect(byProject).toMatchObject({ kind: "section", asks: 1, busy: 1, turns: true });
    const [sub] = subsections([q], "checks", undefined, [], new Set(), new Set()).get("p")!;
    expect(sub).toMatchObject({ asks: 1, busy: 1, turns: true });
    const [top] = subsections([q], "status", undefined, [], new Set(), new Set()).get("p")!;
    expect(top).toMatchObject({ asks: 0, busy: 0 });
  });
});
