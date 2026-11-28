import { describe, expect, test } from "bun:test";

import {
  bandMates,
  bandsOf,
  graphActionMatches,
  graphNav,
  graphTarget,
  lineageScope,
  lineagesOf,
  mapsOf,
  NONE,
  sortBands,
  treeOrder,
} from "../src/page/graph-scope.ts";
import type { GraphPr } from "../src/shared/pr-graph-data.ts";
import type { Edge, GraphNode, PrGraph } from "../src/shared/pr-graph.ts";
import type { Group, PrNode, ThreadNode } from "../src/shared/tree.ts";

const pr = (n: number, over: Partial<PrNode> = {}): PrNode =>
  ({ repository: "a/b", n, stack: null, ...over }) as PrNode;

const thread = (id: string, over: Partial<ThreadNode> = {}): ThreadNode =>
  ({
    id,
    title: id,
    settled: false,
    prs: [],
    children: [],
    detail: { createdAt: null },
    ...over,
  }) as unknown as ThreadNode;

const project = (id: string, label: string, ...threads: ThreadNode[]): Group => ({
  id: `p:${id}`,
  label,
  kind: "project",
  groups: [],
  threads,
});

const linear = (label: string, ...threads: ThreadNode[]): Group => ({
  id: `lf:${label}`,
  label,
  kind: "linear-project",
  groups: [],
  threads,
});

describe("bandsOf", () => {
  test("a project tree gives one band per project with its graph members", () => {
    const bands = bandsOf([
      project("1", "Alpha", thread("a", { prs: [pr(1)] }), thread("b")),
      project("2", "Beta", thread("c", { prs: [pr(2)] })),
    ]);
    expect(bands.map((b) => [b.id, b.label, b.members.map((t) => t.id), b.threads.map((t) => t.id)])).toEqual([
      ["1", "Alpha", ["a"], ["a", "b"]],
      ["2", "Beta", ["c"], ["c"]],
    ]);
  });

  test("a Linear tree bands by the T3 project of each thread", () => {
    const t = (id: string, p: string, prs: PrNode[]) => thread(id, { t3Project: { id: p, label: `P${p}` }, prs });
    const bands = bandsOf([
      linear("L1", t("a", "1", [pr(1)])),
      linear("L2", t("b", "1", [pr(2)]), t("c", "2", [pr(3)])),
    ]);
    expect(bands.map((b) => [b.id, b.members.map((x) => x.id)])).toEqual([
      ["1", ["a", "b"]],
      ["2", ["c"]],
    ]);
  });

  test("settled threads, step threads and subthreads: settled and step are left out, subthreads count", () => {
    const [band] = bandsOf([
      project(
        "1",
        "Alpha",
        thread("a", { prs: [pr(1)], children: [thread("sub", { prs: [pr(2)] })] }),
        thread("s", { prs: [pr(3)], settled: true }),
        thread("st", { prs: [pr(4)], step: "build" }),
      ),
    ]);
    expect(band.members.map((t) => t.id)).toEqual(["a", "sub"]);
    expect(band.threads.map((t) => t.id)).toEqual(["a", "sub"]);
  });

  test("a project with no known name goes to No project", () => {
    const [band] = bandsOf([project("gone", "gone", thread("a", { prs: [pr(1)] }))]);
    expect(band).toMatchObject({ id: NONE, label: "No project" });
  });
});

describe("mapsOf", () => {
  test("lists map thread rows and Map headers by name, with the project", () => {
    const header = thread("h", { map: { name: "Zed", header: true, href: null, key: "zed" } });
    const maps = mapsOf([
      project(
        "1",
        "Alpha",
        thread("m", { map: { name: "Beta map", header: false, href: null, key: "beta" } }),
        thread("multi", { map: { name: "multi", header: false, href: null }, children: [header] }),
      ),
    ]);
    expect(maps.map((m) => [m.key, m.name, m.heads.map((h) => h.id), m.project.label])).toEqual([
      ["beta", "Beta map", ["m"], "Alpha"],
      ["zed", "Zed", ["h"], "Alpha"],
    ]);
  });

  test("hasPrs is true only when a member links a PR", () => {
    const maps = mapsOf([
      project(
        "1",
        "Alpha",
        thread("a", { map: { name: "A", header: false, href: null, key: "a" }, children: [thread("x")] }),
        thread("b", {
          map: { name: "B", header: false, href: null, key: "b" },
          children: [thread("y", { prs: [pr(1)] })],
        }),
      ),
    ]);
    expect(maps.map((m) => [m.key, m.hasPrs])).toEqual([
      ["a", false],
      ["b", true],
    ]);
  });
});

describe("a key in two groups", () => {
  const head = (id: string, child: ThreadNode) =>
    thread(id, {
      map: { name: "K", header: false, href: null, key: "k" },
      children: [child],
    });
  const kid = (id: string, createdAt: string, prs: PrNode[] = []) =>
    thread(id, { prs, detail: { createdAt } as ThreadNode["detail"] });

  test("lists every head, oldest first, and the members of all of them", () => {
    const [entry] = mapsOf([
      project("1", "Alpha", head("late", kid("x", "2026-02-01")), head("early", kid("y", "2026-01-01", [pr(1)]))),
      project("2", "Beta", head("third", kid("x", "2026-02-01"))),
    ]);
    expect(entry.heads.map((h) => h.id)).toEqual(["early", "late", "third"]);
    expect(entry.members.map((m) => m.id)).toEqual(["y", "x"]);
    expect(entry.project.label).toBe("Alpha");
    expect(entry.hasPrs).toBe(true);
  });
});

describe("lineagesOf", () => {
  const root = (name: string, over: Partial<ThreadNode>) =>
    thread(name, { map: { name, header: false, href: null, root: true }, ...over });

  test("a program root with two sub-maps lists all members", () => {
    const subMap = (key: string, ...children: ThreadNode[]) =>
      thread(`m-${key}`, { map: { name: key, header: false, href: null, key }, children });
    const head = root("prog", {
      children: [
        subMap("a", thread("a1", { prs: [pr(1)] })),
        thread("h", { map: { name: "h", header: true, href: null, key: "b" }, children: [thread("b1")] }),
        thread("run", { run: {} as ThreadNode["run"], children: [thread("step")] }),
      ],
    });
    const [entry] = lineagesOf([project("1", "Alpha", head)]);
    expect(entry.members.map((m) => m.id)).toEqual(["prog", "m-a", "a1", "b1"]);
    expect(entry.hasPrs).toBe(true);
    expect(entry.project.label).toBe("Alpha");
  });

  test("a settled root's header is no member; a group with no live PR has hasPrs false", () => {
    const header = thread("hd", {
      map: { name: "G", header: true, href: null, root: true },
      children: [thread("c", { settled: true, prs: [pr(1)] }), thread("d")],
    });
    const [entry] = lineagesOf([project("1", "Alpha", header)]);
    expect(entry.members.map((m) => m.id)).toEqual(["c", "d"]);
    expect(entry.hasPrs).toBe(false);
  });

  test("a group with a map key is a map, not a lineage entry", () => {
    const head = thread("m", { map: { name: "M", header: false, href: null, key: "m", root: true } });
    expect(lineagesOf([project("1", "Alpha", head)])).toEqual([]);
  });
});

describe("lineageScope", () => {
  const group = (over: Partial<ThreadNode["map"] & object>, ...children: ThreadNode[]) =>
    thread("g", { map: { name: "G", header: false, href: null, ...over }, children });

  test("a map head gives its map scope", () => {
    expect(lineageScope(group({ key: "k", root: true }))).toBe("map:k");
  });
  test("a keyless root with a live PR gives its lineage scope", () => {
    expect(lineageScope(group({ root: true }, thread("c", { prs: [pr(1)] })))).toBe("lineage:g");
  });
  test("a keyless root with no PR, or a non-root, gives null", () => {
    expect(lineageScope(group({ root: true }, thread("c")))).toBeNull();
    expect(lineageScope(group({}, thread("c", { prs: [pr(1)] })))).toBeNull();
  });
});

describe("bandMates", () => {
  test("keeps the mates whose stack holds a band PR", () => {
    const stack = (number: number) => ({ number, pos: 1, total: 2 });
    const mates = [
      pr(10, { stack: stack(5) }),
      pr(11, { stack: stack(6) }),
      pr(12, { repository: "x/y", stack: stack(5) }),
    ] as GraphPr[];
    expect(bandMates(mates, [pr(1, { stack: stack(5) })]).map((m) => m.n)).toEqual([10]);
  });
});

describe("sortBands", () => {
  const bands = [
    { id: "a", label: "Alpha", open: 1 },
    { id: NONE, label: "No project", open: 9 },
    { id: "b", label: "Beta", open: 3 },
    { id: "c", label: "Cee", open: 3 },
  ];
  const ids = (sort: "title" | "open" | "tree", order: string[] = []) =>
    sortBands(bands, sort, (b) => b.open, order).map((b) => b.id);
  test("title sorts A to Z", () => expect(ids("title")).toEqual(["a", "b", "c", NONE]));
  test("open sorts most first, then by title", () => expect(ids("open")).toEqual(["b", "c", "a", NONE]));
  test("tree follows the order, the rest by title, No project last", () =>
    expect(ids("tree", ["c", "a"])).toEqual(["c", "a", "b", NONE]));
});

describe("treeOrder", () => {
  test("pinned projects lead in pinned order, then the stored list", () => {
    const orders = { projects: ["p:1", "p:2", "p:3"], "projects#pin": ["p:3", "p:2"] };
    expect(treeOrder(orders, new Set(["p:2", "p:3", "t:x"]))).toEqual(["3", "2", "1"]);
  });
  test("no stored order gives the pins, or nothing", () => {
    expect(treeOrder({}, new Set(["p:2"]))).toEqual(["2"]);
    expect(treeOrder({}, new Set())).toEqual([]);
  });
});

describe("graphActionMatches", () => {
  test("every word must be in 'pr graph'", () => {
    expect(graphActionMatches("")).toBe(true);
    expect(graphActionMatches("graph")).toBe(true);
    expect(graphActionMatches("PR gra")).toBe(true);
    expect(graphActionMatches("pr bug")).toBe(false);
    expect(graphActionMatches("thread")).toBe(false);
  });
});

describe("graph nav", () => {
  const n = (id: string, col: number, row: number, pos?: number) =>
    ({ id, col, row, stack: pos === undefined ? null : { pos } }) as unknown as GraphNode;
  const edge = (from: string, to: string): Edge => ({ from, to, kind: "base" });
  /** Band 1: root → a → b (row 0) and a → c (row 1); a merged pile p1, p2 at col 1, row 2 on root. Band 2: root → x, with a foreign base y. */
  const band1 = {
    root: "main",
    nodes: [n("c", 2, 1), n("p2", 1, 2, 2), n("b", 2, 0), n("a", 1, 0), n("p1", 1, 2, 1)],
    branches: [],
    edges: [
      { from: "root", to: "a", kind: "main" },
      edge("a", "c"),
      edge("a", "b"),
      { from: "root", to: "p1", kind: "dim" },
      edge("p1", "p2"),
    ],
    anomalies: [{ text: "conflicts", prs: ["b"] }],
    noPr: [],
  } as PrGraph;
  const band2 = {
    root: "main",
    nodes: [n("x", 1, 0), n("y", 2, 1)],
    branches: [{ repository: "a/b", branch: "f", col: 1, row: 1 }],
    edges: [
      { from: "root", to: "x", kind: "main" },
      { from: { repository: "a/b", branch: "f" }, to: "y", kind: "base" },
    ],
    anomalies: [{ text: "behind", prs: ["x", "y"] }],
    noPr: [],
  } as PrGraph;
  const nav = graphNav([band1, band2]);
  test("reads band by band, then row, then column, a pile in stack order", () => {
    expect(nav.order).toEqual(["a", "b", "c", "p1", "p2", "x", "y"]);
  });
  test("base is the card of the base edge; none for the band root or a foreign base", () => {
    expect(graphTarget(nav, "b", "base")).toBe("a");
    expect(graphTarget(nav, "p2", "base")).toBe("p1");
    expect(graphTarget(nav, "a", "base")).toBeNull();
    expect(graphTarget(nav, "y", "base")).toBeNull();
  });
  test("child is the top-most child card; none for a leaf", () => {
    expect(graphTarget(nav, "a", "child")).toBe("b");
    expect(graphTarget(nav, "p1", "child")).toBe("p2");
    expect(graphTarget(nav, "c", "child")).toBeNull();
  });
  test("next and prev cross bands and stop at the ends", () => {
    expect(graphTarget(nav, "p2", "next")).toBe("x");
    expect(graphTarget(nav, "x", "prev")).toBe("p2");
    expect(graphTarget(nav, "y", "next")).toBeNull();
    expect(graphTarget(nav, "a", "prev")).toBeNull();
  });
  test("with no card in focus, next and the next anomaly take the first match, prev and the previous anomaly the last", () => {
    expect(graphTarget(nav, null, "next")).toBe("a");
    expect(graphTarget(nav, null, "prev")).toBe("y");
    expect(graphTarget(nav, null, "nextAnomaly")).toBe("b");
    expect(graphTarget(nav, null, "prevAnomaly")).toBe("y");
    expect(graphTarget(nav, null, "base")).toBeNull();
  });
  test("anomaly moves skip clean cards and do not wrap", () => {
    expect(graphTarget(nav, "b", "nextAnomaly")).toBe("x");
    expect(graphTarget(nav, "x", "prevAnomaly")).toBe("b");
    expect(graphTarget(nav, "y", "nextAnomaly")).toBeNull();
    expect(graphTarget(nav, "b", "prevAnomaly")).toBeNull();
  });
  test("no cards: no move", () => {
    expect(graphTarget(graphNav([]), null, "next")).toBeNull();
  });
});
