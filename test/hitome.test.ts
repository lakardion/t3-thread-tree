import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { hitomeLinear } from "../src/server/hitome.ts";
import type { LinearResult } from "../src/server/linear-api.ts";
import type { LinearIssue } from "../src/shared/tree.ts";

const dir = mkdtempSync(join(tmpdir(), "hitome-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const NOW = Date.parse("2026-01-10T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const PROJECT = { id: "p1", name: "Checkout", url: "https://linear.app/acme/project/checkout" };
const ISSUE: LinearIssue = { project: PROJECT, milestone: { id: "m1", name: "Beta", targetDate: "2026-02-01" } };
const NONE: LinearIssue = { project: null, milestone: null };

const ME = { schema: 1, rounds: { linear: ago(60_000) }, pending: [] as string[] };
const HITOME = { schema: 1, complete: true };
const TWIN = { hitome: HITOME, project: { ...PROJECT, state: "started" }, projectMilestone: ISSUE.milestone };

/** Writes a store. A string goes into the file as it is, the rest as JSON. */
function setup(files: Record<string, unknown>, answer?: LinearResult) {
  const root = mkdtempSync(join(dir, "store-"));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof body === "string" ? body : JSON.stringify(body));
  }
  const calls: string[][] = [];
  const fetch = hitomeLinear(
    async (_apiKey, keys) => {
      calls.push(keys);
      return answer ?? { status: "ok", data: new Map(keys.map((k) => [k, NONE])) };
    },
    root,
    () => NOW,
  );
  return { calls, fetch: (...keys: string[]) => fetch("k1", keys) };
}

describe("hitomeLinear", () => {
  test("answers from fresh twins with no call, and an absent field is null", async () => {
    const s = setup({
      "me.json": ME,
      "linear/ENG/ENG-1.json": TWIN,
      "linear/ENG/ENG-2.json": { hitome: HITOME, project: PROJECT, projectMilestone: { id: "m2", name: "Later" } },
      "linear/ENG/ENG-3.json": { hitome: HITOME },
    });
    expect(await s.fetch("ENG-1", "ENG-2", "ENG-3")).toEqual({
      status: "ok",
      data: new Map([
        ["ENG-1", ISSUE],
        ["ENG-2", { project: PROJECT, milestone: { id: "m2", name: "Later", targetDate: null } }],
        ["ENG-3", NONE],
      ]),
    });
    expect(s.calls).toEqual([]);
  });

  const moved = {
    "linear/ENG/index.jsonl": `{"identifier":"ENG-8"}\n{broken\n{"identifier":"ENG-9","previousIdentifiers":["OLD-4"]}\n`,
    "linear/ENG/ENG-9.json": TWIN,
  };

  test("an old key of a team with no folder gets the data of the new key", async () => {
    const s = setup({ "me.json": ME, ...moved });
    expect(await s.fetch("OLD-4")).toEqual({ status: "ok", data: new Map([["OLD-4", ISSUE]]) });
    expect(s.calls).toEqual([]);
  });

  test("an old key goes to the fallback when its new key is pending", async () => {
    const s = setup({ "me.json": { ...ME, pending: ["linear/ENG/ENG-9"] }, ...moved });
    await s.fetch("OLD-4");
    expect(s.calls).toEqual([["OLD-4"]]);
  });

  test("only the keys that the store does not know go to the fallback", async () => {
    const s = setup({ "me.json": ME, "linear/ENG/ENG-1.json": TWIN });
    const res = await s.fetch("ENG-1", "ENG-7");
    expect(s.calls).toEqual([["ENG-7"]]);
    expect(res).toEqual({
      status: "ok",
      data: new Map([
        ["ENG-1", ISSUE],
        ["ENG-7", NONE],
      ]),
    });
  });

  test("a limited fallback keeps its status and carries the store data", async () => {
    const s = setup({ "me.json": ME, "linear/ENG/ENG-1.json": TWIN }, { status: "limited", ms: 7000 });
    expect(await s.fetch("ENG-1", "ENG-7")).toEqual({
      status: "limited",
      ms: 7000,
      data: new Map([["ENG-1", ISSUE]]),
    });
  });

  test("a round of exactly 4 min ago still answers", async () => {
    const s = setup({ "me.json": { ...ME, rounds: { linear: ago(240_000) } }, "linear/ENG/ENG-1.json": TWIN });
    await s.fetch("ENG-1");
    expect(s.calls).toEqual([]);
  });

  test.each<[string, Record<string, unknown>]>([
    ["no store", {}],
    ["another schema in me.json", { "me.json": { ...ME, schema: 2 }, "linear/ENG/ENG-1.json": TWIN }],
    ["no Linear round", { "me.json": { ...ME, rounds: {} }, "linear/ENG/ENG-1.json": TWIN }],
    [
      "a Linear round 4 min 1 s ago",
      { "me.json": { ...ME, rounds: { linear: ago(241_000) } }, "linear/ENG/ENG-1.json": TWIN },
    ],
    [
      "a Linear round in the future",
      { "me.json": { ...ME, rounds: { linear: ago(-241_000) } }, "linear/ENG/ENG-1.json": TWIN },
    ],
    ["a bad round time", { "me.json": { ...ME, rounds: { linear: "soon" } }, "linear/ENG/ENG-1.json": TWIN }],
    ["a pending twin", { "me.json": { ...ME, pending: ["linear/ENG/ENG-1"] }, "linear/ENG/ENG-1.json": TWIN }],
    [
      "an incomplete twin",
      { "me.json": ME, "linear/ENG/ENG-1.json": { ...TWIN, hitome: { schema: 1, complete: false } } },
    ],
    [
      "another schema in the twin",
      { "me.json": ME, "linear/ENG/ENG-1.json": { ...TWIN, hitome: { schema: 2, complete: true } } },
    ],
    ["a broken twin", { "me.json": ME, "linear/ENG/ENG-1.json": "{broken" }],
  ])("%s sends the key to the fallback", async (_name, files) => {
    const s = setup(files);
    await s.fetch("ENG-1");
    expect(s.calls).toEqual([["ENG-1"]]);
  });
});
