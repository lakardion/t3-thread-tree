import { describe, expect, test } from "bun:test";

import { facetValues, matches, matchView, passes } from "../src/page/match.ts";
import type { Group, GroupKind, PrNode, Status, ThreadNode } from "../src/shared/tree.ts";
import { BUILT_IN_VIEWS, type Condition } from "../src/shared/views.ts";

const thread = (id: string, status: Status = "working", over: Partial<ThreadNode> = {}): ThreadNode => ({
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
  lastRun: null,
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
const pr = (over: Partial<PrNode> = {}): PrNode => ({
  repository: "o/r",
  n: 1,
  url: "u",
  state: "open",
  draft: false,
  checks: null,
  review: null,
  conflicting: false,
  title: null,
  head: null,
  base: null,
  stack: null,
  additions: null,
  deletions: null,
  changedFiles: null,
  labels: [],
  ...over,
});
const group = (
  id: string,
  threads: ThreadNode[] = [],
  groups: Group[] = [],
  kind: GroupKind = "project",
  stack?: string,
): Group => ({
  id,
  label: id,
  kind,
  ...(stack && { stack: { id: stack, total: 2, base: null } }),
  groups,
  threads,
});
const loose = (t: ThreadNode) => group(`t:${t.id}`, [t], [], "loose");
const run = (id: string, status: Status, children: ThreadNode[] = []): ThreadNode =>
  thread(id, status, { children, run: { runId: id, workflow: "w", state: "asks", steps: [], detail: null } });
const header = (id: string, children: ThreadNode[]): ThreadNode =>
  thread(id, "done", { children, map: { name: id, header: true, href: null } });

const p = group("p");
const is = (facet: Condition["facet"], ...values: string[]): Condition => ({ facet, op: "is", values });
const isNot = (facet: Condition["facet"], ...values: string[]): Condition => ({ facet, op: "isNot", values });
const [ALL, NEEDS] = BUILT_IN_VIEWS.map((v) => v.conditions);
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("facetValues", () => {
  test("reads a group facet with no project", () => {
    expect(facetValues(thread("a", "idle"), "status")).toEqual(["idle"]);
  });
  test("status merges failed with interrupted and working with starting and blocked", () => {
    const v = (s: Status) => facetValues(thread("a", s), "status", p);
    expect([v("interrupted"), v("failed")]).toEqual([["failed"], ["failed"]]);
    expect([v("starting"), v("blocked"), v("working")]).toEqual([["working"], ["working"], ["working"]]);
    expect([v("idle"), v("snoozed"), v("done")]).toEqual([["idle"], ["snoozed"], ["done"]]);
  });

  test("stack is pr, the branch kind, or none", () => {
    const branch = { pos: 1, total: 2, parent: 1, chain: 1, depth: 1, at: 0 };
    expect(facetValues(thread("a", "idle", { stack: { pos: 2, total: 3 } }), "stack", p)).toEqual(["pr"]);
    expect(facetValues(thread("a", "idle", { branch: { kind: "virtual", ...branch } }), "stack", p)).toEqual([
      "virtual",
    ]);
    expect(facetValues(thread("a", "idle", { branch: { kind: "joined", ...branch } }), "stack", p)).toEqual(["joined"]);
    expect(facetValues(thread("a"), "stack", p)).toEqual(["none"]);
  });

  test("bottom is yes at position 1 of a gh stack or a branch, else no", () => {
    const branch = { kind: "virtual" as const, total: 2, parent: 1, chain: 1, depth: 1, at: 0 };
    const b = (t: ThreadNode) => facetValues(t, "bottom", p);
    expect(b(thread("a", "idle", { stack: { pos: 1, total: 2 } }))).toEqual(["yes"]);
    expect(b(thread("a", "idle", { branch: { ...branch, pos: 1 } }))).toEqual(["yes"]);
    expect(b(thread("a", "idle", { stack: { pos: 2, total: 2 } }))).toEqual(["no"]);
    expect(b(thread("a", "idle", { stack: { pos: null, total: 2 } }))).toEqual(["no"]);
    expect(b(thread("a"))).toEqual(["no"]);
  });

  test("PR facets read each own PR, and a thread with no PR has the none values", () => {
    const t = thread("a", "idle", {
      prs: [
        pr({ draft: true, checks: "failing", review: "approved" }),
        pr({ state: "merged", draft: true, checks: "passing", conflicting: true }),
      ],
    });
    expect(facetValues(t, "pr", p)).toEqual(["draft", "merged"]);
    expect(facetValues(t, "checks", p)).toEqual(["failing", "passing"]);
    expect(facetValues(t, "review", p)).toEqual(["approved", "none"]);
    expect(facetValues(t, "conflicts", p)).toEqual(["conflicting"]);
    const none = thread("b");
    expect(["pr", "checks", "review", "label"].map((f) => facetValues(none, f as Condition["facet"], p))).toEqual([
      ["none"],
      ["none"],
      ["none"],
      ["none"],
    ]);
    expect(facetValues(none, "conflicts", p)).toEqual(["clean"]);
  });

  test("label lists the watched label names of all PRs once", () => {
    const l = (name: string) => ({ name, color: null });
    const t = thread("a", "idle", { prs: [pr({ labels: [l("x"), l("y")] }), pr({ labels: [l("x")] })] });
    expect(facetValues(t, "label", p)).toEqual(["x", "y"]);
  });

  test("t3, linear, key and thread", () => {
    const t = thread("a", "idle", {
      t3Project: { id: "t3p", label: "T" },
      linear: { project: { id: "lp", name: "L", url: "u" }, milestone: null },
      key: "TIB-1",
      review: true,
    });
    expect(["t3", "linear", "key", "thread"].map((f) => facetValues(t, f as Condition["facet"], p))).toEqual([
      ["t3p"],
      ["lp"],
      ["TIB-1"],
      ["yes"],
    ]);
    expect(["t3", "linear", "key", "thread"].map((f) => facetValues(thread("b"), f as Condition["facet"], p))).toEqual([
      ["p"],
      ["none"],
      ["none"],
      ["no"],
    ]);
  });

  test("a run node has its status, its t3 project and key, and the none value of the rest", () => {
    const r = { ...run("r", "needs-input"), key: "K-1", t3Project: { id: "t3p", label: "T" } };
    const f = (facet: Condition["facet"]) => facetValues(r, facet, p);
    const noisy = { ...r, linear: { project: { id: "lp", name: "L", url: "u" }, milestone: null }, review: true };
    expect(["linear", "thread", "label"].map((x) => facetValues(noisy, x as Condition["facet"], p))).toEqual([
      ["none"],
      ["no"],
      ["none"],
    ]);
    expect([f("status"), f("t3"), f("key")]).toEqual([["needs-input"], ["t3p"], ["K-1"]]);
    expect([f("pr"), f("checks"), f("stack"), f("bottom"), f("conflicts")]).toEqual([
      ["none"],
      ["none"],
      ["none"],
      ["no"],
      ["clean"],
    ]);
  });
});

describe("passes", () => {
  test("is passes on one shared value, isNot on none", () => {
    expect(passes(is("pr", "open", "draft"), ["merged", "draft"])).toBe(true);
    expect(passes(is("pr", "open"), ["merged"])).toBe(false);
    expect(passes(isNot("pr", "open"), ["merged", "open"])).toBe(false);
    expect(passes(isNot("pr", "open"), ["merged"])).toBe(true);
  });
});

describe("matches", () => {
  test("ANDs the conditions, ORs inside one, and matches all with none", () => {
    const t = thread("a", "needs-input", { review: true });
    expect(matches(t, [], p)).toBe(true);
    expect(matches(t, [is("status", "needs-input", "done"), is("thread", "yes")], p)).toBe(true);
    expect(matches(t, [is("status", "needs-input"), is("thread", "no")], p)).toBe(false);
  });

  test("a settled thread, a held row, and a Lineage or Map header never match", () => {
    expect(matches(thread("a", "working", { settled: true }), [], p)).toBe(false);
    expect(matches(thread("a", "working", { held: true }), [], p)).toBe(false);
    expect(matches(header("h", []), [], p)).toBe(false);
  });

  test("a run node is tested on its own facets", () => {
    expect(matches(run("r", "needs-input"), NEEDS, p)).toBe(true);
    expect(matches(run("r", "working"), NEEDS, p)).toBe(false);
  });
});

describe("matchView", () => {
  test("a stack run with one matching member stays whole, and a run with none drops", () => {
    const s1 = group("g1", [thread("a", "working")], [], "stack", "s");
    const s2 = group("g2", [thread("b", "your-turn")], [], "stack", "s");
    const s3 = group("g3", [thread("c", "working")], [], "stack", "u");
    const { projects, matched } = matchView([group("p", [], [s1, s2, s3])], NEEDS);
    expect(ids(projects[0].groups)).toEqual(["g1", "g2"]);
    expect(projects[0].groups[0]).toBe(s1);
    expect([...matched]).toEqual(["b"]);
  });

  test("a loose thread stays whole through a matching subthread", () => {
    const top = thread("a", "working", { children: [thread("b", "working"), thread("c", "needs-input")] });
    const { projects, matched } = matchView([group("p", [], [loose(top), loose(thread("d", "working"))])], NEEDS);
    expect(ids(projects[0].groups)).toEqual(["t:a"]);
    expect(projects[0].groups[0].threads[0]).toBe(top);
    expect([...matched]).toEqual(["c"]);
  });

  test("a Lineage group stays whole from its header through a matching member", () => {
    const head = header("h", [thread("m1", "working"), thread("m2", "your-turn")]);
    const { projects, matched } = matchView([group("p", [head])], NEEDS);
    expect(projects[0].threads[0]).toBe(head);
    expect([...matched]).toEqual(["m2"]);
    expect(matchView([group("p", [header("h", [thread("m", "working")])])], NEEDS).projects).toEqual([]);
  });

  test("a run row matches on its own status with no waiting step thread", () => {
    const r = run("r", "needs-input", [thread("s", "working")]);
    const out = matchView([group("p", [r])], NEEDS);
    expect(ids(out.projects[0].threads)).toEqual(["r"]);
    expect([...out.matched]).toEqual(["r"]);
  });

  test("a project, a nested group and a milestone with no matched block drop", () => {
    const tree = [
      group("p1", [], [group("g", [thread("a", "working")], [], "milestone")]),
      group("p2", [], [group("g2", [thread("b", "your-turn")], [], "milestone"), group("g3", [thread("c", "idle")])]),
    ];
    const { projects } = matchView(tree, NEEDS);
    expect(ids(projects)).toEqual(["p2"]);
    expect(ids(projects[0].groups)).toEqual(["g2"]);
  });

  test("All drops a snoozed-only block and keeps a snoozed row inside a matched block", () => {
    const parent = thread("a", "working", { children: [thread("b", "snoozed")] });
    const out = matchView([group("p", [parent, thread("c", "snoozed")])], ALL);
    expect(ids(out.projects[0].threads)).toEqual(["a"]);
    expect(out.projects[0].threads[0].children[0].id).toBe("b");
    expect([...out.matched]).toEqual(["a"]);
  });

  test("a run node under a Linear group takes the t3 project of its own data", () => {
    const r = { ...run("r", "working"), t3Project: { id: "t3p", label: "T" } };
    const linearP = group("lp", [], [group("m", [r], [], "milestone")], "linear-project");
    expect([...matchView([linearP], [is("t3", "t3p")]).matched]).toEqual(["r"]);
    expect([...matchView([linearP], [is("t3", "other")]).matched]).toEqual([]);
  });
});
