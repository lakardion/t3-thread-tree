import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { hitomeLinear, hitomePr, twinComments, twinDetail } from "../src/server/hitome.ts";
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

/** Writes a store and gives its root. A string goes into the file as it is, the rest as JSON. */
function write(files: Record<string, unknown>) {
  const root = mkdtempSync(join(dir, "store-"));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof body === "string" ? body : JSON.stringify(body));
  }
  return root;
}

function setup(files: Record<string, unknown>, answer?: LinearResult) {
  const root = write(files);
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

const REF = { projectId: "p", host: "github.com", repository: "acme/shop", number: 7 };
const T1 = "2026-01-10T11:00:00Z";
const T2 = "2026-01-10T11:05:00Z";
const PR_FILE = "github/acme/shop/7.json";
const PR_ME = {
  schema: 1,
  rounds: { githubMine: ago(60_000), githubRest: ago(60_000) },
  pending: [] as string[],
  authored: [] as { path?: string }[],
  reviewRequested: [{}],
  watched: [],
};
const RFR = { name: "ready-for-review", color: "0e8a16" };
const PR = { hitome: HITOME, updatedAt: T1, labels: [RFR], isInMergeQueue: false, reviewThreads: [] as unknown[] };
const AUTO = { autoMergeRequest: { enabledAt: T1 } };
const STACK = { stack: { number: 3 } };

/** Reads PR 7 with both decoders. `asked` holds the decoders whose fallback ran. */
async function readPr(files: Record<string, unknown>, updatedAt = T1, ref = REF) {
  const root = write(files);
  const asked: string[] = [];
  const ask = (name: string) => async () => {
    asked.push(name);
    return "dropped" as const;
  };
  const labels = await hitomePr<ReturnType<typeof twinDetail> | "dropped">(
    twinDetail,
    ask("labels"),
    root,
    () => NOW,
  )(ref, updatedAt);
  const comments = await hitomePr<ReturnType<typeof twinComments> | "dropped">(
    twinComments,
    ask("comments"),
    root,
    () => NOW,
  )(ref, updatedAt);
  return { labels, comments, asked };
}
const BOTH = ["labels", "comments"];

describe("hitomePr", () => {
  test.each<[string, object, boolean]>([
    ["no request", {}, false],
    ["a request", AUTO, true],
    ["the merge queue", { isInMergeQueue: true }, true],
    ["a stack and no request", STACK, false],
    ["a stack, a request and the merge queue", { ...STACK, ...AUTO, isInMergeQueue: true }, true],
  ])("a fresh twin with %s answers with no call", async (_name, over, autoMerge) => {
    const got = await readPr({ "me.json": PR_ME, [PR_FILE]: { ...PR, ...over } });
    expect(got).toEqual({
      labels: { value: { labels: [RFR], autoMerge }, updatedAt: T1 },
      comments: { value: null },
      asked: [],
    });
  });

  test("a stacked twin with a request goes to the fallback for the labels only", async () => {
    const got = await readPr({ "me.json": PR_ME, [PR_FILE]: { ...PR, ...STACK, ...AUTO } });
    expect(got).toEqual({ labels: "dropped", comments: { value: null }, asked: ["labels"] });
  });

  test("counts only the open threads that wait for the PR author", async () => {
    const user = (login: string, name?: string) => ({
      author: { login, __typename: "User", name },
      isMinimized: false,
    });
    const bot = { author: { login: "lint", __typename: "Bot" }, isMinimized: false };
    const [mia, author] = [user("mia", "Mia Example"), user("author")];
    const open = (...comments: object[]) => ({ isResolved: false, comments });
    const reviewThreads = [
      open(mia),
      open(mia, author, mia, bot),
      open(user("zoe")),
      open({ isMinimized: false }),
      open(bot, mia),
      { isResolved: true, comments: [mia] },
      open({ ...mia, isMinimized: true }),
      open(mia, author),
    ];
    const got = await readPr({ "me.json": PR_ME, [PR_FILE]: { ...PR, author: author.author, reviewThreads } });
    expect(got.comments).toEqual({
      value: {
        count: 4,
        by: [
          { name: "mia", count: 2 },
          { name: "zoe", count: 1 },
          { name: "ghost", count: 1 },
        ],
      },
    });
  });

  const MINE_OLD = { githubMine: ago(241_000), githubRest: ago(0) };

  test.each(["authored", "reviewRequested", "watched"])("a PR of %s needs a new githubMine round", async (list) => {
    const me = { ...PR_ME, rounds: MINE_OLD, [list]: [{ path: "github/acme/shop/7.md" }] };
    expect((await readPr({ "me.json": me, [PR_FILE]: PR })).asked).toEqual(BOTH);
  });

  test("a PR of no list answers with a githubRest round of exactly 10 min ago", async () => {
    const me = { ...PR_ME, rounds: { githubMine: ago(900_000), githubRest: ago(600_000) } };
    expect((await readPr({ "me.json": me, [PR_FILE]: PR })).asked).toEqual([]);
  });

  test.each<[string, object]>([
    ["list", { rounds: MINE_OLD, authored: [{ path: "github/acme/shop/7.md" }] }],
    ["pending entry", { pending: ["github/acme/shop/7"] }],
  ])("finds the %s of a repository in another letter case", async (_name, over) => {
    const files = { "me.json": { ...PR_ME, ...over }, "github/Acme/Shop/7.json": PR };
    expect((await readPr(files, T1, { ...REF, repository: "Acme/Shop" })).asked).toEqual(BOTH);
  });

  test.each<[string, string, string[]]>([
    ["newer than the twin", T2, BOTH],
    ["equal to the twin", T1, []],
    ["empty", "", []],
  ])("a snapshot time that is %s", async (_name, updatedAt, asked) => {
    expect((await readPr({ "me.json": PR_ME, [PR_FILE]: PR }, updatedAt)).asked).toEqual(asked);
  });

  test.each<[string, Record<string, unknown>, Partial<typeof REF>?]>([
    ["no store", {}],
    ["another schema in me.json", { "me.json": { ...PR_ME, schema: 2 }, [PR_FILE]: PR }],
    [
      "a rest round 10 min 1 s ago",
      { "me.json": { ...PR_ME, rounds: { ...PR_ME.rounds, githubRest: ago(601_000) } }, [PR_FILE]: PR },
    ],
    ["no round", { "me.json": { ...PR_ME, rounds: {} }, [PR_FILE]: PR }],
    ["a pending twin", { "me.json": { ...PR_ME, pending: ["github/acme/shop/7"] }, [PR_FILE]: PR }],
    ["an incomplete twin", { "me.json": PR_ME, [PR_FILE]: { ...PR, hitome: { schema: 1, complete: false } } }],
    ["another schema in the twin", { "me.json": PR_ME, [PR_FILE]: { ...PR, hitome: { schema: 2, complete: true } } }],
    ["a broken twin", { "me.json": PR_ME, [PR_FILE]: "{broken" }],
    ["another host", { "me.json": PR_ME, [PR_FILE]: PR }, { host: "git.example.com" }],
    ["a repository that leads out of the folder", { "me.json": PR_ME, "x/7.json": PR }, { repository: "../x" }],
  ])("%s goes to the fallback, and its dropped answer stays", async (_name, files, ref = {}) => {
    expect(await readPr(files, T1, { ...REF, ...ref })).toEqual({
      labels: "dropped",
      comments: "dropped",
      asked: BOTH,
    });
  });
});
