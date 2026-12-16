import { describe, expect, test } from "bun:test";

import { entryFile } from "../scripts/install-workflows.ts";
import {
  contextOf,
  fillOf,
  fits,
  payloadOf,
  prChoices,
  prOf,
  stackPoint,
  tickOf,
  type StartPoint,
} from "../src/page/workflow-start.ts";
import {
  addImports,
  launchList,
  oldCli,
  parseDescription,
  resolveEntries,
  scanAbout,
  scanFields,
  scanSettings,
  settingType,
} from "../src/server/workflow-start.ts";
import type { PrNode } from "../src/shared/tree.ts";
import { startKey, type Workflow } from "../src/shared/workflow-start.ts";

const pr = (n: number, over: Partial<PrNode> = {}): PrNode => ({
  repository: "acme/shop",
  n,
  url: `https://github.com/acme/shop/pull/${n}`,
  state: "open",
  draft: false,
  checks: null,
  review: null,
  conflicting: false,
  title: `PR ${n}`,
  head: null,
  base: null,
  stack: null,
  additions: null,
  deletions: null,
  changedFiles: null,
  labels: [],
  ...over,
});

const wf = (fields: Workflow["fields"], over: Partial<Workflow> = {}): Workflow => ({
  name: "w",
  version: 1,
  triggers: [],
  fields,
  settings: null,
  webhookOnly: false,
  description: null,
  file: null,
  ...over,
});

const row = (prs: PrNode[]): StartPoint => ({ kind: "row", threadId: "t1", prs: prChoices(prs) });

describe("the PR start point", () => {
  const point: StartPoint = { kind: "pr", pr: { repo: "acme/shop", n: 7, title: "Fix" } };

  test("fits only the workflows with a pr field", () => {
    expect(
      [["pr"], ["threadId", "pr"], ["threadId"], ["stack"], null].map((f) => fits(wf(f as Workflow["fields"]), point)),
    ).toEqual([true, true, false, false, false]);
  });

  test("fills the PR and the project, and no thread", () => {
    expect(fillOf(point, "/p")).toEqual({ project: "/p", pr: "acme/shop#7" });
  });

  test("names the PR of the payload in the key, else its own PR", () => {
    expect(contextOf(point, wf(["pr"]))).toBe("pr-acme-shop-7");
    expect(contextOf(point, wf(["pr"]), { pr: { repo: "acme/api", number: 9 } })).toBe("pr-acme-api-9");
  });
});

describe("scanFields", () => {
  test("finds the fields that a file names", () => {
    const scan = scanFields([{ source: "const p = { pr: PR, text: Text }", workflows: ["a@2"] }]);
    expect(scan.get("a")).toEqual(["pr", "text"]);
  });

  test("a file with no field gives an empty list", () => {
    expect(scanFields([{ source: "const p = {}", workflows: ["a@1"] }]).get("a")).toEqual([]);
  });

  test("every workflow of a file gets the fields of the file", () => {
    const scan = scanFields([{ source: "{ stack: S }", workflows: ["a@1", "b@4"] }]);
    expect(scan.get("a")).toEqual(["stack"]);
    expect(scan.get("b")).toEqual(["stack"]);
  });

  test("an optional key counts", () => {
    expect(scanFields([{ source: "{ pr?: PR, text ?: T }", workflows: ["a@1"] }]).get("a")).toEqual(["pr", "text"]);
  });

  test("a longer name does not count as the field", () => {
    const scan = scanFields([{ source: "{ prNumber: N, threadIds: I, x.pr: 1, a_text: 2 }", workflows: ["a@1"] }]);
    expect(scan.get("a")).toEqual(["threadIds"]);
  });
});

describe("launchList", () => {
  const summaries = [
    { name: "a", version: 1, triggers: [] },
    { name: "hook", version: 2, triggers: ["webhook sentry", "webhook github"] },
    { name: "mixed", version: 1, triggers: ["webhook x", "every 1h"] },
  ];

  test("flags a workflow whose triggers are all webhooks", () => {
    expect(launchList(summaries, null).map((w) => w.webhookOnly)).toEqual([false, true, false]);
  });

  test("fields are null without a scan, and for a workflow that no file names", () => {
    expect(launchList(summaries, null).every((w) => w.fields === null)).toBe(true);
    expect(launchList(summaries, new Map([["a", ["pr"]]])).map((w) => w.fields)).toEqual([["pr"], null, null]);
  });
});

describe("startKey and oldCli", () => {
  test("startKey joins the parts", () => {
    expect(startKey("review", "pr-acme-shop-7", 1700)).toBe("review/pr-acme-shop-7/1700");
  });

  test("oldCli reads the unknown command text", () => {
    expect(oldCli('Unknown command "workflow"\n')).toBe(true);
    expect(oldCli("Unknown subcommand: workflow start")).toBe(true);
    expect(oldCli('Unknown command "thread"')).toBe(false);
    expect(oldCli("Workflows are off")).toBe(false);
  });
});

describe("prOf and prChoices", () => {
  test("prOf reads the repo from the URL", () => {
    expect(prOf(pr(7))).toEqual({ repo: "acme/shop", n: 7, title: "PR 7" });
    expect(prOf(pr(7, { url: "" }))).toBeNull();
  });

  test("open PRs come first, newest first", () => {
    const list = prChoices([pr(5), pr(9, { state: "merged" }), pr(8)]);
    expect(list.map((c) => c.n)).toEqual([8, 5, 9]);
  });

  test("a PR with no readable URL drops out", () => {
    expect(prChoices([pr(5, { url: "x" })])).toEqual([]);
  });
});

describe("fits", () => {
  test("a pr workflow fits a row with a PR and not a row without one", () => {
    const w = wf(["pr"]);
    expect(fits(w, row([pr(7)]))).toBe(true);
    expect(fits(w, row([]))).toBe(false);
  });

  test("a threadId workflow fits any row", () => {
    expect(fits(wf(["threadId"]), row([]))).toBe(true);
  });

  test("stack and threadIds fit their own start point only", () => {
    const stack = stackPoint([pr(1), pr(2)])!;
    const threads: StartPoint = { kind: "threads", ids: ["a"] };
    expect(fits(wf(["stack"]), stack)).toBe(true);
    expect(fits(wf(["stack"]), row([pr(1)]))).toBe(false);
    expect(fits(wf(["threadIds"]), threads)).toBe(true);
    expect(fits(wf(["threadIds"]), stack)).toBe(false);
  });

  test("an unscanned workflow fits only Find, and a webhook one does not fit Find", () => {
    expect(fits(wf(null), row([pr(1)]))).toBe(false);
    expect(fits(wf(null), { kind: "none" })).toBe(true);
    expect(fits(wf(null, { webhookOnly: true }), { kind: "none" })).toBe(false);
  });

  test("a scanned file with pr shows on a row with a PR only", () => {
    const [w] = launchList(
      [{ name: "review", version: 1, triggers: [] }],
      scanFields([{ source: "{ pr: PR }", workflows: ["review@1"] }]),
    );
    expect(fits(w, row([pr(7)]))).toBe(true);
    expect(fits(w, row([]))).toBe(false);
  });
});

describe("contextOf and fillOf", () => {
  test("a row with a PR uses the PR for a pr workflow and the thread for the others", () => {
    const point = row([pr(5), pr(8)]);
    expect(contextOf(point, wf(["pr"]))).toBe("pr-acme-shop-8");
    expect(contextOf(point, wf(["threadId"]))).toBe("thread-t1");
    expect(contextOf(row([]), wf(["pr", "threadId"]))).toBe("thread-t1");
  });

  test("the key names the PR and the stack that are sent", () => {
    const point = row([pr(5), pr(8)]);
    const picked = { pr: { repo: "acme/shop", number: 5 } };
    expect(contextOf(point, wf(["pr"]), picked)).toBe("pr-acme-shop-5");
    expect(contextOf(point, wf(["threadId"]), picked)).toBe("thread-t1");
    expect(contextOf(point, wf(["pr"]), { pr: "junk" })).toBe("pr-acme-shop-8");
    const stack = stackPoint([pr(3), pr(4)])!;
    expect(contextOf(stack, wf(["stack"]), { stack: { repo: "acme/other", prs: [9, 10] } })).toBe("stack-acme-other-9");
  });

  test("stack, threads and none", () => {
    expect(contextOf(stackPoint([pr(3), pr(4)])!, wf(["stack"]))).toBe("stack-acme-shop-3");
    expect(contextOf({ kind: "threads", ids: ["a", "b"] }, wf(["threadIds"]))).toBe("threads-2");
    expect(contextOf({ kind: "none" }, wf(null))).toBe("none");
  });

  test("a row fills the thread, the newest open PR and the project", () => {
    expect(fillOf(row([pr(5), pr(8)]), "/w/shop")).toEqual({ threadId: "t1", pr: "acme/shop#8", project: "/w/shop" });
  });

  test("stack and threads fill as text, Find fills nothing", () => {
    expect(fillOf(stackPoint([pr(3), pr(4)])!)).toEqual({ stack: "acme/shop #3 #4" });
    expect(fillOf({ kind: "threads", ids: ["a", "b"] })).toEqual({ threadIds: "a, b" });
    expect(fillOf({ kind: "none" })).toEqual({});
  });
});

describe("tickOf", () => {
  const at = Date.UTC(2026, 10, 30, 9);

  test("a scheduled workflow gets the start time as scheduledAt", () => {
    const iso = "2026-11-30T09:00:00.000Z";
    expect(tickOf(wf([], { triggers: ["daily at 09:00 on Mon, Fri"] }), at)).toEqual({
      scheduledAt: iso,
      byHand: true,
    });
    expect(tickOf(wf([], { triggers: ["webhook x", "every 1h"] }), at)).toEqual({ scheduledAt: iso, byHand: true });
  });

  test("other workflows get nothing", () => {
    expect(tickOf(wf([]), at)).toEqual({});
    expect(tickOf(wf([], { triggers: ["webhook x", "new issues in /p"] }), at)).toEqual({});
  });

  test("the fields go on top of it", () => {
    expect(payloadOf(["text"], { text: "hi" }, { scheduledAt: "s" })).toEqual({
      ok: true,
      payload: { scheduledAt: "s", text: "hi" },
    });
  });
});

describe("payloadOf", () => {
  test("an empty field is left out and only the given fields count", () => {
    expect(payloadOf(["text", "project"], { text: "  ", project: "/p", pr: "bad" })).toEqual({
      ok: true,
      payload: { project: "/p" },
    });
  });

  test("pr, stack and threadIds are parsed", () => {
    expect(
      payloadOf(["pr", "stack", "threadIds"], {
        pr: "acme/shop#7",
        stack: "acme/shop #3 #4 5",
        threadIds: "a, b  c",
      }),
    ).toEqual({
      ok: true,
      payload: {
        pr: { repo: "acme/shop", number: 7 },
        stack: { repo: "acme/shop", prs: [3, 4, 5] },
        threadIds: ["a", "b", "c"],
      },
    });
  });

  test("a bad pr or stack gives an error for its field", () => {
    const r = payloadOf(["pr", "stack"], { pr: "7", stack: "acme/shop" });
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors)).toEqual(["pr", "stack"]);
  });
});

describe("scanSettings", () => {
  const src = [
    'const a = store.entry("settings/digest/time", Schema.String);',
    "const b = store.entry('settings/digest/limit', Schema.Number);",
    "const c = store.entry(`settings/digest/weekends`, Schema.Boolean);",
    'const d = store.entry("settings/digest/shape", Schema.Struct({ a: Schema.String }));',
    "const e = store.entry(`settings/digest/${name}`, Schema.String);",
    'const f = store.entry(prefix + "x", Schema.String);',
    'const g = store.entry("settings/other/time", Schema.String);',
    'const h = store.entry("settings/digest/time", Schema.String);',
  ].join("\n");
  const scan = scanSettings([{ source: src, workflows: ["digest@2"] }]);

  test("literal keys of each type, the other schema is read-only", () => {
    expect(scan.get("digest")).toEqual([
      { key: "settings/digest/time", field: "time", type: "string" },
      { key: "settings/digest/limit", field: "limit", type: "number" },
      { key: "settings/digest/weekends", field: "weekends", type: "boolean" },
      { key: "settings/digest/shape", field: "shape", type: "other" },
    ]);
  });

  test("a non-literal key and a key of another workflow are skipped", () => {
    const keys = scan.get("digest")!.map((s) => s.key);
    expect(keys).not.toContain("settings/other/time");
    expect(keys).toHaveLength(4);
  });

  test("a workflow with no setting gets an empty list", () => {
    expect(scanSettings([{ source: "const p = {}", workflows: ["a@1"] }]).get("a")).toEqual([]);
  });

  test("settingType finds a scanned key", () => {
    expect(settingType(scan, "settings/digest/limit")).toBe("number");
    expect(settingType(scan, "settings/digest/nope")).toBeNull();
    expect(settingType(null, "settings/digest/limit")).toBeNull();
  });

  test("launchList carries the settings", () => {
    const [w] = launchList([{ name: "digest", version: 2, triggers: [] }], null, scan);
    expect(w.settings).toHaveLength(4);
    expect(launchList([{ name: "digest", version: 2, triggers: [] }], null)[0].settings).toBeNull();
  });
});

describe("resolveEntries", () => {
  test("swaps an installed entry file for the source it names, and names the file it read", () => {
    const files = [{ name: "x.ts", source: entryFile("x.ts"), workflows: ["x@1"] }];
    expect(resolveEntries(files, (path) => `source of ${path}`)).toEqual([
      { name: "t3-thread-tree/x.ts", source: "source of t3-thread-tree/x.ts", workflows: ["x@1"] },
    ]);
  });

  test("passes a file with other text through", () => {
    const files = [{ source: "workflow('y', {})", workflows: ["y@1"] }];
    expect(resolveEntries(files, () => "never")).toEqual(files);
  });

  test("keeps the entry file when the read gives null", () => {
    const files = [{ source: entryFile("x.ts"), workflows: ["x@1"] }];
    expect(resolveEntries(files, () => null)).toEqual(files);
  });
});

describe("addImports", () => {
  const top = `import { body } from "./lib/x.ts";\nimport { readFile } from "node:fs";\nexport default workflow("x", {}, body);`;
  const lib = `const extra = store.entry("settings/x/extra-prompt", Schema.String);\nconst payload = { text: Text };`;
  const read = (path: string) => (path === "t3-thread-tree/lib/x.ts" ? lib : null);

  test("reads the local imports next to the file, and the settings scan sees them", () => {
    const files = addImports([{ name: "t3-thread-tree/x.ts", source: top, workflows: ["x@1"] }], read);
    expect(files[0].imports).toBe(lib);
    expect(
      scanSettings(files)
        .get("x")
        ?.map((s) => s.field),
    ).toEqual(["extra-prompt"]);
  });

  test("the field scan reads only the top-level file", () => {
    const files = addImports([{ name: "t3-thread-tree/x.ts", source: top, workflows: ["x@1"] }], read);
    expect(scanFields(files).get("x")).toEqual([]);
  });

  test("skips a file with no name", () => {
    const files = [{ source: top, workflows: ["x@1"] }];
    expect(addImports(files, read)).toEqual(files);
  });
});

describe("parseDescription", () => {
  const source = `/** Not this one. */
const a = 1;

/**
 * Does one thing, then
 * another.
 *
 * Second paragraph.
 *
 * Needs:
 * - gh with access
 *   to the repo
 * - git
 */
export default workflow("x", {}, body);`;

  test("reads the block right above the call, not an earlier one", () => {
    expect(parseDescription(source)).toEqual({
      what: ["Does one thing, then another.", "Second paragraph."],
      needs: ["gh with access to the repo", "git"],
    });
  });

  test("gives null when the only block is not right above the call", () => {
    expect(parseDescription(`/** Helper. */\nconst a = 1;\nexport default workflow("x", {}, body);`)).toBeNull();
  });

  test("reads a one-line block with no Needs list", () => {
    expect(parseDescription(`/** Says hi. */\nexport default workflow("x", {}, body);`)).toEqual({
      what: ["Says hi."],
      needs: null,
    });
  });

  test("scanAbout gives each workflow its description and file path", () => {
    const about = scanAbout([{ name: "t3-thread-tree/x.ts", source, workflows: ["x@2"] }], "/home/.t3/workflows");
    expect(about.get("x")?.file).toBe("/home/.t3/workflows/t3-thread-tree/x.ts");
    expect(about.get("x")?.description?.needs).toEqual(["gh with access to the repo", "git"]);
  });
});
