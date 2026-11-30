import { describe, expect, test } from "bun:test";

import { railGroups, railRuns } from "../src/page/map-group.tsx";
import type { ThreadNode } from "../src/shared/tree.ts";

const node = (id: string, rail?: string) =>
  ({ id, title: id, key: null, children: [], rail: rail ? { id: rail } : undefined }) as unknown as ThreadNode;
const ids = (runs: ThreadNode[][]) => runs.map((r) => r.map((c) => c.id));

describe("railRuns", () => {
  test("consecutive rows with one rail id share a run", () =>
    expect(ids(railRuns([node("a", "s1"), node("b", "s1")]))).toEqual([["a", "b"]]));

  test("a row with no rail breaks a run", () =>
    expect(ids(railRuns([node("a", "s1"), node("x"), node("b", "s1")]))).toEqual([["a"], ["x"], ["b"]]));

  test("two rail ids give two runs", () =>
    expect(ids(railRuns([node("a", "s1"), node("b", "s2")]))).toEqual([["a"], ["b"]]));

  test("a single rail row stays a run of one", () => expect(ids(railRuns([node("a", "s1")]))).toEqual([["a"]]));
});

describe("railGroups", () => {
  test("one stack group per member, under the parent id", () => {
    const run = [node("a", "s1"), node("b", "s1")];
    const groups = railGroups("p", run);
    expect(groups.map((g) => g.id)).toEqual(["p:a", "p:b"]);
    expect(groups.every((g) => g.kind === "stack")).toBe(true);
    expect(groups[0].threads).toEqual([run[0]]);
  });
});
