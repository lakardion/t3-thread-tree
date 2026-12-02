import { describe, expect, test } from "bun:test";

import { ALL, type ActiveView } from "../src/page/active-view.ts";
import {
  facetOptions,
  letsThrough,
  linearParams,
  setCondition,
  tweakFacets,
  tweakText,
  valueCounts,
} from "../src/page/filter.ts";
import type { Rule } from "../src/page/prefs.ts";
import type { Group, GroupKind, LinearKeyState, PrNode, Status, ThreadNode } from "../src/shared/tree.ts";
import { BUILT_IN_VIEWS, FACETS, type Condition, type FacetId, type View } from "../src/shared/views.ts";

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
const group = (id: string, threads: ThreadNode[] = [], kind: GroupKind = "project"): Group => ({
  id,
  label: id.toUpperCase(),
  kind,
  groups: [],
  threads,
});
const is = (facet: FacetId, ...values: string[]): Condition => ({ facet, op: "is", values });
const isNot = (facet: Condition["facet"], ...values: string[]): Condition => ({ facet, op: "isNot", values });
const keysOf = (facet: "status" | "pr") => FACETS[facet].values!.map((v) => v.key);

const [ALL_VIEW] = BUILT_IN_VIEWS;
const prView: View = { id: "v", name: "v", conditions: [isNot("pr", "merged")] };
const on = (a: ActiveView, view: View, facet: "status" | "pr", c: Condition | null) =>
  setCondition(a, view, facet, c, keysOf(facet));

describe("linearParams", () => {
  const base = {
    group: "none",
    conditions: [] as Condition[],
    linearKey: "ok" as LinearKeyState | undefined,
    menuOpened: false,
  };
  test("sends nothing without a reason", () => {
    expect(linearParams(base)).toEqual({ data: false, tree: false });
  });
  test("Group by Linear project sends the data and the tree", () => {
    expect(linearParams({ ...base, group: "linear" })).toEqual({ data: true, tree: true });
  });
  test("Group by Linear project with no key falls back to the T3 tree", () => {
    expect(linearParams({ ...base, group: "linear", linearKey: "no-key" })).toEqual({ data: false, tree: false });
  });
  test("Group by Linear project with a rejected key still sends the data", () => {
    expect(linearParams({ ...base, group: "linear", linearKey: "rejected" })).toEqual({ data: true, tree: true });
  });
  test("a Linear project condition sends the data only", () => {
    expect(linearParams({ ...base, group: "t3", conditions: [is("linear", "p")] })).toEqual({
      data: true,
      tree: false,
    });
  });
  test("an open Filter menu sends the data only", () => {
    expect(linearParams({ ...base, menuOpened: true })).toEqual({ data: true, tree: false });
  });
  test("a condition or an open menu sends no data unless the key works", () => {
    for (const linearKey of ["no-key", "rejected", undefined] as (LinearKeyState | undefined)[])
      expect(linearParams({ ...base, linearKey, menuOpened: true, conditions: [is("linear", "p")] }).data).toBe(false);
  });
});

describe("setCondition", () => {
  test("ticking a value back off leaves no tweak", () => {
    const off = on(ALL, ALL_VIEW, "status", null);
    expect(off.tweaks).toEqual([{ facet: "status", condition: null }]);
    expect(on(off, ALL_VIEW, "status", isNot("status", "snoozed")).tweaks).toEqual([]);
  });

  test("on a one-value facet, 'is not snoozed' and 'is all but snoozed' are one filter", () => {
    const but = keysOf("status").filter((k) => k !== "snoozed");
    expect(on(ALL, ALL_VIEW, "status", is("status", ...but)).tweaks).toEqual([]);
  });

  test("on a many-value facet, the same pair is a tweak", () => {
    const others = keysOf("pr").filter((k) => k !== "merged");
    const a = on(ALL, prView, "pr", is("pr", ...others));
    expect(a.tweaks).toEqual([{ facet: "pr", condition: is("pr", ...others) }]);
    expect(on(a, prView, "pr", isNot("pr", "merged")).tweaks).toEqual([]);
  });

  test("a facet the view does not hold gets a tweak, and removing it drops the tweak", () => {
    const a = on(ALL, ALL_VIEW, "pr", is("pr", "open"));
    expect(tweakFacets(a)).toEqual(["pr"]);
    expect(on(a, ALL_VIEW, "pr", null).tweaks).toEqual([]);
  });

  test("an empty value list removes the condition", () => {
    const a = on(ALL, ALL_VIEW, "status", isNot("status"));
    expect(a.tweaks).toEqual([{ facet: "status", condition: null }]);
  });

  test("values keep the option order and the tweak keeps its place", () => {
    const a = on(ALL, ALL_VIEW, "pr", is("pr", "none", "draft"));
    expect(a.tweaks[0].condition?.values).toEqual(["draft", "none"]);
    const b = on(
      { id: "all", tweaks: [...a.tweaks, { facet: "status", condition: null }] },
      ALL_VIEW,
      "pr",
      is("pr", "open"),
    );
    expect(tweakFacets(b)).toEqual(["pr", "status"]);
  });
});

describe("tweakText", () => {
  const options = FACETS.status.values!;
  const text = (c?: Condition) => tweakText(isNot("status", "snoozed"), c, options);
  test("names the values shown and hidden", () => {
    expect(text(undefined)).toBe("Snoozed shown");
    expect(text(isNot("status", "snoozed", "idle"))).toBe("Idle hidden");
    expect(text(isNot("status"))).toBe("Snoozed shown");
    expect(text(isNot("status", "idle"))).toBe("Snoozed shown, Idle hidden");
  });
  test("counts the rest after the first value", () => {
    expect(text(isNot("status", "idle", "done", "snoozed"))).toBe("Idle +1 hidden");
  });
});

describe("letsThrough", () => {
  test("no condition lets every key through", () => {
    expect(letsThrough(undefined, ["a", "b"])).toEqual(["a", "b"]);
    expect(letsThrough(is("status", "a"), ["a", "b"])).toEqual(["a"]);
    expect(letsThrough(isNot("status", "a"), ["a", "b"])).toEqual(["b"]);
  });
});

describe("valueCounts", () => {
  const rows = [
    thread("a", "working"),
    thread("b", "idle", { settled: true }),
    thread("c", "idle", { held: true }),
    thread("d", "idle", { prs: [pr({ state: "merged" }), pr({ state: "open" })] }),
  ];
  const projects = [group("p", rows)];

  test("skips settled and held rows and counts a thread once for each value", () => {
    const n = valueCounts("status", projects, []);
    expect(n.get("working")).toBe(1);
    expect(n.get("idle")).toBe(1);
    const prs = valueCounts("pr", projects, []);
    expect([prs.get("merged"), prs.get("open"), prs.get("none")]).toEqual([1, 1, 1]);
  });

  test("ignores the condition of the facet itself and applies the others", () => {
    const n = valueCounts("status", projects, [is("status", "done"), is("pr", "merged")]);
    expect([...n]).toEqual([["idle", 1]]);
  });
});

describe("facetOptions", () => {
  const rules: Rule[] = [
    { id: "lineage", on: true },
    { id: "review", on: true },
    { id: "stack", on: true },
  ];
  const l = (name: string) => ({ name, color: null });
  const lp = (id: string) => ({ project: { id, name: id.toUpperCase(), url: "u" }, milestone: null });
  const projects = [
    group("p1", [thread("a", "working", { key: "B-2", linear: lp("x"), prs: [pr({ labels: [l("Hot")] })] })]),
    group("p2", [thread("b", "working", { key: "A-1", linear: lp("y") }), thread("c")]),
  ];
  const keys = (facet: FacetId, held: string[] = [], rs = rules) =>
    facetOptions(facet, projects, ["Hot", "Cold"], rs, held).map((o) => o.key);

  test("a fixed facet lists its values", () => {
    expect(keys("status")).toEqual(FACETS.status.values!.map((v) => v.key));
    expect(keys("bottom")).toEqual(["yes", "no"]);
  });
  test("Stack drops Virtual and Joined while the PR stack rule is off", () => {
    expect(keys("stack", [], [{ id: "stack", on: false }])).toEqual(["pr", "none"]);
  });
  test("T3 project lists the project groups in the order seen", () => {
    expect(facetOptions("t3", projects, [], rules)).toEqual([
      { key: "p1", label: "P1" },
      { key: "p2", label: "P2" },
    ]);
  });
  test("T3 project reads t3Project in the Linear tree", () => {
    const tree = [group("x", [thread("a", "working", { t3Project: { id: "p9", label: "Nine" } })], "linear-project")];
    expect(facetOptions("t3", tree, [], rules)).toEqual([{ key: "p9", label: "Nine" }]);
  });
  test("Linear project lists the projects, then No project", () => {
    expect(facetOptions("linear", projects, [], rules)).toEqual([
      { key: "x", label: "X" },
      { key: "y", label: "Y" },
      { key: "none", label: "No project" },
    ]);
  });
  test("Issue key sorts the keys, then No key", () => {
    expect(keys("key")).toEqual(["A-1", "B-2", "none"]);
  });
  test("Watched label lists the Settings names in lower case, then None", () => {
    expect(facetOptions("label", projects, ["Hot", "Cold"], rules)).toEqual([
      { key: "hot", label: "Hot" },
      { key: "cold", label: "Cold" },
      { key: "none", label: "None" },
    ]);
  });
  test("a value that a condition holds and no list has goes last, labelled by its key", () => {
    expect(facetOptions("t3", projects, [], rules, ["gone"]).at(-1)).toEqual({ key: "gone", label: "gone" });
  });
});
