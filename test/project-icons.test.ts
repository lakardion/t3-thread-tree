import { describe, expect, test } from "bun:test";

import { drawIcon, projectIcons } from "../src/server/project-icons.ts";
import type { IconImage, Project } from "../src/server/t3.ts";

const img = (s: string): IconImage => ({ bytes: new TextEncoder().encode(s), type: "image/png" });
const fav: Project = { title: "a", repo: null, path: "/a" };

describe("drawIcon", () => {
  const folder = drawIcon({ kind: "lucide", name: "folder-code", color: "gray" });
  test.each([
    ["an emoji with markup", { kind: "emoji", emoji: "<b>" }, ["&lt;b&gt;", 'font-size="12.8"']],
    ["a one-letter monogram", { kind: "monogram", text: "A", color: "blue" }, ['textLength="6"', 'rx="4"']],
    ["a two-letter monogram", { kind: "monogram", text: "AB", color: "blue" }, ['textLength="12"', ">AB<"]],
  ] as const)("%s", (_, icon, parts) => {
    const svg = drawIcon(icon);
    for (const part of parts) expect(svg).toContain(part);
  });
  test.each(["code-2", "github"])("%s draws its own icon, not the folder", (name) => {
    const svg = drawIcon({ kind: "lucide", name, color: "red" });
    expect(svg).toContain(`stroke="#ef4444"`);
    expect(svg).not.toBe(drawIcon({ kind: "lucide", name: "folder-code", color: "red" }));
  });
  test("an unknown name draws the folder", () => {
    expect(drawIcon({ kind: "lucide", name: "no-such-icon", color: "gray" })).toBe(folder);
  });
});

describe("projectIcons", () => {
  const setup = (answer: () => Promise<IconImage | null>) => {
    const t = { now: 0, fetches: 0, changes: 0 };
    const store = projectIcons({
      fetch: () => (t.fetches++, answer()),
      onChange: () => t.changes++,
      now: () => t.now,
    });
    return { t, store };
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));

  test("a custom icon needs no fetch", () => {
    const { t, store } = setup(() => Promise.resolve(null));
    store.sync(new Map([["p", { ...fav, icon: { kind: "emoji", emoji: "x" } }]]));
    expect([t.fetches, Object.keys(store.urls())]).toEqual([0, ["p"]]);
  });

  test("a favicon calls onChange once, then refreshes every 600 s and reports only changed bytes", async () => {
    const { t, store } = setup(() => Promise.resolve(img("one")));
    const projects = new Map([["p", fav]]);
    store.sync(projects);
    await settle();
    expect([t.fetches, t.changes, store.urls().p]).toEqual([1, 1, expect.stringMatching(/^\/project-icon\?id=p&v=/)]);
    t.now = 599_999;
    store.sync(projects);
    t.now = 600_000;
    store.sync(projects);
    await settle();
    expect([t.fetches, t.changes]).toEqual([2, 1]);
  });

  test("an error keeps the image and retries after 60 s", async () => {
    let fail = false;
    const { t, store } = setup(() => (fail ? Promise.reject(new Error("x")) : Promise.resolve(img("one"))));
    const projects = new Map([["p", fav]]);
    store.sync(projects);
    await settle();
    const url = store.urls().p;
    fail = true;
    t.now = 600_000;
    store.sync(projects);
    await settle();
    t.now = 659_999;
    store.sync(projects);
    t.now = 660_000;
    store.sync(projects);
    await settle();
    expect([t.fetches, store.urls().p]).toEqual([3, url]);
  });

  test("an answer for an old key is dropped, and a removed project loses its URL", async () => {
    const done: ((i: IconImage) => void)[] = [];
    const { t, store } = setup(() => new Promise((r) => done.push(r)));
    store.sync(new Map([["p", fav]]));
    store.sync(new Map([["p", { ...fav, path: "/b" }]]));
    done[0](img("old"));
    await settle();
    expect(t.changes).toBe(0);
    store.sync(new Map([["p", { ...fav, icon: { kind: "emoji", emoji: "x" } }]]));
    store.sync(new Map());
    expect(store.urls()).toEqual({});
  });

  test("the route answers 400, 404 and 200 with type and CSP", async () => {
    const { store } = setup(() => Promise.resolve(img("one")));
    store.sync(new Map([["p", fav]]));
    await settle();
    const get = (q: string) => store.routes["/project-icon"].GET(new Request(`http://x/project-icon${q}`));
    expect([get("").status, get("?id=zz").status]).toEqual([400, 404]);
    const ok = get("?id=p");
    expect([ok.status, ok.headers.get("content-type")]).toEqual([200, "image/png"]);
    expect(ok.headers.get("content-security-policy")).toContain("sandbox");
    const v = store.urls().p.split("v=")[1];
    expect(get(`?id=p&v=${v}`).headers.get("cache-control")).toContain("immutable");
    expect([ok.headers.get("cache-control"), get("?id=p&v=old").headers.get("cache-control")]).toEqual([
      "no-store",
      "no-store",
    ]);
  });
});
