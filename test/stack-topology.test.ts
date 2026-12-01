import { describe, expect, test } from "bun:test";

import {
  buildLinearTree,
  buildTree,
  computeStacks,
  defaultRules,
  stackTopology,
  type BuildInput,
} from "../src/server/build-tree.ts";
import { decodeThread, type Pr, type Thread } from "../src/server/t3.ts";
import { matchUnits, prKey, STACK_SOURCES, type Links, type Stack } from "../src/server/virtual-stacks.ts";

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

/** A thread whose stack PRs are `ns`, in one repository. */
const stackThread = (id: string, ns: number[], repository = "org/repo", over: Partial<Thread> = {}) =>
  thread(
    id,
    ns.map((n) => pr(n, { repository, stackSlots: ns })),
    over,
  );

/** A gh stack: one thread per PR, each PR `n` has head `h<n>`; the bottom base is `main`. */
const ghStack = (ns: number[], prefix = "g", repository = "org/repo") =>
  ns.map((n, i) =>
    thread(`${prefix}${n}`, [
      pr(n, {
        repository,
        head: `h${n}`,
        base: i === 0 ? "main" : `h${ns[i - 1]}`,
        stackBase: "main",
        stackNumber: ns[0],
        stackLayers: ns,
        stackSlots: ns,
        stackHeads: ns.map((x) => `h${x}`),
      }),
    ]),
  );
const virtual = (
  id: string,
  n: number,
  base: string,
  createdAt = "2026-11-12T08:00:00.000Z",
  repository = "org/repo",
) => thread(id, [pr(n, { repository, head: `h${n}`, base })], { createdAt });

const view = (stacks: Stack[]) => stacks.map((s) => ({ threads: s.threads.map((t) => t.id), set: [...s.set] }));

describe("computeStacks index", () => {
  test("a bridge thread joins two older stacks and lands after a stack touched earlier", () => {
    const stacks = computeStacks([
      stackThread("a", [1, 2]),
      stackThread("b", [3, 4]),
      stackThread("x", [20, 21]),
      stackThread("c", [2, 3]),
    ]);
    expect(view(stacks)).toEqual([
      { threads: ["x"], set: [20, 21] },
      { threads: ["c", "a", "b"], set: [2, 3, 1, 4] },
    ]);
  });

  test("a later thread joins a merged stack through any of its numbers", () => {
    const stacks = computeStacks([stackThread("a", [1, 2]), stackThread("b", [2, 3]), stackThread("c", [3, 4])]);
    expect(view(stacks)).toEqual([{ threads: ["c", "b", "a"], set: [3, 4, 2, 1] }]);
  });

  test("stacks with the same PR numbers in other repositories stay apart", () => {
    const stacks = computeStacks([stackThread("a", [1, 2], "org/one"), stackThread("b", [1, 2], "org/two")]);
    expect(view(stacks).map((s) => s.threads)).toEqual([["a"], ["b"]]);
  });

  /** The quadratic reference merge. */
  const referenceMerge = (threads: Thread[]): Stack[] => {
    const repoOf = (t: Thread) => {
      const p = t.prs.find((x) => STACK_SOURCES.has(x.source) && x.state !== "closed");
      return p && `${p.host}\t${p.repository}`;
    };
    const members = (t: Thread) =>
      new Set([
        ...t.prs.filter((p) => STACK_SOURCES.has(p.source) && p.state === "open").map((p) => p.n),
        ...t.prs.filter((p) => STACK_SOURCES.has(p.source) && p.state !== "closed").flatMap((p) => p.stackSlots ?? []),
      ]);
    const stacks: Stack[] = [];
    for (const t of threads) {
      const s = members(t);
      if (s.size < 2) continue;
      const hit = stacks.filter((st) => repoOf(st.threads[0]) === repoOf(t) && [...st.set].some((n) => s.has(n)));
      const merged: Stack = { set: s, threads: [t], order: [], slots: [] };
      for (const h of hit) {
        stacks.splice(stacks.indexOf(h), 1);
        h.set.forEach((n) => s.add(n));
        merged.threads.push(...h.threads);
      }
      stacks.push(merged);
    }
    return stacks;
  };

  /** A seeded generator, so a failing pool repeats. */
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  const randomPool = (seed: number): Thread[] => {
    const next = rng(seed);
    const int = (n: number) => Math.floor(next() * n);
    const pick = <T>(xs: T[]) => xs[int(xs.length)];
    const repos = ["org/a", "org/b", "org/c"].slice(0, 1 + int(3));
    return Array.from({ length: 5 + int(40) }, (_, i) =>
      thread(
        `t${i}`,
        Array.from({ length: 1 + int(3) }, () =>
          pr(1 + int(25), {
            repository: pick(repos),
            source: pick(["created", "stack", "agent", "linked"]),
            state: pick<Pr["state"]>(["open", "open", "merged", "closed"]),
            stackSlots: next() < 0.6 ? Array.from({ length: 1 + int(4) }, () => 1 + int(25)) : null,
          }),
        ),
        { settledAt: next() < 0.3 ? "2026-11-12T09:00:00.000Z" : null },
      ),
    );
  };

  test("it gives the stacks of the merge loop on 200 random pools", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const pool = randomPool(seed);
      expect(view(computeStacks(pool))).toEqual(view(referenceMerge(pool)));
    }
  });

  test("800 disjoint stacks in one repository cost far less than the merge loop", () => {
    const pool = Array.from({ length: 800 }, (_, i) => stackThread(`t${i}`, [2 * i + 1, 2 * i + 2]));
    const best = (fn: () => unknown) => {
      fn();
      return Math.min(
        ...Array.from({ length: 3 }, () => {
          const start = performance.now();
          fn();
          return performance.now() - start;
        }),
      );
    };
    expect(best(() => computeStacks(pool)) * 5).toBeLessThan(best(() => referenceMerge(pool)));
  });
});

describe("matchUnits chain index", () => {
  const run = (threads: Thread[], stored: Links = new Map()) => matchUnits(computeStacks(threads), threads, stored);

  test("a thread on two chains is recorded in the first root only, and each unit lists its chain in order", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      ...ghStack([5, 6], "k", "org/other"),
      virtual("v10", 10, "h2", "2026-11-12T08:01:00.000Z"),
      thread(
        "x",
        [pr(11, { head: "h11", base: "h10" }), pr(11, { repository: "org/other", head: "h11", base: "h20" })],
        { createdAt: "2026-11-12T08:02:00.000Z" },
      ),
      virtual("w20", 20, "h6", "2026-11-12T08:05:00.000Z", "org/other"),
      virtual("w22", 22, "h11", "2026-11-12T08:03:00.000Z", "org/other"),
    ]);
    expect(units.map((u) => u.root)).toEqual([0, 1]);
    expect(units[0].threads).toEqual(["v10", "x"]);
    expect(units[1].threads).toEqual(["w22", "w20"]);
  });

  test("a thread with two open PRs of one chain key is listed once", () => {
    const { units } = run([
      ...ghStack([1, 2]),
      thread("y", [pr(10, { head: "h10", base: "h2" }), pr(10, { source: "agent", head: "h10", base: "h2" })]),
    ]);
    expect(units[0].threads).toEqual(["y"]);
    expect(units[0].branches).toMatchObject([{ prs: [10] }]);
  });

  test("a stored link keeps the thread of a PR whose base changed", () => {
    const stored: Links = new Map([[prKey("github.com", "org/repo", 10), 2]]);
    const { units } = run([...ghStack([1, 2]), virtual("v", 10, "gone")], stored);
    expect(units[0].threads).toEqual(["v"]);
  });
});

describe("one topology per flush", () => {
  const layer = (number: number) => ({ number, state: "open", headBranch: `h${number}` });
  const rawPr = (number: number, head: string, base: string, stack: object | null) => ({
    host: "github.com",
    repository: "org/repo",
    number,
    url: `https://github.com/org/repo/pull/${number}`,
    source: "created",
    linkedAt: "2026-11-12T08:00:00.000Z",
    snapshot: {
      state: "open",
      title: "x",
      headBranch: head,
      baseBranch: base,
      isDraft: false,
      updatedAt: null,
      syncedAt: "2026-11-12T08:00:00.000Z",
    },
    stack,
  });
  const gh = { base: "main", number: 1, layers: [layer(1), layer(2)] };
  const joined = { base: "h2", number: 2, layers: [layer(20), layer(21)] };
  const shell = (id: string, i: number, pullRequests: object[], over: Record<string, unknown> = {}) => ({
    id,
    projectId: "p1",
    title: `Thread ${id}`,
    providerInstanceId: "claudeAgent",
    branch: null,
    worktreePath: null,
    pullRequests,
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: id },
    forkedFrom: null,
    activeProviderThreadId: null,
    latestRunId: null,
    activeRunId: null,
    status: "idle",
    pendingRuntimeRequest: null,
    latestVisibleMessage: null,
    latestUserMessageAt: null,
    hasActionableProposedPlan: false,
    itemCount: 1,
    visibleItemCount: 1,
    createdAt: `2026-11-12T08:00:0${i}.000Z`,
    updatedAt: `2026-11-12T09:00:0${i}.000Z`,
    archivedAt: null,
    settledOverride: null,
    settledAt: null,
    deletedAt: null,
    ...over,
  });
  const done = { settledAt: "2026-11-12T09:30:00.000Z", settledOverride: "settled" };
  const raws = [
    shell("a", 1, [rawPr(1, "h1", "main", gh)], done),
    shell("b", 2, [rawPr(2, "h2", "h1", gh)]),
    shell("v", 3, [rawPr(10, "h10", "h2", null)]),
    shell("j1", 4, [rawPr(20, "h20", "h2", joined)], done),
    shell("j2", 5, [rawPr(21, "h21", "h20", joined)]),
    shell("s", 6, [rawPr(30, "h30", "main", null)], done),
  ];
  const links: Links = new Map([[prKey("github.com", "org/repo", 10), 2]]);
  const input = (settled: boolean): BuildInput => ({
    threads: raws.map((r) => decodeThread(r)!),
    projects: new Map([["p1", { title: "frontend", repo: "acme/frontend" }]]),
    spawnerOf: () => undefined,
    environmentId: "env-1",
    settled,
    now: Date.parse("2026-11-12T12:00:00.000Z"),
    links,
  });

  test("the topology holds the settled stack mates", () => {
    const base = input(false);
    const topology = stackTopology(base.threads, links);
    expect(topology.held.map((t) => t.id).toSorted()).toEqual(["a", "j1"]);
    expect(topology.units).toHaveLength(1);
  });

  test("a build with a given topology equals the build that computes its own", () => {
    for (const settled of [false, true]) {
      const base = input(settled);
      const given = { ...base, topology: stackTopology(base.threads, links) };
      expect(buildTree(given, defaultRules())).toEqual(buildTree(base, defaultRules()));
      expect(buildLinearTree(given, defaultRules())).toEqual(buildLinearTree(base, defaultRules()));
    }
  });
});
