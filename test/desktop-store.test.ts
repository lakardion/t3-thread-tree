import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  appendCrash,
  parseBadgeImage,
  parseBounds,
  parseNeedsYou,
  parseNotify,
  parseOpenNext,
  parsePageCrash,
  parseSettings,
  parseUpNext,
  readJson,
  writeJson,
} from "../src/desktop/store.ts";

const screens = [
  { x: 0, y: 0, width: 1000, height: 800 },
  { x: 1000, y: 0, width: 1000, height: 800 },
];

describe("parseSettings", () => {
  test("defaults when empty", () => {
    expect(parseSettings(undefined)).toEqual({ muted: false });
  });
  test("keeps a boolean", () => {
    expect(parseSettings({ muted: true })).toEqual({ muted: true });
  });
  test("takes the default for a wrong type", () => {
    expect(parseSettings({ muted: "yes" })).toEqual({ muted: false });
  });
});

describe("parseNotify", () => {
  const thread = { kind: "thread", threadId: "t", environmentId: "e", title: "T", status: "failed" } as const;
  test("round-trips events and drops extra fields", () => {
    expect(
      parseNotify([
        { ...thread, extra: 1 },
        { kind: "summary", count: 3, extra: 1 },
      ]),
    ).toEqual([thread, { kind: "summary", count: 3 }]);
    expect(parseNotify([])).toEqual([]);
  });
  test("round-trips a run event", () => {
    const run = {
      kind: "run",
      id: "q:r:n",
      status: "run-question",
      title: "Q",
      url: "http://t3/workflows?run=r",
    } as const;
    expect(parseNotify([{ ...run, extra: 1 }])).toEqual([run]);
    expect(parseNotify([{ ...run, status: "failed" }])).toBeNull();
    expect(parseNotify([{ ...run, url: undefined }])).toBeNull();
  });
  test("rejects bad input", () => {
    const bad: unknown[] = [
      "x",
      Array.from({ length: 11 }, () => thread),
      [{ ...thread, kind: "other" }],
      [{ ...thread, status: "working" }],
      [{ ...thread, title: 1 }],
      [{ kind: "summary", count: 0 }],
      [{ kind: "summary", count: 1.5 }],
    ];
    for (const raw of bad) expect(parseNotify(raw)).toBeNull();
  });
});

describe("parseOpenNext", () => {
  test("accepts a string and null", () => {
    expect(parseOpenNext("Title")).toBe("Title");
    expect(parseOpenNext(null)).toBeNull();
  });
  test("rejects a number and a too-long string", () => {
    expect(parseOpenNext(1)).toBeUndefined();
    expect(parseOpenNext("x".repeat(501))).toBeUndefined();
  });
});

describe("parseBadgeImage", () => {
  const prefix = "data:image/png;base64,";
  const url = (n: number) => prefix + "A".repeat(n - prefix.length);
  test("accepts a PNG data URL and null", () => {
    expect(parseBadgeImage(`${prefix}iVBORw0KGgo=`)).toBe(`${prefix}iVBORw0KGgo=`);
    expect(parseBadgeImage(null)).toBeNull();
  });
  test("accepts 16 384 characters and rejects 16 385", () => {
    expect(parseBadgeImage(url(16_384))).toBe(url(16_384));
    expect(parseBadgeImage(url(16_385))).toBeUndefined();
  });
  test("rejects another type, another scheme, trailing text and a non-string", () => {
    expect(parseBadgeImage("data:image/jpeg;base64,AAAA")).toBeUndefined();
    expect(parseBadgeImage("https://example.com/a.png")).toBeUndefined();
    expect(parseBadgeImage(`${prefix}AAAA<script>`)).toBeUndefined();
    expect(parseBadgeImage(1)).toBeUndefined();
    expect(parseBadgeImage(undefined)).toBeUndefined();
  });
});

describe("parseBounds", () => {
  test("is empty for junk or zero size", () => {
    expect(parseBounds("x", screens)).toEqual({});
    expect(parseBounds({ x: 0, y: 0, width: 0, height: 500 }, screens)).toEqual({});
  });
  test("keeps an on-screen rect whole", () => {
    const r = { x: 10, y: 20, width: 300, height: 400 };
    expect(parseBounds(r, screens)).toEqual(r);
  });
  test("drops the position of a rect off all screens", () => {
    expect(parseBounds({ x: 5000, y: 5000, width: 300, height: 400 }, screens)).toEqual({ width: 300, height: 400 });
  });
  test("keeps a rect on the second screen", () => {
    const r = { x: 1200, y: 50, width: 300, height: 400 };
    expect(parseBounds(r, screens)).toEqual(r);
  });
});

describe("readJson and writeJson", () => {
  const dir = mkdtempSync(join(tmpdir(), "desktop-store-"));
  test("round trips a value", () => {
    const file = join(dir, "a.json");
    writeJson(file, { a: 1 });
    expect(readJson(file)).toEqual({ a: 1 });
  });
  test("is undefined for a missing file", () => {
    expect(readJson(join(dir, "missing.json"))).toBeUndefined();
  });
  test("is undefined for bad JSON", () => {
    const file = join(dir, "bad.json");
    writeFileSync(file, "{nope");
    expect(readJson(file)).toBeUndefined();
  });
});

describe("parseNeedsYou", () => {
  const item = {
    id: "a",
    title: "t",
    environmentId: "e",
    since: "2026-11-12T12:00:00.000Z",
    status: "needs-input" as const,
  };
  test("round-trips a valid list and drops extra fields", () => {
    expect(
      parseNeedsYou([
        { ...item, extra: 1 },
        { ...item, since: null },
      ]),
    ).toEqual([item, { ...item, since: null }]);
  });
  test("accepts a run item with its URL", () => {
    const run = { ...item, status: "paused-run" as const, url: "http://t3/workflows?run=r" };
    expect(parseNeedsYou([run])).toEqual([run]);
  });
  test("accepts 500 items and rejects 501", () => {
    expect(parseNeedsYou(Array.from({ length: 500 }, () => item))).toHaveLength(500);
    expect(parseNeedsYou(Array.from({ length: 501 }, () => item))).toBeNull();
  });
  test("rejects a non-array, a non-string field and a numeric since", () => {
    expect(parseNeedsYou("x")).toBeNull();
    expect(parseNeedsYou([{ ...item, id: 1 }])).toBeNull();
    expect(parseNeedsYou([{ ...item, since: 5 }])).toBeNull();
    expect(parseNeedsYou([null])).toBeNull();
  });
  test("rejects a missing or other status", () => {
    expect(parseNeedsYou([{ ...item, status: undefined }])).toBeNull();
    expect(parseNeedsYou([{ ...item, status: "failed" }])).toBeNull();
  });
});

describe("parseUpNext", () => {
  const row = {
    id: "t1",
    title: "SHOP-1 Fix it",
    status: "needs-input" as const,
    phrase: "Approval",
    raw: "pending approval",
    since: "2026-11-12T10:00:00.000Z",
    project: "shop",
    key: "SHOP-1",
    linearUrl: "https://linear.app/acme/issue/SHOP-1",
  };
  test("round-trips a list and drops extra keys", () => {
    const list = { rows: [row], targetId: "t1" };
    expect(parseUpNext(list)).toEqual(list);
    expect(parseUpNext({ rows: [{ ...row, extra: 1 }], targetId: null, more: 1 })).toEqual({
      rows: [row],
      targetId: null,
    });
  });
  test("rejects a bad status, a missing targetId and more than 500 rows", () => {
    expect(parseUpNext({ rows: [{ ...row, status: "working" }], targetId: null })).toBeNull();
    expect(parseUpNext({ rows: [row] })).toBeNull();
    expect(parseUpNext({ rows: Array.from({ length: 501 }, () => row), targetId: null })).toBeNull();
  });
});

describe("crash log", () => {
  test("adds entries, then moves a full log aside", () => {
    const file = join(mkdtempSync(join(tmpdir(), "crash-")), "crash.log");
    appendCrash(file, "1.2.3", "page react", "Error: one\n    at App");
    appendCrash(file, "1.2.3", "server exited (1)", "two");
    const text = readFileSync(file, "utf8");
    expect(text).toMatch(/^=== \S+Z v1\.2\.3 page react\nError: one\n {4}at App\n\n=== /);
    expect(text).toEndWith("server exited (1)\ntwo\n\n");
    writeFileSync(file, "x".repeat(1_000_001));
    appendCrash(file, "1.2.3", "page error", "three");
    expect(readFileSync(file, "utf8")).toEndWith("page error\nthree\n\n");
    expect(readFileSync(`${file}.old`, "utf8")).toHaveLength(1_000_001);
  });
  test("refuses a bad page report", () => {
    const ok = { kind: "react", error: "Error: x", componentStack: "" } as const;
    expect(parsePageCrash(ok)).toEqual(ok);
    expect(parsePageCrash({ ...ok, error: "x".repeat(20_001) })).toBeNull();
    expect(parsePageCrash({ ...ok, kind: "other" })).toBeNull();
  });
});
