import { describe, expect, test } from "bun:test";

import { defaultRules, parseRules, place, type BuildInput } from "../src/server/build-tree.ts";
import { decodeThread } from "../src/server/t3.ts";
import { RULES, type RuleId } from "../src/shared/rules.ts";
import { allThreads, type Group, type LinearIssue, type ThreadNode } from "../src/shared/tree.ts";

const NOW = Date.parse("2026-11-12T12:00:00.000Z");
let clock = 0;

/** A raw shell thread, as `orchestration.subscribeShell` sends it. */
function shell(id: string, title: string, over: Record<string, unknown> = {}) {
  clock += 1;
  return {
    id,
    projectId: "p1",
    title,
    providerInstanceId: "claudeAgent",
    branch: null,
    worktreePath: null,
    pullRequests: [],
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: id },
    forkedFrom: null,
    activeProviderThreadId: null,
    latestRunId: null,
    activeRunId: null,
    status: "idle",
    pendingRuntimeRequest: null,
    latestVisibleMessage: null,
    latestUserMessageAt: null,
    hasActionableProposedPlan: false,
    itemCount: 1,
    visibleItemCount: 1,
    createdAt: new Date(Date.parse("2026-11-12T08:00:00.000Z") + clock * 1000).toISOString(),
    updatedAt: `2026-11-12T09:${String(clock).padStart(2, "0")}:00.000Z`,
    archivedAt: null,
    settledOverride: null,
    settledAt: null,
    deletedAt: null,
    ...over,
  };
}

const pr = (number: number, source: string, state = "open", stack: object | null = null) => ({
  host: "github.com",
  repository: "org/repo",
  number,
  url: `https://github.com/org/repo/pull/${number}`,
  source,
  linkedAt: "2026-11-12T08:00:00.000Z",
  snapshot: {
    state,
    title: "x",
    headBranch: "h",
    baseBranch: "b",
    isDraft: false,
    updatedAt: null,
    syncedAt: "2026-11-12T08:00:00.000Z",
  },
  stack,
});

const SETTLED = { settledAt: "2026-11-12T09:00:00.000Z", settledOverride: "settled" };

function inputOf(raws: object[], spawners: Record<string, string> = {}, over: Partial<BuildInput> = {}): BuildInput {
  return {
    threads: raws.map((r) => decodeThread(r)!),
    projects: new Map([
      ["p1", { title: "frontend", repo: "acme/frontend" }],
      ["p2", { title: "backend", repo: null }],
    ]),
    spawnerOf: (id) => spawners[id],
    environmentId: "env-1",
    settled: false,
    now: NOW,
    ...over,
  };
}

const ON = defaultRules();
const keys = (m: Record<string, string>) => ({ mapKeyOf: (id: string) => m[id] ?? null });
const projectOf = (raws: object[], spawners: Record<string, string> = {}, over: Partial<BuildInput> = {}) =>
  place(inputOf(raws, spawners, over), ON, "project");
const answers: Record<string, LinearIssue> = {
  "WEB-1": { project: { id: "x", name: "Proj x", url: "u" }, milestone: null },
  "WEB-2": { project: { id: "x", name: "Proj x", url: "u" }, milestone: null },
  "WEB-3": { project: { id: "x", name: "Proj x", url: "u" }, milestone: null },
};
const linearOf = (raws: object[], spawners: Record<string, string> = {}, over: Partial<BuildInput> = {}) =>
  place(inputOf(raws, spawners, { linearOf: (k) => answers[k], ...over }), ON, "linear");

const labels = (b: Group[]) => b.map((x) => x.label);
const titles = (ts: ThreadNode[]) => ts.map((t) => t.title);
const child = (b: Group[], ...path: string[]): Group =>
  path.reduce<Group>((cur, l) => cur.groups.find((x) => x.label === l)!, { groups: b } as Group);
const kinds = (b: Group[]): Record<string, string | undefined> =>
  Object.fromEntries(b.flatMap((g) => [[g.id, g.kind], ...Object.entries(kinds(g.groups))]));

/** One running run `r1`; its step thread needs `workflowRun.runId` "r1". */
const runsOf = (title: string) => ({
  runs: [
    {
      runId: "r1",
      workflow: "ship",
      title,
      status: "running",
      detail: null,
      retired: false,
      resumesAt: null,
      updatedAt: "2026-11-12T11:00:00.000Z",
      parentRunId: null,
      parentStep: null,
      startedAt: "2026-11-12T08:30:00.000Z",
    },
  ],
  questions: [],
});

/** WEB-1 holds #10, WEB-2 #11, WEB-3 #12; each thread lists the stack. */
const stacked = () => [
  shell("s3", "WEB-3 top", { pullRequests: [pr(12, "created"), pr(10, "stack"), pr(11, "stack")] }),
  shell("s1", "WEB-1 base", {
    pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack"), pr(12, "stack")],
  }),
  shell("s2", "WEB-2 middle", { pullRequests: [pr(11, "created"), pr(10, "stack"), pr(12, "stack")] }),
];

describe("defaultRules", () => {
  test("follows the RULES order", () => {
    expect(ON).toEqual(RULES.filter((r) => r.on).map((r) => r.id));
    expect(ON).toEqual(["lineage", "review", "stack"]);
  });
});

describe("Lineage group rule", () => {
  test("a member goes under its head, not in a stack group", () => {
    const raws = [shell("chart", "Wayfinder"), shell("t1", "WEB-1 a"), shell("other", "other")];
    const tree = projectOf(raws, { t1: "chart", other: "chart" }, keys({ t1: "/m/x" }));
    expect(tree[0].groups).toEqual([]);
    const [head] = tree[0].threads;
    expect(titles(head.children)).toEqual(["WEB-1 a", "other"]);
  });

  test("Linear layout: a member stays under its head and gets its T3 project", () => {
    const raws = [shell("chart", "Wayfinder"), shell("t1", "WEB-1 a", { projectId: "p2" })];
    const tree = linearOf(raws, { t1: "chart" }, keys({ t1: "/m/x" }));
    const head = tree.flatMap(allThreads).find((t) => t.id === "chart")!;
    expect(head.children.map((c) => [c.title, c.t3Project])).toEqual([["WEB-1 a", { id: "p2", label: "backend" }]]);
  });

  test("a sub-map header and a member under it get no launchedBy", () => {
    const raws = [
      shell("chart", "Wayfinder"),
      shell("t", "ticket", SETTLED),
      shell("u", "other ticket"),
      shell("s", "sub ticket"),
    ];
    const tree = projectOf(
      raws,
      { t: "chart", u: "chart", s: "t" },
      { ...keys({ t: "/m/p", u: "/m/p", s: "/m/s" }), settled: false },
    );
    const [head] = tree[0].threads;
    const sub = head.children.find((c) => c.map?.header)!;
    expect(sub.detail.launchedBy).toBeNull();
    expect(sub.children[0].detail.launchedBy).toBeNull();
  });
});

describe("Reviews rule", () => {
  test("a review goes into Reviews, with no subgroups; a review run too", () => {
    const raws = [
      shell("r", "Review #1 WEB-1"),
      shell("st", "step", { workflowRun: { runId: "r1", workflow: "ship", step: "go" } }),
    ];
    const over = { runs: runsOf("Review #9 WEB-4"), origin: "http://t3" };
    const p = projectOf(raws, {}, over);
    expect(labels(p[0].groups)).toEqual(["Reviews"]);
    const reviews = child(p, "frontend", "Reviews");
    expect(reviews.groups).toEqual([]);
    expect(reviews.threads.map((t) => t.key ?? "").toSorted()).toEqual(["WEB-1", "WEB-4"]);
    const l = linearOf(raws, {}, over);
    expect(l.map((g) => g.id)).toEqual(["lf:reviews"]);
    expect(l[0].groups).toEqual([]);
    expect(l[0].threads.map((t) => t.key ?? "").toSorted()).toEqual(["WEB-1", "WEB-4"]);
  });
});

describe("PR stack rule", () => {
  const withMates = () => [
    ...stacked(),
    shell("loose", "loose thread", { pullRequests: [pr(12, "stack"), pr(10, "stack")] }),
  ];

  test("project: every stack thread, keyed or not, goes to the stack group with a rail", () => {
    const tree = projectOf(withMates());
    expect(labels(tree[0].groups)).toEqual(["PR stack #10"]);
    const g = child(tree, "frontend", "PR stack #10");
    expect(g.kind).toBe("stack");
    expect(g.stack).toEqual({ id: "s10", total: 3, base: "main" });
    expect(titles(g.threads).toSorted()).toEqual(["WEB-1 base", "WEB-2 middle", "WEB-3 top", "loose thread"]);
  });

  test("Linear: the lowest keyed thread places the whole stack in one stack branch", () => {
    const tree = linearOf(withMates());
    expect(tree.map((g) => g.id)).toEqual(["lp:x"]);
    const groups = tree[0].groups[0].groups;
    expect(groups.map((g) => g.label)).toEqual(["PR stack #10"]);
    expect(groups[0].id).toBe("lm:x:none:s10:PR stack #10");
    expect(groups[0].threads).toHaveLength(4);
  });

  test("Linear: a stack with no placer is loose threads: a keyed review places by its own key, the keyless mate is loose", () => {
    const raws = [
      shell("rv", "Review #11 WEB-1", { pullRequests: [pr(11, "created"), pr(10, "stack")] }),
      shell("m", "mate", { pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack")] }),
    ];
    const tree = place(inputOf(raws, {}, { linearOf: (k) => answers[k] }), ["stack", "review"], "linear");
    expect(tree.map((g) => g.id)).toEqual(["lp:x", "lf:loose"]);
    expect(titles(tree[0].groups[0].groups.flatMap((g) => g.threads))).toEqual(["Review #11 WEB-1"]);
    expect(titles(tree[1].groups.flatMap((g) => g.threads))).toEqual(["mate"]);
  });

  test("Linear: a Lineage map head in a stack with no placer still places by its map", () => {
    const raws = [
      shell("chart", "Wayfinder", { pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack")] }),
      shell("t1", "WEB-1 a"),
      shell("o", "other", { pullRequests: [pr(11, "created"), pr(10, "stack")] }),
    ];
    const tree = linearOf(raws, { t1: "chart" }, keys({ t1: "/m/x" }));
    expect(tree.map((g) => g.id)).toEqual(["lp:x", "lf:loose"]);
    expect(tree[0].groups[0].groups.flatMap((g) => g.threads).map((t) => t.id)).toEqual(["chart"]);
    expect(titles(tree[1].groups.flatMap((g) => g.threads))).toEqual(["other"]);
  });

  test("Linear: a stack with no key is loose and nests under its spawner", () => {
    const raws = [
      shell("lead", "lead"),
      shell("a", "a", { pullRequests: [pr(20, "created"), pr(21, "stack")] }),
      shell("b", "b", { pullRequests: [pr(21, "created"), pr(20, "stack")] }),
    ];
    const tree = linearOf(raws, { a: "lead", b: "lead" });
    expect(tree.map((g) => g.id)).toEqual(["lf:loose"]);
    expect(tree[0].groups).toEqual([]);
    expect(titles(tree[0].threads)).toEqual(["lead"]);
    expect(titles(tree[0].threads[0].children)).toEqual(["a", "b"]);
  });
});

describe("loose threads with an issue key", () => {
  test("project: they stay loose in the project; Linear: a milestone, No project, or the loose branch", () => {
    const raws = [shell("a", "WEB-1 a"), shell("b", "WEB-9 b"), shell("c", "no key")];
    const p = projectOf(raws);
    expect(p[0].groups).toEqual([]);
    expect(titles(p[0].threads)).toEqual(["WEB-1 a", "WEB-9 b", "no key"]);
    const tree = linearOf(raws);
    expect(tree.map((g) => g.id)).toEqual(["lp:x", "lf:none", "lf:loose"]);
    expect(tree[0].groups[0].threads.map((t) => t.title)).toEqual(["WEB-1 a"]);
    expect(tree[1].threads.map((t) => t.title)).toEqual(["WEB-9 b"]);
    expect(tree[2].threads.map((t) => t.title)).toEqual(["no key"]);
  });
});

describe("Lineage rule", () => {
  test("a run is never nested", () => {
    const all = [
      shell("lead", "lead"),
      shell("st", "step", { workflowRun: { runId: "r1", workflow: "ship", step: "go" } }),
    ];
    const tree = projectOf(all, { st: "lead" }, { runs: runsOf("Nightly") });
    const threads = tree[0].threads;
    expect(threads.map((t) => t.id).toSorted()).toEqual(["lead", "run:r1"]);
    expect(threads.find((t) => t.id === "lead")!.children).toEqual([]);
  });
});

describe("chain order", () => {
  test("a rule that is not in the list claims nothing", () => {
    const tree = place(inputOf([shell("a", "WEB-1 a")]), [] as RuleId[], "project");
    expect(tree[0].groups).toEqual([]);
    expect(titles(tree[0].threads)).toEqual(["WEB-1 a"]);
  });
});

describe("Home", () => {
  test("Linear: a keyless child nests under a keyed or review spawner", () => {
    const raws = [shell("lead", "WEB-1 lead"), shell("rev", "Review #1 WEB-2"), shell("k1", "k1"), shell("k2", "k2")];
    const tree = linearOf(raws, { k1: "lead", k2: "rev" });
    const by = (id: string) => tree.flatMap(allThreads).find((t) => t.id === id)!;
    expect(tree.some((g) => g.id === "lf:loose")).toBe(false);
    expect(titles(by("lead").children)).toEqual(["k1"]);
    expect(titles(by("rev").children)).toEqual(["k2"]);
  });
});

describe("kind", () => {
  test("project layout sets it on every group", () => {
    const raws = [
      shell("rev", "Review #1 WEB-5"),
      ...stacked(),
      shell("loose", "loose thread", { pullRequests: [pr(12, "stack"), pr(10, "stack")] }),
      shell("plain", "plain thread"),
    ];
    expect(kinds(projectOf(raws))).toEqual({
      "p:p1": "project",
      "g:p1:Reviews": "review",
      "g:p1:PR stack #10": "stack",
    });
  });

  test("Linear layout sets it on every group; a stack branch is a stack, whatever its label", () => {
    const raws = [
      shell("rev", "Review #1 WEB-5"),
      ...stacked(),
      shell("none", "WEB-9 none"),
      shell("plain", "plain thread"),
    ];
    const k = kinds(linearOf(raws));
    expect(k["lp:x"]).toBe("linear-project");
    expect(k["lm:x:none"]).toBe("milestone");
    expect(k["lm:x:none:s10:PR stack #10"]).toBe("stack");
    expect(k["lf:none"]).toBe("no-project");
    expect(k["lf:reviews"]).toBe("review");
    expect(Object.values(k).every((v) => v !== undefined)).toBe(true);
  });
});

describe("parseRules", () => {
  test("no parameter: the default chain; empty: all rules off", () => {
    expect(parseRules(null)).toEqual(ON);
    expect(parseRules("")).toEqual([]);
  });

  test("unknown and repeated ids drop, the first repeat wins", () => {
    expect(parseRules("lineage,x,review,lineage,review,stack")).toEqual(["lineage", "review", "stack"]);
  });

  test("map and nest drop; lineage goes first and the other order stays", () => {
    expect(parseRules("nest,stack,map")).toEqual(["stack"]);
    expect(parseRules("stack,review,lineage")).toEqual(["lineage", "stack", "review"]);
  });

  test("a sent key drops as unknown", () => {
    expect(parseRules("key,stack,review")).toEqual(["stack", "review"]);
  });
});

describe("Rule order", () => {
  const chain = (...ids: RuleId[]) => ids;
  const DEFAULT = chain("lineage", "review", "stack");
  const REVIEW_LAST = chain("lineage", "stack", "review");
  const without = (id: RuleId) => DEFAULT.filter((r) => r !== id);
  const projectBy = (rules: RuleId[], raws: object[], spawners: Record<string, string> = {}, over = {}) =>
    place(inputOf(raws, spawners, over), rules, "project");
  const linearBy = (rules: RuleId[], raws: object[], spawners: Record<string, string> = {}, over = {}) =>
    place(inputOf(raws, spawners, { linearOf: (k) => answers[k], ...over }), rules, "linear");
  /** Thread id to the labels of the groups that hold it, outer first. */
  const homes = (b: Group[], path: string[] = []): Record<string, string> =>
    Object.assign(
      {},
      ...b.flatMap((g) => [
        Object.fromEntries(g.threads.map((t) => [t.id, [...path, g.label].join(" > ")])),
        homes(g.groups, [...path, g.label]),
      ]),
    );

  /** A review and a keyed base in one stack. */
  const reviewed = () => [
    shell("rv", "Review #11", { pullRequests: [pr(11, "created"), pr(10, "stack")] }),
    shell("base", "WEB-1 base", { pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack")] }),
  ];

  /** WEB-1 and WEB-2 in one stack, with a keyless mate; Linear puts them in two milestones. */
  const split = () => [
    shell("a", "WEB-1 a", {
      pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack"), pr(12, "stack")],
    }),
    shell("b", "WEB-2 b", { pullRequests: [pr(11, "created"), pr(10, "stack"), pr(12, "stack")] }),
    shell("m", "mate", { pullRequests: [pr(12, "created"), pr(10, "stack"), pr(11, "stack")] }),
  ];
  const milestones = {
    linearOf: (k: string) =>
      k === "WEB-1"
        ? { project: answers["WEB-1"].project, milestone: { id: "m1", name: "One", targetDate: "2026-12-01" } }
        : k === "WEB-2"
          ? { project: answers["WEB-2"].project, milestone: { id: "m2", name: "Two", targetDate: "2026-12-02" } }
          : undefined,
  };

  test("the default order puts a review in Reviews, in both layouts", () => {
    expect(homes(projectBy(DEFAULT, reviewed())).rv).toBe("frontend > Reviews");
    expect(homes(linearBy(DEFAULT, reviewed())).rv).toBe("Reviews");
  });

  test("Reviews below PR stack: a review in a stack shows in its stack", () => {
    expect(homes(projectBy(REVIEW_LAST, reviewed())).rv).toBe("frontend > PR stack #10");
    const l = linearBy(REVIEW_LAST, reviewed());
    expect(l.map((g) => g.label)).not.toContain("Reviews");
    expect(homes(l).rv).toBe("Proj x > No milestone > PR stack #10");
  });

  test("a stack with keys of two milestones is one branch, in the milestone of the lowest keyed thread", () => {
    expect(homes(projectBy(DEFAULT, split()))).toMatchObject({
      a: "frontend > PR stack #10",
      b: "frontend > PR stack #10",
      m: "frontend > PR stack #10",
    });
    const l = homes(linearBy(DEFAULT, split(), {}, milestones));
    expect(l).toEqual({
      a: "Proj x > One > PR stack #10",
      b: "Proj x > One > PR stack #10",
      m: "Proj x > One > PR stack #10",
    });
  });

  test("Map group off: no map group, the member places by the next rules", () => {
    const raws = [shell("chart", "Wayfinder"), shell("t1", "WEB-1 a")];
    const m = keys({ t1: "/m/x" });
    expect(homes(projectBy(DEFAULT, raws, { t1: "chart" }, m)).t1).toBeUndefined();
    const p = projectBy(without("lineage"), raws, { t1: "chart" }, m);
    expect(homes(p).t1).toBe("frontend");
    expect(p[0].threads.flatMap((t) => t.children)).toEqual([]);
    const on = linearBy(DEFAULT, raws, { t1: "chart" }, m);
    expect(titles(on.flatMap(allThreads).find((t) => t.id === "chart")!.children)).toEqual(["WEB-1 a"]);
    const off = linearBy(without("lineage"), raws, { t1: "chart" }, m);
    expect(homes(off).t1).toContain("Proj x");
    expect(off.flatMap(allThreads).filter((t) => t.id === "chart")[0].children).toEqual([]);
    expect(off.flatMap(allThreads).some((t) => t.children.some((c) => c.id === "t1"))).toBe(false);
  });

  test("Reviews off: a review is a loose thread, which Linear places by its key", () => {
    const raws = [shell("r", "Review #1 WEB-1")];
    expect(homes(projectBy(without("review"), raws)).r).toBe("frontend");
    expect(homes(linearBy(without("review"), raws)).r).toContain("Proj x");
  });

  test("PR stack off: no stack group, and the thread rail data stays", () => {
    const p = projectBy(without("stack"), [
      ...stacked(),
      shell("m", "mate", { pullRequests: [pr(12, "stack"), pr(10, "stack")] }),
    ]);
    expect(p[0].groups).toEqual([]);
    expect(p[0].threads).toHaveLength(4);
    expect(p[0].threads[0].stack).toBeDefined();
    const l = linearBy(without("stack"), stacked());
    expect(Object.values(kinds(l))).not.toContain("stack");
    expect(Object.values(homes(l)).every((h) => h === "Proj x > No milestone")).toBe(true);
  });

  test("a settled keyed stack thread with a live mate is held, in both layouts", () => {
    const raws = [
      shell("a", "WEB-1 a", {
        ...SETTLED,
        pullRequests: [pr(10, "created", "open", { base: "main" }), pr(11, "stack")],
      }),
      shell("b", "WEB-2 b", { pullRequests: [pr(11, "created"), pr(10, "stack")] }),
    ];
    const rows = (g: Group): ThreadNode[] => [...g.threads, ...g.groups.flatMap(rows)];
    const held = (b: Group[]) => b.flatMap(rows).find((t) => t.id === "a")?.held;
    expect(held(projectOf(raws))).toBe(true);
    expect(held(linearOf(raws))).toBe(true);
  });
});
