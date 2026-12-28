import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  decodeActivity,
  decodeDetail,
  decodeDefinitionFiles,
  decodeItem,
  decodeListResult,
  decodeRunSteps,
  decodeRunsSnapshot,
  decodeThread,
  readIcon,
  tilde,
  type StreamEvent,
  type Thread,
} from "../src/server/t3.ts";

/** The decode of a thread that has only an id. */
const bare: Thread = {
  id: "a",
  projectId: "",
  title: "",
  status: "idle",
  parentThreadId: null,
  sideChat: false,
  groupId: null,
  pending: null,
  guestMessages: null,
  activityRunStatus: null,
  blockedOnThreadWait: false,
  waitsOnBackground: false,
  hasPlan: false,
  interactionMode: null,
  latestRunCompletedAt: null,
  lastVisitedAt: null,
  activityRunStartedAt: null,
  latestRunStartedAt: null,
  settledAt: null,
  snoozedUntil: null,
  updatedAt: "",
  gone: false,
  prs: [],
  lastError: null,
  lastErrorClass: null,
  lastErrorCode: null,
  limitResetAt: null,
  autoResume: false,
  stopRequested: false,
  model: null,
  branch: null,
  worktreePath: null,
  forkedFromThreadId: null,
  delegatedFromTitle: null,
  linkLabel: null,
  createdBy: null,
  creationSource: null,
  createdAt: null,
  goal: null,
  tags: [],
  pinned: false,
  workflowRun: null,
};

const full = {
  id: "a",
  projectId: "p1",
  title: "SHOP-1 Fix",
  status: "running",
  lineage: { parentThreadId: "root", sideChat: true, rootThreadId: "root" },
  group: { id: "g1", name: "G" },
  pendingRuntimeRequest: { kind: "approval", createdAt: "2026-11-12T08:00:00.000Z", blocking: true },
  pendingGuestMessageCount: 2,
  activityRunStatus: "active",
  blockedOnThreadWait: true,
  pendingBackgroundTasks: [{ taskId: "x", kind: "subagent" }],
  hasActionableProposedPlan: true,
  interactionMode: "plan",
  latestRunCompletedAt: "t1",
  lastVisitedAt: "t2",
  activityRunStartedAt: "t3",
  latestRunStartedAt: "t4",
  settledAt: "t5",
  snoozedUntil: "t6",
  updatedAt: "t7",
  archivedAt: null,
  deletedAt: null,
  pullRequests: [
    {
      number: 7,
      url: "https://github.com/o/r/pull/7",
      host: "github.com",
      repository: "o/r",
      source: "linked",
      stack: {
        base: "main",
        number: 4,
        layers: [
          { number: 6, state: "merged", headBranch: "h6" },
          { number: 7, state: "open" },
          { number: "8", state: "open" },
          null,
        ],
      },
      snapshot: {
        state: "merged",
        updatedAt: "u1",
        syncedAt: "s1",
        headBranch: "feat/x",
        baseBranch: "main",
        isDraft: true,
        checksState: "passing",
        reviewDecision: "approved",
        mergeability: "clean",
        title: "Fix",
        additions: 10,
        deletions: 2,
        changedFiles: 3,
      },
    },
  ],
  lastError: "boom",
  lastErrorClass: "limit",
  lastErrorCode: "429",
  limitRecovery: { resetAt: "t8", autoResume: true },
  latestRunStopRequested: true,
  modelSelection: { model: "opus" },
  branch: "feat/x",
  worktreePath: `${homedir()}/w/x`,
  forkedFrom: { threadId: "f" },
  delegatedFrom: { title: "Parent" },
  linkOrigin: { label: "Linear" },
  createdBy: "user",
  creationSource: "cli",
  createdAt: "t9",
  goal: { objective: "ship", status: "active", extra: 1 },
  tags: ["x", 3, "y"],
  pinnedAt: "t10",
  workflowRun: { runId: "r1", workflow: "review", step: "lint", extra: 1 },
  unknownField: { deep: true },
};

describe("decodeThread", () => {
  test("decodes every field of a full payload", () => {
    expect(decodeThread(full)).toEqual({
      id: "a",
      projectId: "p1",
      title: "SHOP-1 Fix",
      status: "running",
      parentThreadId: "root",
      sideChat: true,
      groupId: "g1",
      pending: { kind: "approval", createdAt: "2026-11-12T08:00:00.000Z", blocking: true },
      guestMessages: 2,
      activityRunStatus: "active",
      blockedOnThreadWait: true,
      waitsOnBackground: true,
      hasPlan: true,
      interactionMode: "plan",
      latestRunCompletedAt: "t1",
      lastVisitedAt: "t2",
      activityRunStartedAt: "t3",
      latestRunStartedAt: "t4",
      settledAt: "t5",
      snoozedUntil: "t6",
      updatedAt: "t7",
      gone: false,
      prs: [
        {
          n: 7,
          url: "https://github.com/o/r/pull/7",
          host: "github.com",
          repository: "o/r",
          updatedAt: "u1",
          syncedAt: "s1",
          source: "linked",
          state: "merged",
          draft: true,
          checks: "passing",
          review: "approved",
          mergeability: "clean",
          head: "feat/x",
          base: "main",
          stackBase: "main",
          stackNumber: 4,
          stackLayers: [7],
          stackSlots: [6, 7],
          stackHeads: ["h6", null],
          title: "Fix",
          additions: 10,
          deletions: 2,
          changedFiles: 3,
        },
      ],
      lastError: "boom",
      lastErrorClass: "limit",
      lastErrorCode: "429",
      limitResetAt: "t8",
      autoResume: true,
      stopRequested: true,
      model: "opus",
      branch: "feat/x",
      worktreePath: join("~", "w", "x"),
      forkedFromThreadId: "f",
      delegatedFromTitle: "Parent",
      linkLabel: "Linear",
      createdBy: "user",
      creationSource: "cli",
      createdAt: "t9",
      goal: { objective: "ship", status: "active" },
      tags: ["x", "y"],
      pinned: true,
      workflowRun: { runId: "r1", workflow: "review", step: "lint" },
    });
  });

  test("missing fields fall back to defaults", () => {
    expect(decodeThread({ id: "a" })).toEqual(bare);
  });

  test("wrong-typed fields fall back to defaults", () => {
    const wrong = Object.fromEntries(
      Object.keys(full)
        .filter((k) => k !== "id" && k !== "archivedAt" && k !== "deletedAt" && k !== "pendingRuntimeRequest")
        .map((k) => [k, typeof full[k as keyof typeof full] === "number" ? "x" : 5]),
    );
    expect(decodeThread({ id: "a", ...wrong })).toEqual(bare);
  });

  test.each<[string, unknown, boolean]>([
    ["subagent", [{ kind: "subagent" }], true],
    ["background_task", [{ kind: "background_task" }], true],
    ["an unknown kind", [{ kind: "something-new" }], true],
    ["an awaited command", [{ kind: "command", awaited: true }], true],
    ["an awaited monitor", [{ kind: "monitor", awaited: true }], true],
    ["a plain command", [{ kind: "command" }], false],
    ["a plain monitor", [{ kind: "monitor" }], false],
    ["an awaited command that needs the user", [{ kind: "command", awaited: true, needsUserAction: true }], false],
    [
      "a subagent beside a task that needs the user",
      [{ kind: "subagent" }, { kind: "command", needsUserAction: true }],
      false,
    ],
    ["no tasks", [], false],
    ["a non-array", "subagent", false],
    ["an item with no kind", [{ awaited: true }], false],
  ])("waitsOnBackground: %s", (_name, tasks, waits) => {
    expect(decodeThread({ id: "a", pendingBackgroundTasks: tasks })!.waitsOnBackground).toBe(waits);
  });

  test("nested wrong types fall back per field", () => {
    const t = decodeThread({
      id: "a",
      lineage: { parentThreadId: 1, sideChat: "yes" },
      pendingRuntimeRequest: { kind: 1, createdAt: null, blocking: "no" },
      limitRecovery: { resetAt: 1, autoResume: 1 },
      goal: { objective: "ship" },
      tags: "x",
      pinnedAt: 1,
      archivedAt: null,
      deletedAt: "",
    });
    expect(t).toEqual({ ...bare, pending: { kind: null, createdAt: null, blocking: null } });
  });

  test("a truthy non-object pending request decodes to empty fields", () => {
    expect(decodeThread({ id: "a", pendingRuntimeRequest: "x" })!.pending).toEqual({
      kind: null,
      createdAt: null,
      blocking: null,
    });
    expect(decodeThread({ id: "a", pendingRuntimeRequest: 0 })!.pending).toBeNull();
  });

  test("limitResetAt prefers usageLimitResetAt", () => {
    expect(decodeThread({ id: "a", usageLimitResetAt: "u", limitRecovery: { resetAt: "r" } })!.limitResetAt).toBe("u");
    expect(decodeThread({ id: "a", usageLimitResetAt: 1, limitRecovery: { resetAt: "r" } })!.limitResetAt).toBe("r");
  });

  test("any truthy archivedAt or deletedAt marks it gone", () => {
    expect(decodeThread({ id: "a", archivedAt: "t" })!.gone).toBe(true);
    expect(decodeThread({ id: "a", deletedAt: 1 })!.gone).toBe(true);
    expect(decodeThread({ id: "a", archivedAt: 0, deletedAt: "" })!.gone).toBe(false);
  });

  test("an empty string pinnedAt still pins", () => {
    expect(decodeThread({ id: "a", pinnedAt: "" })!.pinned).toBe(true);
  });

  test("pull requests without a number are dropped; missing snapshot counts as open", () => {
    const t = decodeThread({
      id: "a",
      pullRequests: [null, "x", { url: "u" }, { number: "1" }, { number: 0 }, { number: 2, snapshot: 5, stack: "s" }],
    });
    const empty = {
      url: "",
      host: "",
      repository: "",
      updatedAt: "",
      syncedAt: "",
      source: "",
      state: "open",
      draft: null,
      checks: null,
      review: null,
      mergeability: null,
      head: null,
      base: null,
      stackBase: null,
      stackNumber: null,
      stackLayers: null,
      stackSlots: null,
      stackHeads: null,
      title: null,
      additions: null,
      deletions: null,
      changedFiles: null,
    };
    expect(t!.prs).toEqual([
      { n: 0, ...empty },
      { n: 2, ...empty },
    ]);
  });

  test("stack layers decode only from an array", () => {
    const prs = decodeThread({
      id: "a",
      pullRequests: [
        { number: 1, stack: { layers: "x" } },
        { number: 2, stack: { layers: [] } },
      ],
    })!.prs;
    expect(prs.map((p) => [p.stackLayers, p.stackSlots, p.stackHeads])).toEqual([
      [null, null, null],
      [[], [], []],
    ]);
  });

  test("workflowRun needs a non-empty runId", () => {
    expect(decodeThread({ id: "a", workflowRun: { runId: "", workflow: "w" } })!.workflowRun).toBeNull();
    expect(decodeThread({ id: "a", workflowRun: { runId: "r", workflow: 1 } })!.workflowRun).toEqual({
      runId: "r",
      workflow: "",
      step: "",
    });
  });

  test("returns null without a usable id", () => {
    for (const raw of [null, undefined, 1, "a", [], {}, { id: "" }, { id: 1 }]) expect(decodeThread(raw)).toBeNull();
  });

  test("worktreePath is shortened only at a path boundary", () => {
    expect(decodeThread({ id: "a", worktreePath: homedir() })!.worktreePath).toBe("~");
    expect(decodeThread({ id: "a", worktreePath: `${homedir()}x` })!.worktreePath).toBe(`${homedir()}x`);
  });
});

describe("tilde", () => {
  const home = "C:\\Users\\xu";
  const win = (p: string | null) => tilde(p, home, true);

  test("Windows: the home folder shows as ~ with backslashes", () => {
    expect(win(home)).toBe("~");
    expect(win(`${home}\\w\\x`)).toBe("~\\w\\x");
    expect(win("c:\\users\\XU\\w")).toBe("~\\w");
    expect(win(`${home}/w/x`)).toBe("~\\w\\x");
  });

  test("Windows: only a path boundary counts, anything else stays byte for byte", () => {
    expect(win(`${home}y`)).toBe(`${home}y`);
    expect(win(`${home}y\\w`)).toBe(`${home}y\\w`);
    expect(win("D:\\a/b\\c")).toBe("D:\\a/b\\c");
    expect(win(null)).toBeNull();
  });

  test("elsewhere: case matters and a backslash is no boundary", () => {
    expect(tilde("/home/u/w", "/home/u", false)).toBe("~/w");
    expect(tilde("/Home/u/w", "/home/u", false)).toBe("/Home/u/w");
    expect(tilde("/home/u\\w", "/home/u", false)).toBe("/home/u\\w");
  });
});

describe("project icons", () => {
  const project = (extra: object) =>
    decodeItem({ kind: "project.updated", project: { id: "p", title: "t", ...extra } }) as Extract<
      StreamEvent,
      { kind: "project" }
    >;
  test.each([
    { kind: "lucide", name: "code", color: "red" },
    { kind: "emoji", emoji: "x" },
    { kind: "monogram", text: "AB", color: "blue" },
  ])("keeps a $kind icon and the favicon path", (icon) => {
    expect(project({ projectIcon: icon, faviconPath: "f.ico" }).project).toEqual({
      title: "t",
      repo: null,
      icon,
      faviconPath: "f.ico",
    });
  });
  test("an unknown kind and a bad color drop only the icon", () => {
    for (const icon of [{ kind: "x" }, { kind: "lucide", name: "code", color: "pink2" }])
      expect(project({ projectIcon: icon, faviconPath: "f" }).project).toEqual({
        title: "t",
        repo: null,
        faviconPath: "f",
      });
  });
  test("readIcon takes an image, drops a 404 and a non-image, and throws on 500", async () => {
    const res = (body: string, status: number, type: string) =>
      new Response(body, { status, headers: { "content-type": type } });
    expect((await readIcon(res("ab", 200, "image/png")))?.type).toBe("image/png");
    expect(await readIcon(res("", 404, "text/plain"))).toBeNull();
    expect(await readIcon(res("x", 200, "text/plain"))).toBeNull();
    expect(await readIcon(res("", 500, "text/plain")).catch((e: Error) => e.message)).toBe("favicon 500");
  });
});

describe("decodeItem", () => {
  test("snapshot drops bad threads and projects", () => {
    expect(
      decodeItem({
        kind: "snapshot",
        snapshot: {
          threads: [{ id: "a" }, { id: "" }, null, 3],
          projects: [
            { id: "p1", title: "frontend", workspaceRoot: "/w/fe", repositoryIdentity: { owner: "acme", name: "fe" } },
            { id: "p2", title: 5, workspaceRoot: "", repositoryIdentity: { owner: "acme" } },
            { id: "p3", repositoryIdentity: "x" },
            { title: "no id" },
            null,
          ],
        },
      }),
    ).toEqual({
      kind: "snapshot",
      fresh: false,
      threads: [bare],
      projects: [
        ["p1", { title: "frontend", repo: "acme/fe", path: "/w/fe" }],
        ["p2", { title: "p2", repo: null }],
        ["p3", { title: "p3", repo: null }],
      ],
    });
  });

  test("snapshot with missing or wrong-typed lists is empty", () => {
    const empty: StreamEvent = { kind: "snapshot", fresh: false, threads: [], projects: [] };
    expect(decodeItem({ kind: "snapshot" })).toEqual(empty);
    expect(decodeItem({ kind: "snapshot", snapshot: { threads: "x", projects: {} } })).toEqual(empty);
  });

  test("thread.updated maps to thread or removal", () => {
    expect(decodeItem({ kind: "thread.updated", thread: { id: "a" } })).toEqual({ kind: "thread", thread: bare });
    expect(decodeItem({ kind: "thread.updated", location: "archive", thread: { id: "a" } })).toEqual({
      kind: "thread.removed",
      id: "a",
    });
    expect(decodeItem({ kind: "thread.updated", thread: { id: 1 } })).toBeNull();
  });

  test("removals and project updates need an id", () => {
    expect(decodeItem({ kind: "thread.removed", threadId: "a" })).toEqual({ kind: "thread.removed", id: "a" });
    expect(decodeItem({ kind: "thread.removed", threadId: "" })).toBeNull();
    expect(decodeItem({ kind: "project.removed", projectId: "p" })).toEqual({ kind: "project.removed", id: "p" });
    expect(decodeItem({ kind: "project.removed" })).toBeNull();
    expect(decodeItem({ kind: "project.updated", project: { id: "p", title: "T" } })).toEqual({
      kind: "project",
      id: "p",
      project: { title: "T", repo: null },
    });
    expect(decodeItem({ kind: "project.updated", project: "p" })).toBeNull();
  });

  test("unknown kinds and non-objects are null", () => {
    for (const raw of [null, 1, "snapshot", [], {}, { kind: "other" }]) expect(decodeItem(raw)).toBeNull();
  });
});

describe("decodeListResult", () => {
  test("drops entries without a number and empty error texts", () => {
    const r = decodeListResult({
      entries: [null, { number: "1" }, { number: 3, stack: { number: 1, position: 2 }, isDraft: "yes" }],
      errors: ["", { message: "" }, { message: 1 }, null, "a"],
    });
    expect(r.rows.map((x) => [x.n, x.stack, x.draft, x.state, x.checks])).toEqual([[3, null, false, "open", null]]);
    expect(r.error).toBe("a");
  });

  test("narrows checks and review to known values", () => {
    const [row] = decodeListResult({
      entries: [{ number: 1, checksState: "passing", reviewDecision: "weird", mergeability: "conflicting" }],
    }).rows;
    expect([row?.checks, row?.review, row?.conflicting]).toEqual(["passing", null, true]);
  });
});

describe("decodeRunsSnapshot", () => {
  test("drops entries without their key fields and falls back per field", () => {
    expect(
      decodeRunsSnapshot({
        runs: [{ runId: "" }, { runId: "r", retired: 1, detail: 2 }],
        questions: [
          { runId: "r", name: "q", askedAt: "" },
          { runId: "r", name: "q", askedAt: "t", request: { choices: ["a", 1] }, thread: { threadId: "" } },
        ],
        workflows: [{ name: "" }, { name: "w", version: "2", triggers: ["x", 1] }],
        definition: { revision: "3" },
      }),
    ).toEqual({
      runs: [
        {
          runId: "r",
          workflow: "",
          title: "",
          status: "",
          detail: null,
          retired: false,
          resumesAt: null,
          updatedAt: "",
          parentRunId: null,
          parentStep: null,
          startedAt: "",
        },
      ],
      questions: [{ runId: "r", name: "q", title: "q", choices: ["a"], askedAt: "t", thread: null }],
      workflows: [{ name: "w", version: 0, triggers: ["x"] }],
      revision: null,
    });
  });
});

describe("decodeDefinitionFiles", () => {
  test("keeps an empty source and drops a missing one", () => {
    expect(
      decodeDefinitionFiles({
        directory: 1,
        files: [{ source: "" }, { workflows: ["a"] }, { source: "s", workflows: ["a", 2] }],
      }),
    ).toEqual({
      directory: null,
      files: [
        { source: "", workflows: [] },
        { source: "s", workflows: ["a"] },
      ],
    });
    expect(decodeDefinitionFiles(null)).toEqual({ directory: null, files: [] });
  });
});

describe("decodeRunSteps", () => {
  test("drops steps without a name", () => {
    expect(decodeRunSteps({ steps: [{ name: "" }, null, { name: "a", status: 1, threadId: "t" }] })).toEqual([
      { name: "a", status: "", threadId: "t" },
    ]);
  });
});

describe("decodeDetail", () => {
  test("autoMerge is true only when the host reports it on", () => {
    expect(decodeDetail({ labels: [], autoMergeEnabled: true }).autoMerge).toBe(true);
    expect(decodeDetail({ labels: [], autoMergeEnabled: false }).autoMerge).toBe(false);
    expect(decodeDetail({ labels: [] }).autoMerge).toBe(false);
  });
});

describe("decodeActivity", () => {
  const thread = (author: unknown, over: Record<string, unknown> = {}) => ({
    isResolved: false,
    comments: [{ author }],
    ...over,
  });
  const ann = { login: "ann", name: "Ann", isBot: false };

  test("counts per author, most first, with the name before the login", () => {
    const got = decodeActivity({
      reviewThreads: [thread({ login: "bob", name: null }), thread(ann), thread(ann)],
    });
    expect(got).toEqual({
      count: 3,
      by: [
        { name: "Ann", count: 2 },
        { name: "bob", count: 1 },
      ],
    });
  });

  test("a null author counts as ghost", () => {
    expect(decodeActivity({ reviewThreads: [thread(null)] })).toEqual({ count: 1, by: [{ name: "ghost", count: 1 }] });
  });

  test("drops bot threads, resolved threads and threads with no comment", () => {
    expect(
      decodeActivity({
        reviewThreads: [
          thread({ ...ann, isBot: true }),
          thread(ann, { isResolved: true }),
          { isResolved: false, comments: [] },
        ],
      }),
    ).toBeNull();
  });

  test("a thread whose last comment from a person is from the PR author is answered", () => {
    const bot = { login: "ci", name: null, isBot: true };
    expect(
      decodeActivity({
        author: { login: "me" },
        reviewThreads: [
          { isResolved: false, comments: [{ author: ann }, { author: { login: "me" } }, { author: bot }] },
        ],
      }),
    ).toBeNull();
  });

  test("a reviewer comment after the PR author's reply counts for that reviewer", () => {
    const bob = { login: "bob", name: "Bob", isBot: false };
    expect(
      decodeActivity({
        author: { login: "me" },
        reviewThreads: [
          { isResolved: false, comments: [{ author: ann }, { author: { login: "me" } }, { author: bob }] },
        ],
      }),
    ).toEqual({ count: 1, by: [{ name: "Bob", count: 1 }] });
  });

  test("a thread with more comments than T3 sent counts, even when the PR author wrote last", () => {
    expect(
      decodeActivity({
        author: { login: "me" },
        reviewThreads: [
          { isResolved: false, nextCommentsCursor: "c", comments: [{ author: ann }, { author: { login: "me" } }] },
        ],
      }),
    ).toEqual({ count: 1, by: [{ name: "Ann", count: 1 }] });
  });

  test("a null author does not match a PR with no author", () => {
    expect(decodeActivity({ author: null, reviewThreads: [thread(null)] })?.count).toBe(1);
  });

  test("counts overview threads", () => {
    expect(decodeActivity({ reviewThreads: [], overviewThreads: [thread(ann)] })?.count).toBe(1);
  });

  test("no threads, or a payload that is not an object, gives null", () => {
    expect(decodeActivity({ reviewThreads: [] })).toBeNull();
    expect(decodeActivity(null)).toBeNull();
  });
});
