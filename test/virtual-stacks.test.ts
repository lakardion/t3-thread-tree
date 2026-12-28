import { describe, expect, test } from "bun:test";

import { computeStacks } from "../src/server/build-tree.ts";
import type { Pr, Thread } from "../src/server/t3.ts";
import { matchUnits, prKey, type Links } from "../src/server/virtual-stacks.ts";

const pr = (n: number, over: Partial<Pr> = {}): Pr =>
  ({
    n,
    host: "github.com",
    repository: "org/repo",
    source: "created",
    state: "open",
    head: null,
    base: null,
    stackBase: null,
    stackNumber: null,
    stackLayers: null,
    stackSlots: null,
    stackHeads: null,
    syncedAt: "",
    ...over,
  }) as Pr;
const thread = (id: string, prs: Pr[], over: Partial<Thread> = {}): Thread =>
  ({
    id,
    projectId: "p",
    parentThreadId: null,
    sideChat: false,
    gone: false,
    settledAt: null,
    createdAt: "2026-11-12T08:00:00.000Z",
    prs,
    ...over,
  }) as Thread;

/** A gh stack: one thread per PR, each PR `n` has head `h<n>`; the bottom base is `stackBase`. */
const ghStack = (ns: number[], stackBase = "main", over: Partial<Pr> = {}) =>
  ns.map((n, i) =>
    thread(`g${n}`, [
      pr(n, {
        head: `h${n}`,
        base: i === 0 ? stackBase : `h${ns[i - 1]}`,
        stackBase,
        stackNumber: ns[0],
        stackLayers: ns,
        stackSlots: ns,
        stackHeads: ns.map((x) => `h${x}`),
        ...over,
      }),
    ]),
  );
const virtual = (id: string, n: number, base: string, over: Partial<Pr> = {}, t: Partial<Thread> = {}) =>
  thread(id, [pr(n, { head: `h${n}`, base, ...over })], t);

const run = (threads: Thread[], stored: Links = new Map()) => matchUnits(computeStacks(threads), threads, stored);

describe("matchUnits", () => {
  test("a PR based on the head of a gh stack PR is one virtual branch", () => {
    const { units } = run([...ghStack([1, 2, 3]), virtual("v", 10, "h2")]);
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({
      root: 0,
      joined: [],
      branches: [{ kind: "virtual", parent: 2, prs: [10], depth: 1, fork: 1 }],
      threads: ["v"],
    });
  });

  test("PRs chained on it are one branch, bottom first", () => {
    const { units } = run([...ghStack([1, 2]), virtual("a", 10, "h2"), virtual("b", 11, "h10")]);
    expect(units[0].branches).toMatchObject([{ kind: "virtual", parent: 2, prs: [10, 11], depth: 1, fork: 1 }]);
  });

  test("a second PR on one virtual PR starts a chain one level deeper at the same fork", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      virtual("a", 10, "h2"),
      virtual("b", 11, "h10"),
      virtual("c", 12, "h10"),
    ]);
    expect(units[0].branches).toMatchObject([
      { prs: [10, 11], depth: 1, fork: 1 },
      { parent: 10, prs: [12], depth: 2, fork: 1 },
    ]);
  });

  test("a chain on a PR in no gh stack makes no unit branch", () => {
    const { units } = run([...ghStack([1, 2]), virtual("a", 10, "other"), virtual("b", 11, "h10")]);
    expect(units[0].branches).toEqual([]);
    expect(units[0].threads).toEqual([]);
  });

  test("a link with no head or base matches nothing", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      thread("a", [pr(10, { head: "h10", base: null })]),
      thread("b", [pr(11, { head: null, base: "h2" })]),
    ]);
    expect(units[0].branches).toEqual([]);
  });

  test("the same branch name in another repository or host matches nothing", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      virtual("a", 10, "h2", { repository: "org/other" }),
      virtual("b", 11, "h2", { host: "gitlab.com" }),
    ]);
    expect(units[0].branches).toEqual([]);
  });

  test("a gh stack based on the head of a PR in another gh stack is a joined branch of one unit", () => {
    const { units } = run([...ghStack([1, 2]), ...ghStack([20, 21], "h2")]);
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({
      root: 0,
      joined: [1],
      branches: [{ kind: "joined", parent: 2, prs: [20, 21], depth: 1, fork: 1, si: 1 }],
      threads: ["g20", "g21"],
    });
  });

  test("a virtual PR on a joined stack PR is one level deeper", () => {
    const { units } = run([...ghStack([1, 2]), ...ghStack([20, 21], "h2"), virtual("v", 30, "h21")]);
    expect(units[0].branches).toMatchObject([
      { kind: "joined", depth: 1, fork: 1 },
      { kind: "virtual", parent: 21, prs: [30], depth: 2, fork: 1 },
    ]);
  });

  test("a gh stack based on the default branch is its own unit", () => {
    const { units } = run([...ghStack([1, 2]), ...ghStack([20, 21], "main")]);
    expect(units.map((u) => [u.root, u.joined])).toEqual([
      [0, []],
      [1, []],
    ]);
  });

  test("a gh stack based on the head of a PR in no gh stack is its own unit, with no live entry", () => {
    const { units, live } = run([...ghStack([20, 21], "h10"), virtual("p", 10, "main")]);
    expect(units).toMatchObject([{ root: 0, joined: [], branches: [], threads: [] }]);
    expect(live.size).toBe(0);
  });

  test("a lower-numbered child of a chain PR starts its own chain, not a continuation after the tail", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      virtual("x1", 10, "h2"),
      virtual("x2", 12, "h10"),
      virtual("x0", 11, "h10"),
    ]);
    expect(units[0].branches).toMatchObject([
      { prs: [10, 11], depth: 1 },
      { parent: 10, prs: [12], depth: 2 },
    ]);
  });

  test("a joined stack stays joined after its bottom PR merges, through the entry of another open PR", () => {
    const first = run([...ghStack([1, 2]), ...ghStack([20, 21], "h2")]);
    expect([...first.live.keys()]).toEqual([prKey("github.com", "org/repo", 20), prKey("github.com", "org/repo", 21)]);
    const s2 = ghStack([20, 21], "main", { stackLayers: [21] }).filter((t) => t.id === "g21");
    const { units } = run([...ghStack([1, 2]), ...s2], first.live);
    expect(units[0].joined).toEqual([1]);
  });

  test("a parent known only by a layer head matches", () => {
    const { units } = run([...ghStack([1, 2, 3]).filter((t) => t.id === "g1"), virtual("v", 10, "h2")]);
    expect(units[0].branches).toMatchObject([{ parent: 2, fork: 1 }]);
  });

  test("a merged parent PR with its branch kept still matches", () => {
    const stack = ghStack([1, 2, 3]).filter((t) => t.id !== "g1");
    for (const t of stack) t.prs[0].stackLayers = [2, 3];
    const { units } = run([...stack, virtual("v", 10, "h1")]);
    expect(units[0].branches).toMatchObject([{ parent: 1, fork: 0 }]);
  });

  test("a PR on a merged virtual PR stays in the unit, whether the branch was deleted or kept", () => {
    const x1 = virtual("x1", 10, "h2", { state: "merged" });
    const deleted = run([...ghStack([1, 2]), virtual("x2", 11, "h2")]);
    const kept = run([...ghStack([1, 2]), x1, virtual("x2", 11, "h10")]);
    expect(deleted.units[0].threads).toEqual(["x2"]);
    expect(kept.units[0].threads).toEqual(["x2"]);
    expect(kept.units[0].branches).toMatchObject([{ parent: 2, prs: [10, 11], fork: 1 }]);
  });

  test("a stored link matches when the live base matches no PR head, and writes no live entry", () => {
    const stored: Links = new Map([[prKey("github.com", "org/repo", 10), 2]]);
    const { units, live } = run([...ghStack([1, 2]), virtual("v", 10, "main")], stored);
    expect(units[0].branches).toMatchObject([{ parent: 2, prs: [10] }]);
    expect(live.size).toBe(0);
  });

  test("a live base on a parent PR is a live entry and wins over a stored one", () => {
    const stored: Links = new Map([[prKey("github.com", "org/repo", 10), 1]]);
    const { units, live } = run([...ghStack([1, 2]), virtual("v", 10, "h2")], stored);
    expect(units[0].branches).toMatchObject([{ parent: 2 }]);
    expect([...live]).toEqual([[prKey("github.com", "org/repo", 10), 2]]);
  });

  test("a joined stack found only by a stored link of its bottom PR matches", () => {
    const stored: Links = new Map([[prKey("github.com", "org/repo", 20), 2]]);
    const { units, live } = run([...ghStack([1, 2]), ...ghStack([20, 21], "gone")], stored);
    expect(units[0].joined).toEqual([1]);
    expect(live.size).toBe(0);
  });

  test("branch threads sort by fork, then depth, then createdAt", () => {
    const at = (m: number) => ({ createdAt: `2026-11-12T08:0${m}:00.000Z` });
    const { units } = run([
      ...ghStack([1, 2]),
      virtual("late-on-2", 10, "h2", {}, at(1)),
      virtual("same-chain", 12, "h11", {}, at(6)),
      virtual("deep-on-1", 14, "h11", {}, at(0)),
      virtual("on-1", 11, "h1", {}, at(5)),
      virtual("early-on-2", 13, "h2", {}, at(0)),
    ]);
    expect(units[0].threads).toEqual(["on-1", "same-chain", "deep-on-1", "early-on-2", "late-on-2"]);
  });
});
