import { describe, expect, test } from "bun:test";

import { findRoutes } from "../src/server/find.ts";
import { find, hits } from "../src/shared/find.ts";
import type { Group, ThreadNode } from "../src/shared/tree.ts";

const thread = (
  id: string,
  o: { title?: string; key?: string; branch?: string; prs?: number[]; settled?: boolean } = {},
  children: ThreadNode[] = [],
): ThreadNode =>
  ({
    id,
    title: o.title ?? id,
    key: o.key ?? null,
    settled: o.settled ?? false,
    prs: (o.prs ?? []).map((n) => ({ n })),
    detail: { branch: o.branch ?? null },
    children,
  }) as unknown as ThreadNode;
const branch = (id: string, threads: ThreadNode[] = [], groups: Group[] = []): Group => ({
  id,
  label: id,
  kind: "project",
  groups,
  threads,
});
const ids = (list: { t: ThreadNode }[]) => list.map((h) => h.t.id);

const list = hits([
  branch(
    "alpha",
    [],
    [branch("g", [thread("a", { title: "Fix login", key: "TIB-1", branch: "fix/auth", prs: [123] })])],
  ),
  branch("beta", [
    thread("b", { title: "Prelogin cleanup", key: "TIB-22" }, [thread("c", { title: "Child task" })]),
    thread("d", { title: "Login page", key: "MOR-5", prs: [456, 7] }),
  ]),
]);

describe("hits", () => {
  test("lists threads in tree order with project and parent", () => {
    expect(ids(list)).toEqual(["a", "b", "c", "d"]);
    expect(list.map((h) => h.project)).toEqual(["alpha", "beta", "beta", "beta"]);
    expect(list.map((h) => h.parent)).toEqual([null, null, "Prelogin cleanup", null]);
  });
});

describe("hits and a Map header", () => {
  test("a header is not a hit; its members keep the parent of the header", () => {
    const header = { ...thread("h"), map: { name: "m", header: true, href: null } };
    const head = thread("t", {}, [{ ...header, children: [thread("m1")] }]);
    const out = hits([branch("p", [head])]);
    expect(ids(out)).toEqual(["t", "m1"]);
    expect(out.map((h) => h.parent)).toEqual([null, "t"]);
  });
});

describe("find fields", () => {
  test.each([
    ["fix login", ["a"]],
    ["tib-22", ["b"]],
    ["beta", ["b", "c", "d"]],
    ["fix/auth", ["a"]],
    ["#123", ["a"]],
    ["123", ["a"]],
    ["456", ["d"]],
  ])("%s", (q, want) => expect(ids(find(list, q)).toSorted()).toEqual(want));
  test("is case-insensitive", () => expect(ids(find(list, "FIX LOGIN"))).toEqual(["a"]));
  test("12 matches PR 123", () => expect(ids(find(list, "12"))).toEqual(["a"]));
  test("needs every word", () => {
    expect(ids(find(list, "login mor"))).toEqual(["d"]);
    expect(find(list, "login nothing")).toEqual([]);
  });
  test("an empty or blank query matches nothing", () => {
    expect(find(list, "")).toEqual([]);
    expect(find(list, "  ")).toEqual([]);
  });
});

describe("find order", () => {
  test("a title-word start ranks before a match inside a word", () => {
    expect(ids(find(list, "login"))).toEqual(["a", "d", "b"]);
  });
  test("an issue key match ranks before a match in another field", () => {
    const l = hits([branch("p", [thread("x", { title: "tib work" }), thread("y", { title: "other", key: "TIB-9" })])]);
    expect(ids(find(l, "tib"))).toEqual(["x", "y"]);
    const k = hits([
      branch("p", [thread("x", { title: "a-tib", branch: "tib" }), thread("y", { title: "xtib", key: "TIB-9" })]),
    ]);
    expect(ids(find(k, "tib"))).toEqual(["x", "y"]);
  });
  test("ties keep tree order", () => {
    const l = hits([branch("p", [thread("x", { title: "Same" }), thread("y", { title: "Same" })])]);
    expect(ids(find(l, "same"))).toEqual(["x", "y"]);
  });
});

describe("GET /find", () => {
  const tree = [
    branch("p", [
      thread("live", { title: "Fix live" }),
      thread("old", { title: "Fix old", settled: true }, [thread("kid", { title: "Fix kid", settled: true })]),
    ]),
  ];
  const settledHits = hits(tree)
    .filter((h) => h.t.settled)
    .map((h) => ({ ...h, t: { ...h.t, children: [] } }));
  const run = (q: string) => {
    const found = find(settledHits, q);
    return { hits: found.slice(0, 1), total: found.length };
  };
  const { GET } = findRoutes(run)["/find"];
  const get = async (url: string) =>
    (await GET(new Request(`http://x${url}`)).json()) as { hits: { t: ThreadNode }[]; total: number };
  test("returns the settled matches without children, and the total", async () => {
    const out = await get("/find?q=fix");
    expect(ids(out.hits)).toEqual(["old"]);
    expect(out.hits[0].t.children).toEqual([]);
    expect(out.total).toBe(2);
  });
  test("applies the match", async () => expect(ids((await get("/find?q=kid")).hits)).toEqual(["kid"]));
  test("gives no hits for a blank or missing q", async () => {
    expect(await get("/find?q=%20")).toEqual({ hits: [], total: 0 });
    expect(await get("/find")).toEqual({ hits: [], total: 0 });
  });
});

describe("the cap", () => {
  test("a projection with 60 settled matches returns 50 and a total of 60", async () => {
    const many = Array.from({ length: 60 }, (_, i) => thread(`s${i}`, { title: `Fix ${i}`, settled: true }));
    const settledHits = hits([branch("p", many)]);
    const { GET } = findRoutes((q) => {
      const found = find(settledHits, q);
      return { hits: found.slice(0, 50), total: found.length };
    })["/find"];
    const out = (await GET(new Request("http://x/find?q=fix")).json()) as { hits: unknown[]; total: number };
    expect(out.hits).toHaveLength(50);
    expect(out.total).toBe(60);
  });
});

describe("hits with a Linear tree", () => {
  test("the project field is the T3 project of the thread, nested threads included", () => {
    const t = (id: string, label: string, children: ThreadNode[] = []): ThreadNode => ({
      ...thread(id, {}, children),
      t3Project: { id: `p:${label}`, label },
    });
    const got = hits([branch("lp:x", [], [branch("lm:m", [t("a", "frontend", [t("b", "backend")])])])]);
    expect(got.map((h) => h.project)).toEqual(["frontend", "backend"]);
    expect(find(got, "backend").map((h) => h.t.id)).toEqual(["b"]);
  });
});
