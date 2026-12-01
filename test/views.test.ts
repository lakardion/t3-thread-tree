import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parseViews, viewsRoutes } from "../src/server/views.ts";
import type { SavedView } from "../src/shared/views.ts";

const base: SavedView = { id: "v1", name: "Failing", conditions: [{ facet: "checks", op: "is", values: ["failing"] }] };
const view = (over: object = {}) => ({ ...base, ...over });

describe("parseViews", () => {
  test("a valid list and an empty list pass", () => {
    expect(parseViews({ views: [view()] })).toEqual([view()]);
    expect(parseViews({ views: [] })).toEqual([]);
  });
  test("a 40-character name passes", () => {
    expect(parseViews({ views: [view({ name: "a".repeat(40) })] })).not.toBeNull();
  });
  test("a 40-emoji name passes", () => {
    expect(parseViews({ views: [view({ name: "😀".repeat(40) })] })).not.toBeNull();
  });
  const bad: [string, unknown][] = [
    ["empty name", { views: [view({ name: "" })] }],
    ["name with spaces at an end", { views: [view({ name: " x" })] }],
    ["41-character name", { views: [view({ name: "a".repeat(41) })] }],
    ["names equal with case ignored", { views: [view(), view({ id: "v2", name: "FAILING" })] }],
    ["repeated id", { views: [view(), view({ name: "Other" })] }],
    ["unknown facet", { views: [view({ conditions: [{ facet: "nope", op: "is", values: ["x"] }] })] }],
    ["bad op", { views: [view({ conditions: [{ facet: "status", op: "has", values: ["x"] }] })] }],
    ["empty values", { views: [view({ conditions: [{ facet: "status", op: "is", values: [] }] })] }],
    [
      "two conditions on one facet",
      {
        views: [
          view({
            conditions: [
              { facet: "status", op: "is", values: ["a"] },
              { facet: "status", op: "isNot", values: ["b"] },
            ],
          }),
        ],
      },
    ],
    ["id all", { views: [view({ id: "all" })] }],
    ["id needs", { views: [view({ id: "needs" })] }],
    ["missing views", {}],
  ];
  for (const [name, body] of bad) test(`rejects ${name}`, () => expect(parseViews(body)).toBeNull());
});

describe("/views", () => {
  const dir = mkdtempSync(join(tmpdir(), "views-"));
  const file = join(dir, "views");
  const routes = viewsRoutes(file)["/views"];
  const post = (body: string, type = "application/json") =>
    routes.POST(new Request("http://x/views", { method: "POST", body, headers: { "content-type": type } }));

  beforeEach(() => rmSync(file, { force: true }));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("POST then GET gives the same list", async () => {
    expect((await post(JSON.stringify({ views: [view()] }))).status).toBe(204);
    expect(await routes.GET().json()).toEqual({ views: [view()] });
  });
  test("a bad file gives no views", async () => {
    writeFileSync(file, "not json");
    expect(await routes.GET().json()).toEqual({ views: [] });
  });
  test("415 for a text body", async () => {
    expect((await post("{}", "text/plain")).status).toBe(415);
  });
  test("400 for a non-JSON body and for invalid views", async () => {
    expect((await post("nope")).status).toBe(400);
    expect((await post(JSON.stringify({ views: [view({ id: "all" })] }))).status).toBe(400);
  });
});
