import { describe, expect, test } from "bun:test";

import { foldIds } from "../src/page/format.ts";
import { applyOrder, arrange, pinFirst, pinnedList } from "../src/page/order.ts";
import {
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
  vtName,
  vtSkip,
  type FlatItem,
} from "../src/page/view.ts";
import { allThreads, REVIEWS, type Group, type GroupKind, type Status, type ThreadNode } from "../src/shared/tree.ts";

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
  test("a user switch with no diff skips no name", () => {
    expect(vtSkip()).toEqual(new Set());
  });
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
    expect(sections(units).map((s) => [s.key, ids(s.units)])).toEqual([
      ["needs-input", ["t:g"]],
      ["failed", ["t:b"]],
      ["working", ["t:c", "t:f"]],
      ["idle", ["t:d", "t:e"]],
      ["done", ["t:a"]],
    ]);
  });
  test("puts a stack in the section of its most urgent thread", () => {
    const [stack] = flatten([
      project("p", [
        branch("s1", [thread("a", 1, [], "done")], [], "st"),
        branch("s2", [thread("b", 1, [], "your-turn")], [], "st"),
      ]),
    ]);
    expect(sections([stack]).map((s) => s.key)).toEqual(["your-turn"]);
  });
  test("puts a unit in the section of its subthread when that is more urgent", () => {
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [thread("c", 1, [], "your-turn")], "idle")])])]);
    expect(sections([u]).map((s) => s.key)).toEqual(["your-turn"]);
  });
  test("places a unit by a subthread at any depth", () => {
    const deep = flatten([
      project("p", [branch("g", [thread("a", 1, [thread("b", 1, [thread("c", 1, [], "working")], "idle")], "idle")])]),
    ])[0];
    expect(sections([deep]).map((s) => s.key)).toEqual(["working"]);
    expect(sections([unit("x", "idle"), deep]).map((s) => [s.key, ids(s.units)])).toEqual([
      ["working", ["t:a"]],
      ["idle", ["t:x"]],
    ]);
  });
  test("does not place a unit by a settled subthread", () => {
    const settled = { ...thread("c", 1, [], "needs-input"), settled: true };
    const [u] = flatten([project("p", [branch("g", [thread("a", 1, [settled], "done")])])]);
    expect(sections([u]).map((s) => s.key)).toEqual(["done"]);
  });
  test("places a unit with only settled threads by all of them", () => {
    const child = { ...thread("c", 1, [], "needs-input"), settled: true };
    const [u] = flatten([project("p", [branch("g", [{ ...thread("a", 1, [child], "done"), settled: true }])])]);
    expect(sections([u]).map((s) => s.key)).toEqual(["needs-input"]);
  });
  test("places a stack by a subthread of its thread", () => {
    const [stack] = flatten([
      project("p", [branch("s1", [thread("a", 1, [thread("c", 1, [], "needs-input")], "done")], [], "st")]),
    ]);
    expect(sections([stack]).map((s) => s.key)).toEqual(["needs-input"]);
  });
  test("sequence adds a header with a count before each section, or none without grouping", () => {
    const units = [unit("a", "done"), unit("b", "done")];
    expect(sequence(units, "none")).toEqual(units);
    expect(sequence(units, "status").map((i) => [i.kind, i.id])).toEqual([
      ["section", "sec:done"],
      ["thread", "t:a"],
      ["thread", "t:b"],
    ]);
    const header = sequence(units, "status")[0];
    expect(header.kind === "section" && header.count).toBe(2);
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
    expect(folds(thread("a", 1, [], "done"), ["needs-input"])).toBe(true);
    expect(folds(thread("a", 1, [needs()], "done"), ["needs-input"])).toBe(false);
    expect(folds({ ...needs(), settled: true }, ["needs-input"])).toBe(true);
    expect(folds(needs(), ["needs-input"])).toBe(false);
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
    const first = (units: ReturnType<typeof flatten>) => ids(sections(units)[0].units);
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
    test("keeps the input order without grouping", () => {
      const units = [waiting("a", 5), waiting("b", 2)];
      expect(sequence(units, "none")).toEqual(units);
    });
    test("puts a row that stops waiting back at its stored place", () => {
      const units = [waiting("a", 5), waiting("b", 2), waiting("c", 9, "working")];
      const stored = ["t:c", "t:a", "t:b"];
      const [, working] = sections(applyOrder(units, (u) => u.id, stored));
      expect(ids(working.units)).toEqual(["t:c"]);
      const stopped = [waiting("a", 5, "working"), units[1], units[2]];
      expect(sections(applyOrder(stopped, (u) => u.id, stored)).map((s) => [s.key, ids(s.units)])).toEqual([
        ["your-turn", ["t:b"]],
        ["working", ["t:c", "t:a"]],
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
      ["flat:working", ["t:b"]],
    ]);
  });
  test("adds the unit ids of each section when grouped", () => {
    expect([...flatLists(sequence(units, "status"))]).toEqual([
      ["flat", ["t:b", "t:a"]],
      ["flat:working", ["t:b"]],
      ["flat:done", ["t:a"]],
    ]);
  });
});

describe("closed sections", () => {
  const units = flatten([
    project("p", [
      branch("g", [thread("a", 1, [], "working"), thread("b", 1, [], "idle"), thread("c", 1, [], "done")]),
    ]),
  ]);
  const shut = new Set(["idle"]);
  test("keeps the header with the open count and drops the units", () => {
    const items = sequence(units, "status", shut);
    expect(items.map((i) => i.id)).toEqual(["sec:working", "t:a", "sec:idle", "sec:done", "t:c"]);
    expect(items.find((i) => i.id === "sec:idle")).toMatchObject({ open: false, count: 1 });
    expect(items.find((i) => i.id === "sec:done")).toMatchObject({ open: true, count: 1 });
  });
  test("gives its units no drag", () => {
    const lists = flatLists(sequence(units, "status", shut));
    expect([...lists.values()].flat()).not.toContain("t:b");
    expect(lists.get("flat:idle")).toEqual([]);
  });
  test("does nothing with Group by None", () => {
    expect(sequence(units, "none", shut)).toEqual(units);
  });
});

describe("matched threads in sections", () => {
  const units = flatten([project("p", [branch("g", [thread("s", 1, [thread("d", 1, [], "done")], "snoozed")])])]);
  test("a unit places by its matched thread, and the section counts matched threads only", () => {
    const items = sequence(units, "status", new Set(), new Set(["d"]));
    expect(items.map((i) => i.id)).toEqual(["sec:done", "t:s"]);
    expect(items[0]).toMatchObject({ count: 1 });
  });
  test("with every thread matched, a snoozed parent places in Idle and snoozed", () => {
    expect(sequence(units, "status").map((i) => i.id)).toEqual(["sec:idle", "t:s"]);
  });
  test("a thread that is not matched is not counted", () => {
    const items = sequence(units, "status", new Set(), new Set(["s"]));
    expect(items[0]).toMatchObject({ id: "sec:idle", count: 1 });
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
    const t = [project("p", [branch("s", [thread("m", 1), b as ThreadNode], [], "st")])];
    expect(pathFolds(t, "m")).toEqual(["p", "s", "rail:st", "merged:st", "branch:st:7"]);
  });
  test("is empty for an unknown thread", () => expect(pathFolds(tree, "zz")).toEqual([]));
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
    expect(sectionHolding(units, undefined, "a")).toBe("done");
    expect(sectionHolding(units, undefined, "c")).toBe("working");
  });
  test("is null for an unknown thread", () => expect(sectionHolding(units, undefined, "zz")).toBeNull());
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

  const stacked = () =>
    proj("lp:s", [ms("lm:m", [thread("p", 1)], [branch("lm:m:K", [thread("a", 3), thread("b", 2)], [], "st")])]);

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
    expect(foldIds(stacked())).toEqual(["lm:m", "rail:st", "merged:st"]);
    expect(pathFolds([stacked()], "b")).toEqual(["lp:s", "lm:m", "lm:m:K", "rail:st", "merged:st"]);
  });

  test("foldIds and pathFolds cover the milestones", () => {
    expect(foldIds(tree()[0])).toEqual(["lm:m1", "lm:m2"]);
    expect(pathFolds(tree(), "x")).toEqual(["lp:a", "lm:m2"]);
    expect(pathFolds(tree(), "n1")).toEqual(["lf:none"]);
  });
});

describe("Linear flat", () => {
  const lin = (b: Group, date?: string): Group => ({ ...b, label: b.id, linear: date ? { date } : {} });
  const named = (b: Group, label: string): Group => ({ ...b, label });
  const kindOf = (b: Group, kind: GroupKind): Group => ({ ...b, kind });
  /** A loose item of the top level: a headerless group with no label. */
  const looseTop = (...ts: ThreadNode[]): Group[] => ts.map((t) => named(lin(loose(t)), ""));
  const tree = (): Group[] => [
    named(
      kindOf(
        lin(
          branch(
            "lp:a",
            [],
            [
              named(
                kindOf(
                  lin(branch("lm:m1", [thread("old", 1), thread("new", 5, [thread("kid")])]), "2026-12-04"),
                  "milestone",
                ),
                "M1",
              ),
              named(kindOf(lin(branch("lm:a:none", [thread("x", 9)])), "milestone"), "No milestone"),
              named(kindOf(lin(branch("lm:m9", [])), "milestone"), "Empty"),
            ],
          ),
        ),
        "linear-project",
      ),
      "P",
    ),
    named(
      kindOf(
        lin(
          branch(
            "lf:reviews",
            [],
            [branch("lf:reviews:K", [thread("r1", 2)]), branch("lf:reviews:L", [thread("r2", 8)])],
          ),
        ),
        "review",
      ),
      "Reviews",
    ),
    named(kindOf(lin(branch("lf:none", [thread("n1", 3), thread("n2", 7)])), "no-project"), "No project"),
    ...looseTop(thread("k1", 4)),
  ];
  const seq = (shut: string[] = [], units = flatten(tree())) =>
    sequence(units, "linear", new Set(shut), undefined, tree());
  const heads = (items: ReturnType<typeof seq>) =>
    items.flatMap((i) => (i.kind === "section" && i.label ? [`${i.label}|${i.count}|${i.date ?? ""}`] : []));

  test("flatten keeps the No project and keyless threads", () => {
    expect(ids(flatten(tree()))).toEqual(["t:old", "t:new", "t:x", "t:r1", "t:r2", "t:n1", "t:n2", "t:k1"]);
  });

  test("a stack in a milestone or in No project is one stack unit under its section", () => {
    const rail = (id: string, t: string) => branch(id, [thread(t, 4)], [], "st");
    const projects = [
      named(
        kindOf(
          lin(
            branch(
              "lp:s",
              [],
              [named(kindOf(lin(branch("lm:m", [thread("p", 1)], [rail("lm:m:K", "a")])), "milestone"), "M")],
            ),
          ),
          "linear-project",
        ),
        "P",
      ),
      named(kindOf(lin(branch("lf:none", [], [rail("lf:none:K", "n")])), "no-project"), "No project"),
    ];
    const units = flatten(projects);
    expect(units.map((u) => [u.kind, u.id])).toEqual([
      ["stack", "stack:lp:s:st"],
      ["thread", "t:p"],
      ["stack", "stack:lf:none:st"],
    ]);
    const items = sequence(units, "linear", new Set(), undefined, projects);
    expect(items.map((i) => (i.kind === "section" ? i.label : i.id))).toEqual([
      "P · M",
      "stack:lp:s:st",
      "t:p",
      "No project",
      "stack:lf:none:st",
    ]);
  });

  test("flatten marks every Reviews unit as review", () => {
    const review = flatten(tree()).flatMap((u) => (u.kind === "thread" ? [[u.t.id, u.review]] : []));
    expect(review.filter(([, r]) => r).map(([id]) => id)).toEqual(["r1", "r2"]);
  });

  test("flatten ignores a milestone named like a fallback", () => {
    const p = kindOf(
      lin(branch("lp:z", [], [named(kindOf(lin(branch("lm:z", [thread("w")])), "milestone"), REVIEWS)])),
      "linear-project",
    );
    expect(flatten([p]).map((u) => u.kind === "thread" && u.review)).toEqual([false]);
  });

  test("sequence makes one section per milestone and fallback, in tree order, with counts and date", () => {
    expect(heads(seq())).toEqual(["P · M1|3|2026-12-04", "P · No milestone|1|", "Reviews|2|", "No project|2|"]);
  });

  test("a loose thread is a section with no label that a fold never shuts", () => {
    const items = seq(["t:k1"]);
    expect(items.at(-2)).toMatchObject({ kind: "section", key: "t:k1", label: "", open: true, loose: true });
    expect(ids(items).at(-1)).toBe("t:k1");
    expect(flatLists(items).get(sectionList("t:k1"))).toEqual(["t:k1"]);
  });

  test("adjacent loose items share one section; a loose item between projects keeps its place", () => {
    const [p, reviews, none] = tree();
    const top = [p, ...looseTop(thread("k2", 1)), reviews, ...looseTop(thread("k3", 2), thread("k4", 3)), none];
    const items = sequence(flatten(top), "linear", new Set(), undefined, top);
    expect(items.map((i) => (i.kind === "section" ? `sec:${i.loose ? "loose" : i.label}` : i.id))).toEqual([
      "sec:P · M1",
      "t:old",
      "t:new",
      "sec:P · No milestone",
      "t:x",
      "sec:loose",
      "t:k2",
      "sec:Reviews",
      "t:r1",
      "t:r2",
      "sec:loose",
      "t:k3",
      "t:k4",
      "sec:No project",
      "t:n1",
      "t:n2",
    ]);
  });

  test("a keyless PR stack of the loose branch is one stack unit in the loose section", () => {
    const stack = named(
      lin(
        branch(
          "stack:lf:loose:st",
          [],
          [branch("a", [thread("sa", 5)], [], "st", "stack"), branch("b", [thread("sb", 6)], [], "st", "stack")],
          undefined,
          "loose",
        ),
      ),
      "",
    );
    const top = [...looseTop(thread("k1", 4)), stack];
    const units = flatten(top);
    expect(units.map((u) => u.kind)).toEqual(["thread", "stack"]);
    const items = sequence(units, "linear", new Set(), undefined, top);
    expect(items.map((i) => i.kind)).toEqual(["section", "thread", "stack"]);
    expect(items[0]).toMatchObject({ loose: true, key: "t:k1" });
  });

  test("sequence keeps the unit order inside a section, for manual and updated sort", () => {
    const m1 = (units: ReturnType<typeof flatten>) => ids(seq([], units).slice(1, 3));
    expect(m1(flatten(tree()))).toEqual(["t:old", "t:new"]);
    expect(m1(sortFlat(flatten(tree())))).toEqual(["t:new", "t:old"]);
  });

  test("sequence follows a sorted top level: a newer loose thread above a project, a pinned old one first", () => {
    const top = [...tree(), ...looseTop(thread("l9", 30))];
    const threads = (pins: ReadonlySet<string>) => {
      const sorted = sortTree(top, undefined, pins);
      const units = pinFirst(sortFlat(flatten(top)), flatPinId, pins);
      return sequence(units, "linear", new Set(), undefined, sorted, pins)
        .filter((i) => i.kind === "thread")
        .map((i) => i.id);
    };
    expect(threads(new Set())).toEqual(["t:l9", "t:new", "t:old", "t:x", "t:r2", "t:r1", "t:n2", "t:n1", "t:k1"]);
    expect(threads(new Set(["t:k1"]))[0]).toBe("t:k1");
  });

  test("a shut section keeps its header and count, and no units", () => {
    const items = seq(["lm:m1"]);
    expect(heads(items)[0]).toBe("P · M1|3|2026-12-04");
    expect(ids(items)).not.toContain("t:old");
    expect(items[0]).toMatchObject({ kind: "section", open: false });
  });

  test("a Linear section has no statuses, so no context rows", () => {
    const items = seq();
    expect(items[0]).toMatchObject({ kind: "section", statuses: null });
  });

  test("flatLists has one list per section, all units under FLAT", () => {
    const lists = flatLists(seq());
    expect(lists.get(FLAT)).toHaveLength(8);
    expect(lists.get(sectionList("lm:m1"))).toEqual(["t:old", "t:new"]);
    expect(lists.get(sectionList("lf:reviews"))).toEqual(["t:r1", "t:r2"]);
  });

  test("a section with no loose item is not loose", () => {
    expect(seq()[0]).not.toHaveProperty("loose");
  });

  test("sectionHolding finds the milestone of a subthread", () => {
    expect(sectionHolding(flatten(tree()), undefined, "kid", "linear", tree())).toBe("lm:m1");
    expect(sectionHolding(flatten(tree()), undefined, "zz", "linear", tree())).toBeNull();
  });
});

describe("runs in the flat view", () => {
  const runNode = (id: string, status: Status, children: ThreadNode[] = []): ThreadNode => ({
    ...thread(id, null, children, status),
    run: { runId: id, workflow: "w", state: "running", steps: [], detail: null },
  });
  const secOf = (units: ReturnType<typeof flatten>, id: string) =>
    sections(units).find((s) => s.units.some((u) => u.id === `t:${id}`))?.key;
  const units = (...threads: ThreadNode[]) => flatten([project("p", [branch("g", threads)])]);

  test("a run with an open question goes to Needs input, even with a working step thread", () => {
    expect(secOf(units(runNode("r", "needs-input", [thread("s", null, [], "working")])), "r")).toBe("needs-input");
  });

  test("a child run with an open question places the unit", () => {
    const child = runNode("c", "needs-input");
    expect(secOf(units(runNode("r", "working", [child, thread("s", null, [], "working")])), "r")).toBe("needs-input");
  });

  test("a running run alone goes to Working", () => {
    expect(secOf(units(runNode("r", "working")), "r")).toBe("working");
  });

  test("a running run with a needs-input step thread goes to Needs input", () => {
    expect(secOf(units(runNode("r", "working", [thread("s", null, [], "needs-input")])), "r")).toBe("needs-input");
  });

  test("the header count leaves the run node out", () => {
    const [head] = sequence(units(runNode("r", "working", [thread("s", null, [], "working")])), "status");
    expect(head).toMatchObject({ kind: "section", key: "working", count: 1 });
  });

  test("linearSections keeps a run unit, also in a Reviews subgroup", () => {
    const lin = (b: Group, kind: GroupKind): Group => ({ ...b, kind, linear: {} });
    const projects = [
      lin(branch("lp:a", [], [lin(branch("lm:m1", [runNode("r", "working")]), "milestone")]), "linear-project"),
      lin(branch("lf:reviews", [], [branch("lf:reviews:K", [runNode("v", "working")])]), "review"),
    ];
    const items = sequence(flatten(projects), "linear", new Set(), undefined, projects);
    expect(items.filter((i) => i.kind === "thread").map((i) => i.id)).toEqual(["t:r", "t:v"]);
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
  const lin = (b: Group, kind: GroupKind): Group => ({ ...b, kind, linear: {} });

  test("a header is no thread: not in allThreads, not in a section count or placement", () => {
    const projects = [project("p", [loose(header("h", [thread("a"), thread("b", null, [], "done")]))])];
    expect(allThreads(projects[0]).map((t) => t.id)).toEqual(["a", "b"]);
    const items = sequence(flatten(projects), "status");
    expect(items.filter((i) => i.kind === "section").map((i) => [i.key, i.count])).toEqual([["working", 1]]);
  });

  test("a status unit goes to its most urgent member and folds context rows by thread", () => {
    const h = head("m", [thread("a", null, [], "done"), thread("b", null, [], "working")]);
    const [first] = sections(flatten([project("p", [loose(h)])]));
    expect(first.key).toBe("working");
    expect(folds(h.children[0], ["working"])).toBe(true);
    expect(folds(h.children[1], ["working"])).toBe(false);
  });

  test("Group by Linear project keeps a unit that a header heads", () => {
    const projects = [
      lin(branch("lp:a", [], [lin(branch("lm:m1", [header("h", [thread("a")])]), "milestone")]), "linear-project"),
      lin(branch("lf:loose", [header("g", [thread("b")])]), "loose"),
    ];
    const items = sequence(flatten(projects), "linear", new Set(), undefined, projects);
    expect(items.filter((i) => i.kind === "thread").map((i) => i.id)).toEqual(["t:h", "t:g"]);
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
    expect(sections(units).map((s) => ids(s.units))).toEqual([["t:a", "t:b"]]);
    expect(sections(units, undefined, pin("t:b")).map((s) => ids(s.units))).toEqual([["t:b", "t:a"]]);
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
      expect(lists.get(pinnedList(sectionList("working")))).toEqual(["t:b"]);
      expect(lists.get(sectionList("working"))).toEqual(["t:a"]);
      expect([...lists.keys()].filter((k) => lists.get(k)!.includes("t:b"))).toEqual([
        pinnedList(FLAT),
        pinnedList(sectionList("working")),
      ]);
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
  const sec = (key: string, extra: Partial<FlatItem> = {}) =>
    ({
      kind: "section",
      id: `sec:${key}`,
      key,
      label: key,
      count: 1,
      open: true,
      statuses: null,
      ...extra,
    }) as FlatItem;
  const projects = [project("p", [branch("g", [mapHeader("h", [mapHeader("inner", [thread("a")])])])])];
  test("is the Map heads and the non-loose sections with Linear grouping", () => {
    const items = [sec("lm:m1"), sec("loose", { loose: true }), sec("lm:m2")];
    expect(flatFoldIds(projects, items, true)).toEqual(["sec:lm:m1", "sec:lm:m2", "h", "inner"]);
  });
  test("is only the Map heads without Linear grouping", () => {
    expect(flatFoldIds(projects, [sec("working")], false)).toEqual(["h", "inner"]);
  });
  test("is empty with no Map head and no Linear grouping", () => {
    expect(flatFoldIds([project("p", [branch("g", [thread("a")])])], [sec("working")], false)).toEqual([]);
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
    expect(flatItemOf(sequence(items, "status"), "a")).toBe("t:a");
  });
});
