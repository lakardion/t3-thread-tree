import { describe, expect, test } from "bun:test";

import { createElement } from "react";

import { pinnedList } from "../src/page/order.ts";
import {
  flatFacts,
  indexIn,
  listOf,
  orderDiff,
  pipeline,
  sameProps,
  share,
  treeStore,
  type Cfg,
} from "../src/page/tree-store.ts";
import { FLAT, flatten, sequence, type FlatItem, type OrderDiff } from "../src/page/view.ts";
import type { Group, Status, ThreadNode, Tree } from "../src/shared/tree.ts";

const thread = (id: string, over: Partial<ThreadNode> = {}, status: Status = "working"): ThreadNode => ({
  id,
  href: `/${id}`,
  title: id,
  key: null,
  linear: null,
  status,
  phrase: status,
  since: null,
  raw: status,
  updatedAt: "2026-11-12T12:00:00.000Z",
  lastRun: "2026-11-12T12:00:01.000Z",
  settled: false,
  review: false,
  input: false,
  snoozedUntil: null,
  stack: null,
  prs: [],
  detail: {} as ThreadNode["detail"],
  children: [],
  ...over,
});
const branch = (id: string, threads: ThreadNode[] = [], groups: Group[] = [], stack?: string): Group => ({
  id,
  label: id,
  kind: "project",
  ...(stack && { stack: { id: stack, total: 2, base: null } }),
  groups,
  threads,
});
const project = (id: string, groups: Group[]): Group => ({ ...branch(id, [], groups), kind: "project" });
const tree = (projects: Group[], over: Partial<Tree> = {}): Tree => ({
  conn: "up",
  lastUpdate: null,
  linear: null,
  linearKey: "no-key",
  settled: "",
  projects,
  runs: null,
  workflows: null,
  workflowScan: null,
  workflowsEnabled: false,
  workflowsInstall: null,
  t3Origin: null,
  projectIcons: {},
  ...over,
});
/** Two projects with two key groups of two threads each. */
const sample = (title = "a1"): Tree =>
  tree([
    project("p1", [branch("g1", [thread("a", { title }), thread("b")]), branch("g2", [thread("c"), thread("d")])]),
    project("p2", [branch("g3", [thread("e"), thread("f")])]),
  ]);

describe("share", () => {
  test("an unchanged frame returns the old root", () => {
    const prev = sample();
    expect(share(prev, JSON.parse(JSON.stringify(prev)))).toBe(prev);
  });

  test("one title change keeps every other object and renews the ancestors", () => {
    const prev = sample();
    const next = share(prev, JSON.parse(JSON.stringify(sample("renamed"))) as Tree);
    expect(next).not.toBe(prev);
    expect(next.projects[1]).toBe(prev.projects[1]);
    expect(next.projects[0]).not.toBe(prev.projects[0]);
    expect(next.projects[0].groups[1]).toBe(prev.projects[0].groups[1]);
    expect(next.projects[0].groups[0]).not.toBe(prev.projects[0].groups[0]);
    expect(next.projects[0].groups[0].threads[1]).toBe(prev.projects[0].groups[0].threads[1]);
    expect(next.projects[0].groups[0].threads[0].title).toBe("renamed");
  });

  test("does not mutate the next value", () => {
    const prev = sample();
    const raw = JSON.parse(JSON.stringify(sample("renamed"))) as Tree;
    const rawThread = raw.projects[0].groups[0].threads[1];
    share(prev, raw);
    expect(raw.projects[0].groups[0].threads[1]).toBe(rawThread);
    expect(raw.projects[1]).not.toBe(prev.projects[1]);
  });

  test("a reorder keeps row objects by id", () => {
    const prev = sample();
    const raw = JSON.parse(JSON.stringify(prev)) as Tree;
    raw.projects[0].groups[0].threads.reverse();
    const next = share(prev, raw);
    const [b, a] = next.projects[0].groups[0].threads;
    expect(a).toBe(prev.projects[0].groups[0].threads[0]);
    expect(b).toBe(prev.projects[0].groups[0].threads[1]);
    expect(next.projects[0].groups[0]).not.toBe(prev.projects[0].groups[0]);
  });

  test("an added and a removed row", () => {
    const prev = sample();
    const raw = JSON.parse(JSON.stringify(prev)) as Tree;
    raw.projects[0].groups[0].threads.splice(0, 1, thread("z"));
    const next = share(prev, raw);
    const [z, b] = next.projects[0].groups[0].threads;
    expect(z.id).toBe("z");
    expect(b).toBe(prev.projects[0].groups[0].threads[1]);
    expect(next.projects[0].groups[1]).toBe(prev.projects[0].groups[1]);
  });

  test("a Map shares per key", () => {
    const row = { id: "r", n: 1 };
    const prev = new Map([
      ["x", [row]],
      ["y", [{ id: "q", n: 2 }]],
    ]);
    const next = share(
      prev,
      new Map([
        ["x", [{ id: "r", n: 1 }]],
        ["y", [{ id: "q", n: 3 }]],
      ]),
    );
    expect(next).not.toBe(prev);
    expect(next.get("x")).toBe(prev.get("x"));
    expect(next.get("y")).not.toBe(prev.get("y"));
    expect(share(prev, new Map(prev))).toBe(prev);
  });

  test("a Set with the same members is kept, one with other members is new", () => {
    const prev = new Set(["a", "b"]);
    expect(share(prev, new Set(["b", "a"]))).toBe(prev);
    const next = new Set(["a", "c"]);
    expect(share(prev, next)).toBe(next);
    expect(share(prev, new Set(["a"]))).not.toBe(prev);
  });

  test("a Map with the same entries in another order is a new Map", () => {
    const prev = new Map([
      ["x", ["1"]],
      ["y", ["2"]],
    ]);
    const next = share(
      prev,
      new Map([
        ["y", ["2"]],
        ["x", ["1"]],
      ]),
    );
    expect(next).not.toBe(prev);
    expect([...next.keys()]).toEqual(["y", "x"]);
    expect(next.get("x")).toBe(prev.get("x"));
  });

  test("arrays without ids match by index", () => {
    const prev = [{ n: 1 }, { n: 2 }];
    const same = share(prev, [{ n: 1 }, { n: 2 }]);
    expect(same).toBe(prev);
    const next = share(prev, [{ n: 1 }, { n: 3 }]);
    expect(next).not.toBe(prev);
    expect(next[0]).toBe(prev[0]);
    expect(share(["a", "b"], ["a", "b", "c"])).toEqual(["a", "b", "c"]);
  });
});

describe("sameProps", () => {
  test("is equal for identical values, and for arrays and plain objects with identical items", () => {
    const fn = () => {};
    const item = { id: "x" };
    expect(sameProps({ a: 1, fn, item }, { a: 1, fn, item })).toBe(true);
    expect(sameProps({ run: [item, 1] }, { run: [item, 1] })).toBe(true);
    expect(sameProps({ sort: { id: "a", index: 1 } }, { sort: { id: "a", index: 1 } })).toBe(true);
  });

  test("is unequal for one changed field, a changed item and a changed key set", () => {
    const item = { id: "x" };
    expect(sameProps({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false);
    expect(sameProps({ run: [item] }, { run: [{ id: "x" }] })).toBe(false);
    expect(sameProps({ run: [item] }, { run: [item, item] })).toBe(false);
    expect(sameProps({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });

  test("is unequal for React elements with equal props", () => {
    expect(sameProps({ end: createElement("i", { id: "a" }) }, { end: createElement("i", { id: "a" }) })).toBe(false);
  });
});

describe("treeStore", () => {
  type Source = {
    onmessage: ((e: { data: string }) => void) | null;
    onerror: (() => void) | null;
    readyState: number;
    close: () => void;
    addEventListener: (type: string, fn: () => void) => void;
  };
  const cfg: Cfg = {
    orders: {},
    conditions: [],
    shutSections: new Set(),
    sortBy: "manual",
    layout: "tree",
    groupBy: "none",
    subgroupBy: "off",
    labels: [],
    pins: new Set(),
  };
  const setup = () => {
    const store = treeStore();
    const source: Source = {
      onmessage: null,
      onerror: null,
      readyState: 0,
      close: () => {},
      addEventListener: () => {},
    };
    const transitions: (() => void)[] = [];
    const diffs: (OrderDiff | undefined)[] = [];
    const states: [string, string | null][] = [];
    const conn = store.connect({
      url: "/events",
      open: () => source as unknown as EventSource,
      onState: (s, last) => states.push([s, last]),
      transition: (change, diff) => {
        transitions.push(change);
        diffs.push(diff);
      },
    });
    const push = (t: Tree) => {
      const data = JSON.stringify(t);
      source.onmessage!({ data });
      return data;
    };
    let notified = 0;
    store.subscribe(() => notified++);
    return { store, conn, source, push, transitions, diffs, states, notified: () => notified };
  };

  test("a byte-identical frame does not notify but updates the last push time", async () => {
    const h = setup();
    h.push(sample());
    h.store.view(cfg);
    const first = h.store.tree();
    const stamp = h.store.lastPush();
    await Bun.sleep(5);
    h.push(sample());
    expect(h.notified()).toBe(1);
    expect(h.store.tree()).toBe(first);
    expect(h.store.lastPush()).not.toBe(stamp);
    h.conn.close();
  });

  test("the state callback gets the time of the last frame", () => {
    const h = setup();
    h.push(sample());
    h.source.onerror!();
    expect(h.states).toEqual([
      ["live", null],
      ["reconnecting", h.store.lastPush()],
    ]);
    h.conn.close();
  });

  test("a title change notifies once and keeps row identity in the view across two frames", () => {
    const h = setup();
    h.push(sample());
    const v1 = h.store.view(cfg);
    h.push(sample("two"));
    expect(h.notified()).toBe(2);
    const v2 = h.store.view(cfg);
    expect(v2).not.toBe(v1);
    expect(v2.view.projects[1]).toBe(v1.view.projects[1]);
    expect(v2.view.projects[0].groups[1]).toBe(v1.view.projects[0].groups[1]);
    expect(v2.view.projects[0].groups[0].threads[1]).toBe(v1.view.projects[0].groups[0].threads[1]);
    expect(v2.view.projects[0]).not.toBe(v1.view.projects[0]);
    h.push(sample("three"));
    const v3 = h.store.view(cfg);
    expect(v3.view.projects[1]).toBe(v1.view.projects[1]);
    h.conn.close();
  });

  test("the pipeline runs once per frame: the view after a frame is the one the push derived", () => {
    const h = setup();
    let runs = 0;
    /** `pipeline` reads the flat order once per run. */
    const orders = new Proxy<Cfg["orders"]>(
      {},
      {
        get: (_, key) => (key === FLAT && runs++, undefined),
      },
    );
    const counted = { ...cfg, orders };
    h.push(sample());
    h.store.view(counted);
    runs = 0;
    h.push(sample("two"));
    expect(runs).toBe(1);
    const after = h.store.view(counted);
    expect(h.store.view({ ...counted })).toBe(after);
    expect(runs).toBe(1);
    h.conn.close();
  });

  test("orderDiff counts moved rows and keeps the stable ones", () => {
    const d = (a: string, b: string) => orderDiff(a.split(""), b.split(""));
    expect(d("abc", "abc")).toEqual({ moved: 0, stable: new Set(["a", "b", "c"]) });
    expect(d("abcdef", "dabcef")).toEqual({ moved: 1, stable: new Set(["e", "f"]) });
    expect(d("abc", "abxc")).toEqual({ moved: 1, stable: new Set(["a", "b", "c"]) });
    expect(d("abxc", "abc")).toEqual({ moved: 1, stable: new Set(["a", "b", "c"]) });
    expect(d("abcde", "ebcda")).toEqual({ moved: 2, stable: new Set(["b", "c", "d"]) });
    expect(d("abcde", "edcba")).toEqual({ moved: 4, stable: new Set(["c"]) });
  });

  test("an order change calls transition and a title change does not", () => {
    const h = setup();
    h.push(sample());
    h.store.view(cfg);
    h.push(sample("two"));
    expect(h.transitions).toHaveLength(0);
    const reordered = sample("two");
    reordered.projects[0].groups[0].threads.reverse();
    h.push(reordered);
    expect(h.transitions).toHaveLength(1);
    expect(h.diffs[0]!.moved).toBeGreaterThan(0);
    expect(h.diffs[0]!.stable.has("a")).toBe(false);
    expect(h.diffs[0]!.stable.has("b")).toBe(false);
    /** The tree changes only when the transition runs its callback. */
    expect(h.store.tree()!.projects[0].groups[0].threads[0].id).toBe("a");
    h.transitions[0]();
    expect(h.store.tree()!.projects[0].groups[0].threads[0].id).toBe("b");
    h.conn.close();
  });

  test("a late transition callback of an older frame does not overwrite a newer frame", () => {
    const h = setup();
    h.push(sample());
    h.store.view(cfg);
    const older = sample();
    older.projects[0].groups[0].threads.reverse();
    h.push(older);
    const newer = sample("newest");
    newer.projects[1].groups[0].threads.reverse();
    h.push(newer);
    expect(h.transitions).toHaveLength(2);
    h.transitions[1]();
    expect(h.store.tree()!.projects[0].groups[0].threads[0].title).toBe("newest");
    h.transitions[0]();
    expect(h.store.tree()!.projects[0].groups[0].threads[0].title).toBe("newest");
    h.conn.close();
  });

  test("the first frame commits without a transition, and the state callback gets the push time", () => {
    const h = setup();
    expect(h.store.tree()).toBeNull();
    h.push(sample());
    expect(h.transitions).toHaveLength(0);
    expect(h.store.tree()).not.toBeNull();
    expect(h.store.lastPush()).not.toBeNull();
    h.conn.close();
  });

  test("the first frame of a new stream on the same store commits without a transition", () => {
    const h = setup();
    h.push(sample());
    h.store.view(cfg);
    h.conn.close();
    const source = { ...h.source, onmessage: null } as typeof h.source;
    const conn = h.store.connect({
      url: "/events?tree=linear",
      open: () => source as unknown as EventSource,
      onState: () => {},
      transition: (change) => h.transitions.push(change),
    });
    const reordered = sample();
    reordered.projects[0].groups[0].threads.reverse();
    source.onmessage!({ data: JSON.stringify(reordered) });
    expect(h.transitions).toHaveLength(0);
    expect(h.store.tree()!.projects[0].groups[0].threads[0].id).toBe("b");
    conn.close();
  });
});

describe("flatFacts", () => {
  const stack = (id: string, t: string) => branch(id, [thread(t)], [], "st");
  const units = flatten([
    project("p", [
      branch("g1", [thread("a", {}, "done"), thread("b", {}, "idle")]),
      stack("s1", "c"),
      stack("s2", "d"),
    ]),
    project("q", [branch("g2", [thread("e", {}, "working")])]),
  ]);

  /** The old per-item scans, as the reference. */
  const corners = (items: FlatItem[], i: FlatItem) => {
    const at = items.findIndex((x) => x.id === i.id);
    const joins = (o?: FlatItem) =>
      at >= 0 && i.kind === "thread" && o?.kind === "thread" && o.project.id === i.project.id;
    return [!joins(items[at - 1]) && "rounded-tl-[8px]", !joins(items[at + 1]) && "rounded-bl-[8px]"]
      .filter(Boolean)
      .join(" ");
  };
  const section = (items: FlatItem[], i: FlatItem) => {
    const at = items.findIndex((x) => x.id === i.id);
    if (i.kind === "section" || at < 0) return null;
    const head = items.slice(0, at).findLast((x) => x.kind === "section");
    return head?.kind === "section" ? head.of : null;
  };

  test("matches the old corner and section scans on a mixed list", () => {
    for (const items of [units, sequence(units, "status"), sequence(units, "status", new Set(["status:idle"]))]) {
      const facts = flatFacts(items);
      expect(facts.size).toBe(items.length);
      for (const i of items)
        expect(facts.get(i.id)).toEqual({ corners: corners(items, i), section: section(items, i) });
    }
  });

  const one = (id: string, status: Status) => flatten([project("p", [branch(`g${id}`, [thread(id, {}, status)])])])[0];

  test("gives the section of the header above a unit", () => {
    const list = [one("a", "done"), one("b", "idle")];
    const items = sequence(list, "status");
    expect(flatFacts(items).get(items[1].id)?.section).toEqual([{ facet: "status", value: "idle" }]);
    expect(flatFacts(items).get(items[0].id)?.section).toBeNull();
    expect(flatFacts(list).get(list[0].id)?.section).toBeNull();
  });

  test("gives a snoozed parent with a matched done child the Done section", () => {
    const hidden = flatten([
      project("p", [branch("g", [thread("s", { children: [thread("d", {}, "done")] }, "snoozed")])]),
    ]);
    const items = sequence(hidden, "status", new Set(), new Set(["d"]));
    expect(flatFacts(items).get(items[1].id)?.section).toEqual([{ facet: "status", value: "done" }]);
  });
});

describe("pipeline subgroups", () => {
  const ps = [project("p", [branch("ga", [thread("a", {}, "working")]), branch("gb", [thread("b", {}, "idle")])])];
  const cfg: Cfg = {
    orders: {},
    conditions: [],
    shutSections: new Set(),
    sortBy: "manual",
    layout: "tree",
    groupBy: "none",
    subgroupBy: "status",
    labels: [],
    pins: new Set(),
  };

  test("the tree sets the subsections and their drag lists, and keeps the projects whole", () => {
    const { view } = pipeline(ps, cfg);
    expect(view.subs?.get("p")?.map((s) => s.key)).toEqual(["status:working", "status:idle"]);
    expect(view.lists.get("groups:p@status%3Aidle")).toEqual(["gb@status%3Aidle"]);
    expect(view.lists.get("groups:p")).toEqual(["ga", "gb"]);
    expect(view.projects[0].groups).toHaveLength(2);
  });

  test("the tree has no subsections with Subgroup by off", () => {
    expect(pipeline(ps, { ...cfg, subgroupBy: "off" }).view.subs).toBeUndefined();
  });

  test("the flat list gets subsection headers", () => {
    const { view } = pipeline(ps, { ...cfg, layout: "flat", groupBy: "checks", subgroupBy: "status" });
    expect(view.flat?.flatMap((i) => (i.kind === "section" ? [i.key] : []))).toEqual([
      "checks:none",
      "checks:none/status:working",
      "checks:none/status:idle",
    ]);
  });
});

describe("list lookups", () => {
  test("listOf finds the section list of an id, else the flat list", () => {
    const lists = new Map([
      [FLAT, ["a", "b", "c"]],
      [pinnedList(FLAT), ["a"]],
      ["flat:x", ["a"]],
      ["flat:y", ["b"]],
    ]);
    expect(listOf(lists, "a")).toBe("flat:x");
    expect(listOf(lists, "b")).toBe("flat:y");
    expect(listOf(lists, "c")).toBe(FLAT);
  });

  test("indexIn is the first index, or -1", () => {
    const ids = ["a", "b", "a"];
    expect(indexIn(ids, "a")).toBe(0);
    expect(indexIn(ids, "b")).toBe(1);
    expect(indexIn(ids, "z")).toBe(-1);
    expect(indexIn(undefined, "a")).toBe(-1);
  });
});
