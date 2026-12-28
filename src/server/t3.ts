/**
 * The T3 shell stream: `orchestration.subscribeShell` over Effect RPC with JSON frames.
 * All protocol knowledge lives here, so a protocol change breaks only this module.
 */
import { homedir } from "node:os";
import { join } from "node:path";

import * as v from "valibot";

import { PROJECT_ICON_COLORS, type ProjectColor } from "../shared/project-colors.ts";
import type { Conn, OpenComments, PrNode } from "../shared/tree.ts";

export const USERDATA = process.env.T3_USERDATA ?? join(homedir(), ".t3", "userdata");

export type Pr = {
  n: number;
  url: string;
  host: string;
  repository: string;
  /** Snapshot `updatedAt`; empty before the first sync. */
  updatedAt: string;
  /** Snapshot `syncedAt`, the time T3 last synced the link and its `stack`; empty before the first sync. */
  syncedAt: string;
  source: string;
  state: string;
  draft: boolean | null;
  checks: string | null;
  review: string | null;
  mergeability: string | null;
  /** Head and base branch names of the PR. */
  head: string | null;
  base: string | null;
  stackBase: string | null;
  /** GitHub number of the stack. */
  stackNumber: number | null;
  /** Open PR numbers of the stack, base first, as T3 reports them. */
  stackLayers: number[] | null;
  /** All PR numbers of the stack, merged ones too, base first. */
  stackSlots: number[] | null;
  /** Head branch of each stack slot, parallel to `stackSlots`. */
  stackHeads: (string | null)[] | null;
  title: string | null;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
};

export type Thread = {
  id: string;
  projectId: string;
  title: string;
  status: string;
  parentThreadId: string | null;
  sideChat: boolean;
  groupId: string | null;
  pending: { kind: string | null; createdAt: string | null; blocking: boolean | null } | null;
  guestMessages: number | null;
  activityRunStatus: string | null;
  blockedOnThreadWait: boolean;
  /** The agent waits on its own background work and goes on by itself. T3 then holds the completion of a completed run. */
  waitsOnBackground: boolean;
  hasPlan: boolean;
  interactionMode: string | null;
  latestRunCompletedAt: string | null;
  lastVisitedAt: string | null;
  activityRunStartedAt: string | null;
  latestRunStartedAt: string | null;
  settledAt: string | null;
  snoozedUntil: string | null;
  updatedAt: string;
  gone: boolean;
  prs: Pr[];
  lastError: string | null;
  lastErrorClass: string | null;
  lastErrorCode: string | null;
  limitResetAt: string | null;
  autoResume: boolean;
  stopRequested: boolean;
  model: string | null;
  branch: string | null;
  worktreePath: string | null;
  forkedFromThreadId: string | null;
  delegatedFromTitle: string | null;
  linkLabel: string | null;
  createdBy: string | null;
  creationSource: string | null;
  createdAt: string | null;
  goal: { objective: string; status: string } | null;
  tags: string[];
  pinned: boolean;
  /** Set on a step thread: the run, its workflow and the step it runs. */
  workflowRun: { runId: string; workflow: string; step: string } | null;
};

/** The `projectIcon` of a T3 project. */
export type ProjectIcon =
  | { kind: "lucide"; name: string; color: ProjectColor }
  | { kind: "emoji"; emoji: string }
  | { kind: "monogram"; text: string; color: ProjectColor };

/** `path` is the project's workspace root. */
export type Project = { title: string; repo: string | null; path?: string; icon?: ProjectIcon; faviconPath?: string };

/** An icon file: its bytes and `Content-Type`. */
export type IconImage = { bytes: Uint8Array<ArrayBuffer>; type: string };

/** The fields of `WorkflowRunsSnapshot` that the app reads. */
export type RunsSnapshot = {
  runs: {
    runId: string;
    workflow: string;
    title: string;
    status: string;
    detail: string | null;
    retired: boolean;
    resumesAt: string | null;
    updatedAt: string;
    parentRunId: string | null;
    parentStep: string | null;
    startedAt: string;
  }[];
  questions: {
    runId: string;
    name: string;
    title: string;
    choices: string[];
    askedAt: string;
    thread: { threadId: string; environmentId: string | null } | null;
  }[];
  /** The newest version of each registered workflow. */
  workflows?: { name: string; version: number; triggers: string[] }[];
  /** `definition.revision`: goes up when T3 loads the workflow files again. Null when the snapshot has none. */
  revision?: number | null;
};

export type StreamEvent =
  /** `fresh` marks the first snapshot of a connection, which replaces all state. Later snapshot items carry project metadata only. */
  | { kind: "snapshot"; fresh: boolean; threads: Thread[]; projects: [string, Project][] }
  | { kind: "thread"; thread: Thread }
  | { kind: "thread.removed"; id: string }
  | { kind: "project"; id: string; project: Project }
  | { kind: "project.removed"; id: string };

/** Every field below falls back instead of failing: the protocol is internal and changes. */
const S = v.fallback(v.nullable(v.string()), null);
const N = v.fallback(v.nullable(v.number()), null);
const B = v.fallback(v.nullable(v.boolean()), null);
const Any = v.optional(v.unknown());
const NonEmpty = v.pipe(v.string(), v.minLength(1));

/** An object whose fields all fall back; anything that is not an object decodes as `{}`. */
const obj = <E extends v.ObjectEntries>(entries: E) => {
  const schema = v.object(entries);
  return v.fallback(schema, () => v.parse(schema, {}));
};

/** An array that drops items failing `item`; anything that is not an array decodes as `[]`. */
const listOf = <T extends v.GenericSchema>(item: T) =>
  v.pipe(
    v.fallback(v.array(v.unknown()), []),
    v.transform((a) =>
      a.flatMap((x) => {
        const r = v.safeParse(item, x);
        return r.success ? [r.output] : [];
      }),
    ),
  );

/** Shows the home folder as `~`, only at a path boundary. On Windows the match ignores case and the rest uses `\`. */
export const tilde = (p: string | null, home = homedir(), windows = process.platform === "win32"): string | null => {
  if (p === null) return p;
  if (!windows) return p === home || p.startsWith(`${home}/`) ? `~${p.slice(home.length)}` : p;
  const rest = p.slice(home.length);
  return p.slice(0, home.length).toLowerCase() === home.toLowerCase() && /^([\\/]|$)/.test(rest)
    ? `~${rest.replaceAll("/", "\\")}`
    : p;
};

const PrSchema = v.pipe(
  v.object({
    number: v.number(),
    url: S,
    host: S,
    repository: S,
    source: S,
    stack: obj({
      base: S,
      number: N,
      layers: v.fallback(v.nullable(v.array(obj({ state: Any, number: N, headBranch: S }))), null),
    }),
    snapshot: obj({
      state: S,
      updatedAt: S,
      syncedAt: S,
      isDraft: B,
      checksState: S,
      reviewDecision: S,
      mergeability: S,
      headBranch: S,
      baseBranch: S,
      title: S,
      additions: N,
      deletions: N,
      changedFiles: N,
    }),
  }),
  v.transform(({ number, url, host, repository, source, stack, snapshot: s }): Pr => ({
    n: number,
    url: url ?? "",
    host: host ?? "",
    repository: repository ?? "",
    updatedAt: s.updatedAt ?? "",
    syncedAt: s.syncedAt ?? "",
    source: source ?? "",
    /** A link not synced yet has no snapshot; count it as open. */
    state: s.state ?? "open",
    draft: s.isDraft,
    checks: s.checksState,
    review: s.reviewDecision,
    mergeability: s.mergeability,
    head: s.headBranch,
    base: s.baseBranch,
    stackBase: stack.base,
    stackNumber: stack.number,
    stackLayers: stack.layers?.flatMap((l) => (l.state === "open" && l.number !== null ? [l.number] : [])) ?? null,
    stackSlots: stack.layers?.flatMap((l) => (l.number !== null ? [l.number] : [])) ?? null,
    stackHeads: stack.layers?.flatMap((l) => (l.number !== null ? [l.headBranch] : [])) ?? null,
    title: s.title,
    additions: s.additions,
    deletions: s.deletions,
    changedFiles: s.changedFiles,
  })),
);

const PendingSchema = obj({ kind: S, createdAt: S, blocking: B });

const TaskSchema = v.object({ kind: v.string(), awaited: Any, needsUserAction: Any });

/**
 * The T3 rule `backgroundWorkHoldsCompletion`: a command or a monitor holds only when the agent awaits it, any other
 * kind always holds. Work that only the user can finish cancels the hold, so the thread does not hide from the user.
 */
const holdsCompletion = (tasks: v.InferOutput<typeof TaskSchema>[]) =>
  !tasks.some((t) => t.needsUserAction === true) &&
  tasks.some((t) => t.awaited === true || (t.kind !== "command" && t.kind !== "monitor"));

/** Lenient decode: many shell fields are optional, and unknown fields are ignored. */
const ThreadSchema = v.pipe(
  v.object({
    id: NonEmpty,
    projectId: S,
    title: S,
    status: S,
    lineage: obj({ parentThreadId: S, sideChat: Any }),
    group: obj({ id: S }),
    pendingRuntimeRequest: Any,
    pendingGuestMessageCount: N,
    activityRunStatus: S,
    blockedOnThreadWait: Any,
    pendingBackgroundTasks: listOf(TaskSchema),
    hasActionableProposedPlan: Any,
    interactionMode: S,
    latestRunCompletedAt: S,
    lastVisitedAt: S,
    activityRunStartedAt: S,
    latestRunStartedAt: S,
    settledAt: S,
    snoozedUntil: S,
    updatedAt: S,
    archivedAt: Any,
    deletedAt: Any,
    pullRequests: listOf(PrSchema),
    lastError: S,
    lastErrorClass: S,
    lastErrorCode: S,
    usageLimitResetAt: S,
    limitRecovery: obj({ resetAt: S, autoResume: Any }),
    latestRunStopRequested: Any,
    modelSelection: obj({ model: S }),
    branch: S,
    worktreePath: S,
    forkedFrom: obj({ threadId: S }),
    delegatedFrom: obj({ title: S }),
    linkOrigin: obj({ label: S }),
    createdBy: S,
    creationSource: S,
    createdAt: S,
    goal: v.fallback(v.nullable(v.object({ objective: v.string(), status: v.string() })), null),
    tags: listOf(v.string()),
    pinnedAt: S,
    workflowRun: obj({ runId: S, workflow: S, step: S }),
  }),
  v.transform((t): Thread => ({
    id: t.id,
    projectId: t.projectId ?? "",
    title: t.title ?? "",
    status: t.status ?? "idle",
    parentThreadId: t.lineage.parentThreadId,
    sideChat: t.lineage.sideChat === true,
    groupId: t.group.id,
    pending: t.pendingRuntimeRequest ? v.parse(PendingSchema, t.pendingRuntimeRequest) : null,
    guestMessages: t.pendingGuestMessageCount,
    activityRunStatus: t.activityRunStatus,
    blockedOnThreadWait: t.blockedOnThreadWait === true,
    waitsOnBackground: holdsCompletion(t.pendingBackgroundTasks),
    hasPlan: t.hasActionableProposedPlan === true,
    interactionMode: t.interactionMode,
    latestRunCompletedAt: t.latestRunCompletedAt,
    lastVisitedAt: t.lastVisitedAt,
    activityRunStartedAt: t.activityRunStartedAt,
    latestRunStartedAt: t.latestRunStartedAt,
    settledAt: t.settledAt,
    snoozedUntil: t.snoozedUntil,
    updatedAt: t.updatedAt ?? "",
    gone: !!t.archivedAt || !!t.deletedAt,
    prs: t.pullRequests,
    lastError: t.lastError,
    lastErrorClass: t.lastErrorClass,
    lastErrorCode: t.lastErrorCode,
    limitResetAt: t.usageLimitResetAt ?? t.limitRecovery.resetAt,
    autoResume: t.limitRecovery.autoResume === true,
    stopRequested: t.latestRunStopRequested === true,
    model: t.modelSelection.model,
    branch: t.branch,
    worktreePath: tilde(t.worktreePath),
    forkedFromThreadId: t.forkedFrom.threadId,
    delegatedFromTitle: t.delegatedFrom.title,
    linkLabel: t.linkOrigin.label,
    createdBy: t.createdBy,
    creationSource: t.creationSource,
    createdAt: t.createdAt,
    goal: t.goal,
    tags: t.tags,
    pinned: t.pinnedAt !== null,
    workflowRun: t.workflowRun.runId
      ? { runId: t.workflowRun.runId, workflow: t.workflowRun.workflow ?? "", step: t.workflowRun.step ?? "" }
      : null,
  })),
);

const IconText = v.pipe(v.string(), v.minLength(1), v.maxLength(64));
const IconColor = v.picklist(PROJECT_ICON_COLORS);
const IconSchema = v.fallback(
  v.nullable(
    v.variant("kind", [
      v.object({ kind: v.literal("lucide"), name: IconText, color: IconColor }),
      v.object({ kind: v.literal("emoji"), emoji: IconText }),
      v.object({ kind: v.literal("monogram"), text: IconText, color: IconColor }),
    ]),
  ),
  null,
);

/** A project as `[id, project]`; `repo` is `owner/name` from `repositoryIdentity`, or null when a part is absent. */
const ProjectSchema = v.pipe(
  v.object({
    id: NonEmpty,
    title: S,
    workspaceRoot: S,
    repositoryIdentity: obj({ owner: S, name: S }),
    projectIcon: IconSchema,
    faviconPath: S,
  }),
  v.transform(
    ({
      id,
      title,
      workspaceRoot,
      repositoryIdentity: { owner, name },
      projectIcon,
      faviconPath,
    }): [string, Project] => [
      id,
      {
        title: title ?? id,
        repo: owner && name ? `${owner}/${name}` : null,
        ...(workspaceRoot && { path: workspaceRoot }),
        ...(projectIcon && { icon: projectIcon }),
        ...(faviconPath && { faviconPath }),
      },
    ],
  ),
);

/** One shell stream item as an event. Archived items map to removals: the app never shows them. */
const ItemSchema = v.variant("kind", [
  v.pipe(
    v.object({
      kind: v.literal("snapshot"),
      snapshot: obj({ threads: listOf(ThreadSchema), projects: listOf(ProjectSchema) }),
    }),
    v.transform(({ snapshot }): StreamEvent => ({ kind: "snapshot", fresh: false, ...snapshot })),
  ),
  v.pipe(
    v.object({ kind: v.literal("thread.updated"), location: Any, thread: ThreadSchema }),
    v.transform(({ location, thread }): StreamEvent =>
      location === "archive" ? { kind: "thread.removed", id: thread.id } : { kind: "thread", thread },
    ),
  ),
  v.pipe(
    v.object({ kind: v.literal("thread.removed"), threadId: NonEmpty }),
    v.transform(({ threadId }): StreamEvent => ({ kind: "thread.removed", id: threadId })),
  ),
  v.pipe(
    v.object({ kind: v.literal("project.updated"), project: ProjectSchema }),
    v.transform(({ project: [id, project] }): StreamEvent => ({ kind: "project", id, project })),
  ),
  v.pipe(
    v.object({ kind: v.literal("project.removed"), projectId: NonEmpty }),
    v.transform(({ projectId }): StreamEvent => ({ kind: "project.removed", id: projectId })),
  ),
]);

/** Returns null when the thread has no usable id. */
export function decodeThread(raw: unknown): Thread | null {
  const r = v.safeParse(ThreadSchema, raw);
  return r.success ? r.output : null;
}

/** Returns null for an unknown kind or an item without its required id. */
export function decodeItem(raw: unknown): StreamEvent | null {
  const r = v.safeParse(ItemSchema, raw);
  return r.success ? r.output : null;
}

const CHECKS = ["passing", "failing", "pending"] as const;
const REVIEWS_STATE = ["approved", "changes-requested", "review-required"] as const;
const narrow = <T extends string>(s: string | null, set: readonly T[]): T | null => set.find((x) => x === s) ?? null;
export const narrowChecks = (s: string | null): PrNode["checks"] => narrow(s, CHECKS);
export const narrowReview = (s: string | null): PrNode["review"] => narrow(s, REVIEWS_STATE);

/** A PR row of `pullRequests.list`: the node fields, plus where the PR lives. */
export type ListRow = PrNode & { host: string; projectId: string };

const ListRowSchema = v.pipe(
  v.object({
    number: v.number(),
    repository: S,
    url: S,
    state: S,
    isDraft: Any,
    checksState: S,
    reviewDecision: S,
    mergeability: Any,
    title: S,
    headBranch: S,
    baseBranch: S,
    stack: obj({ number: N, position: N, size: N }),
    host: S,
    projectId: S,
  }),
  v.transform((o): ListRow => ({
    repository: o.repository ?? "",
    n: o.number,
    url: o.url ?? "",
    state: o.state ?? "open",
    draft: o.isDraft === true,
    checks: narrowChecks(o.checksState),
    review: narrowReview(o.reviewDecision),
    conflicting: o.mergeability === "conflicting",
    title: o.title,
    head: o.headBranch,
    base: o.baseBranch,
    stack:
      o.stack.number !== null && o.stack.position !== null && o.stack.size !== null
        ? { number: o.stack.number, pos: o.stack.position, total: o.stack.size }
        : null,
    additions: null,
    deletions: null,
    changedFiles: null,
    labels: [],
    host: o.host ?? "",
    projectId: o.projectId ?? "",
  })),
);

/** Lenient decode of a `pullRequests.list` result. Entries without a number drop out. `error` joins the per-project errors. */
export function decodeListResult(raw: unknown): { rows: ListRow[]; error: string | null } {
  const { entries, errors } = v.parse(
    obj({
      entries: listOf(ListRowSchema),
      errors: listOf(
        v.union([
          NonEmpty,
          v.pipe(
            v.object({ message: NonEmpty }),
            v.transform((e) => e.message),
          ),
        ]),
      ),
    }),
    raw,
  );
  return { rows: entries, error: errors.length ? errors.join("; ") : null };
}

const RunsSnapshotSchema = obj({
  runs: listOf(
    v.pipe(
      v.object({
        runId: NonEmpty,
        workflow: S,
        title: S,
        status: S,
        detail: S,
        retired: Any,
        resumesAt: S,
        updatedAt: S,
        parentRunId: S,
        parentStep: S,
        startedAt: S,
      }),
      v.transform((o) => ({
        runId: o.runId,
        workflow: o.workflow ?? "",
        title: o.title ?? "",
        status: o.status ?? "",
        detail: o.detail,
        retired: o.retired === true,
        resumesAt: o.resumesAt,
        updatedAt: o.updatedAt ?? "",
        parentRunId: o.parentRunId,
        parentStep: o.parentStep,
        startedAt: o.startedAt ?? "",
      })),
    ),
  ),
  questions: listOf(
    v.pipe(
      v.object({
        runId: NonEmpty,
        name: NonEmpty,
        askedAt: NonEmpty,
        request: obj({ title: S, choices: listOf(v.string()) }),
        thread: obj({ threadId: S, environmentId: S }),
      }),
      v.transform(({ runId, name, askedAt, request, thread }) => ({
        runId,
        name,
        title: request.title ?? name,
        choices: request.choices,
        askedAt,
        thread: thread.threadId ? { threadId: thread.threadId, environmentId: thread.environmentId } : null,
      })),
    ),
  ),
  workflows: listOf(
    v.pipe(
      v.object({ name: NonEmpty, version: N, triggers: listOf(v.string()) }),
      v.transform(({ name, version, triggers }) => ({ name, version: version ?? 0, triggers })),
    ),
  ),
  definition: obj({ revision: N }),
});

/** Lenient decode of a `workflows.subscribe` snapshot. Entries without their key fields drop out. */
export function decodeRunsSnapshot(raw: unknown): RunsSnapshot {
  const { runs, questions, workflows, definition } = v.parse(RunsSnapshotSchema, raw);
  return { runs, questions, workflows, revision: definition.revision };
}

/**
 * Lenient decode of a `workflows.getDefinition` result: the folder T3 read, the name and source of each file and the
 * `name@version` of its workflows.
 */
export const decodeDefinitionFiles = (
  raw: unknown,
): { directory: string | null; files: { name?: string; source: string; workflows: string[] }[] } =>
  v.parse(
    obj({
      directory: S,
      files: listOf(v.object({ name: v.optional(v.string()), source: v.string(), workflows: listOf(v.string()) })),
    }),
    raw,
  );

/** Lenient decode of a `workflows.get` result: the steps in start order. Entries without a name drop out. */
export type RunStepsRaw = { name: string; status: string; threadId: string | null }[];
export const decodeRunSteps = (raw: unknown): RunStepsRaw =>
  v.parse(
    obj({
      steps: listOf(
        v.pipe(
          v.object({ name: NonEmpty, status: S, threadId: S }),
          v.transform(({ name, status, threadId }) => ({ name, status: status ?? "", threadId })),
        ),
      ),
    }),
    raw,
  ).steps;

const FrameSchema = v.variant("_tag", [
  v.object({ _tag: v.literal("Chunk"), requestId: Any, values: v.fallback(v.array(v.unknown()), []) }),
  v.object({
    _tag: v.literal("Exit"),
    requestId: S,
    exit: obj({ _tag: Any, value: Any, cause: v.fallback(v.array(obj({ error: obj({ message: S }) })), []) }),
  }),
  v.object({ _tag: v.picklist(["Defect", "ClientProtocolError"]) }),
]);

const DetailSchema = obj({
  labels: listOf(v.object({ name: v.string(), color: S })),
  updatedAt: S,
  behindBy: N,
  url: S,
  title: S,
  state: S,
  isDraft: Any,
  mergeability: S,
  headBranch: S,
  baseBranch: S,
  autoMergeEnabled: B,
});

/** The fields of one PR the tree reads. `autoMerge` is true only when the host reports it on. */
export function decodeDetail(raw: unknown) {
  const d = v.parse(DetailSchema, raw);
  return {
    labels: d.labels,
    updatedAt: d.updatedAt ?? "",
    behindBy: d.behindBy,
    url: d.url ?? "",
    title: d.title,
    state: d.state ?? "open",
    draft: d.isDraft === true,
    mergeability: d.mergeability,
    head: d.headBranch,
    base: d.baseBranch,
    autoMerge: d.autoMergeEnabled === true,
  };
}

const ActivityThread = obj({
  isResolved: B,
  nextCommentsCursor: S,
  comments: listOf(obj({ author: obj({ isBot: B, login: S, name: S }) })),
});
const ActivitySchema = obj({
  author: obj({ login: S }),
  reviewThreads: listOf(ActivityThread),
  overviewThreads: listOf(ActivityThread),
});

/**
 * The unresolved threads not started by a bot whose last comment from a person is not from the PR author,
 * counted per author of that last comment, most first. A thread with unsent comments always counts.
 * Null when there are none.
 */
export function decodeActivity(raw: unknown): OpenComments | null {
  const a = v.parse(ActivitySchema, raw);
  const me = a.author.login;
  const isMe = (c: { author: { login: string | null } }) => me !== null && c.author.login === me;
  const counts = new Map<string, number>();
  for (const t of [...a.reviewThreads, ...a.overviewThreads]) {
    const first = t.comments[0];
    if (t.isResolved !== false || !first || first.author.isBot === true) continue;
    const people = t.comments.filter((c) => c.author.isBot !== true);
    if (t.nextCommentsCursor === null && isMe(people.at(-1)!)) continue;
    const { author } = people.findLast((c) => !isMe(c)) ?? first;
    const name = author.name ?? author.login ?? "ghost";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  const by = [...counts].map(([name, count]) => ({ name, count })).toSorted((x, y) => y.count - x.count);
  return { count: by.reduce((n, b) => n + b.count, 0), by };
}

export const readEnvironmentId = async (): Promise<string> =>
  (await Bun.file(join(USERDATA, "environment-id")).text()).trim();

const readOrigin = async (): Promise<string | null> => {
  try {
    return v.parse(obj({ origin: S }), await Bun.file(join(USERDATA, "server-runtime.json")).json()).origin;
  } catch {
    return null;
  }
};

/** The image of a favicon answer. Null for a 404 or a body that is not an image; any other failed status throws. */
export async function readIcon(res: Response): Promise<IconImage | null> {
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`favicon ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  return type.startsWith("image/") ? { bytes: new Uint8Array(await res.arrayBuffer()), type } : null;
}

/** Id of the `workflows.subscribe` request. The unary calls count up from 2. */
const RUNS_ID = "w";

/**
 * Holds the shell stream and the workflows stream. Retries every 3 s while T3 is down or the token is rejected.
 * Each new connection starts with a fresh snapshot.
 */
export function connectShell(opts: {
  token: () => string | undefined;
  onEvent: (e: StreamEvent) => void;
  onConn: (c: Conn) => void;
  /** A full workflows snapshot, with the T3 origin. An empty one when the stream ends. */
  onRuns: (snapshot: RunsSnapshot, origin: string) => void;
}) {
  let ws: WebSocket | null = null;
  let seq = 1;
  const pending = new Map<string, { sock: WebSocket; resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  /** Counts `reconnect` calls. A report from an older generation describes an old token, so it is dropped. */
  let gen = 0;
  let waiters: ((c: Conn) => void)[] = [];
  const report = (c: Conn, g: number) => {
    if (g !== gen) return;
    opts.onConn(c);
    const done = waiters;
    waiters = [];
    for (const w of done) w(c);
  };

  const attempt = async () => {
    if (ws) return;
    const g = gen;
    const origin = await readOrigin();
    /** A `reconnect` during an await makes this attempt stale: it must not report or open a socket. */
    if (g !== gen) return;
    if (!origin) return report("down", g);
    const token = opts.token();
    if (!token) return report("no-token", g);
    const url = `${origin}/ws?orchestrationProtocol=2`;
    const headers = { Authorization: `Bearer ${token}` };
    /** A WebSocket upgrade failure hides the HTTP status, so probe it with a plain GET first. */
    try {
      const probe = await fetch(url, { headers });
      if (g !== gen) return;
      if (probe.status === 401 || probe.status === 403) return report("unauthorized", g);
    } catch {
      return report("down", g);
    }
    if (g !== gen) return;
    /** Bun accepts `{ headers }` here; the DOM lib type only knows protocols. */
    const sock = new WebSocket(url.replace(/^http/, "ws"), { headers } as unknown as string[]);
    ws = sock;
    let ping: ReturnType<typeof setInterval> | undefined;
    let fresh = true;
    const send = (m: unknown) => sock.readyState === WebSocket.OPEN && sock.send(JSON.stringify(m));
    sock.onopen = () => {
      send({
        _tag: "Request",
        id: "1",
        tag: "orchestration.subscribeShell",
        payload: { omitIdleSubagents: false, omitOlderSettled: false },
        headers: [],
      });
      send({ _tag: "Request", id: RUNS_ID, tag: "workflows.subscribe", payload: {}, headers: [] });
      ping = setInterval(() => send({ _tag: "Ping" }), 5000);
    };
    sock.onmessage = (ev) => {
      const parsed: unknown = JSON.parse(String(ev.data));
      for (const raw of [parsed].flat()) {
        const r = v.safeParse(FrameSchema, raw);
        if (!r.success) continue;
        const m = r.output;
        if (m._tag === "Chunk") {
          const { values } = m;
          if (m.requestId === RUNS_ID) {
            /** Each value is a full snapshot, so the last one wins. */
            if (values.length > 0) opts.onRuns(decodeRunsSnapshot(values.at(-1)), origin);
          } else {
            report("up", g);
            for (const value of values) {
              const e = decodeItem(value);
              if (e?.kind === "snapshot") {
                e.fresh = fresh;
                fresh = false;
              }
              if (e) opts.onEvent(e);
            }
          }
          /** The server sends the next chunk only after an Ack. */
          send({ _tag: "Ack", requestId: m.requestId });
        } else if (m._tag === "Exit" && m.requestId === RUNS_ID) {
          /** An older T3 has no workflows. The shell stream goes on. */
          console.error("[t3] workflows stream ended:", JSON.stringify(raw).slice(0, 500));
          opts.onRuns({ runs: [], questions: [], workflows: [], revision: null }, origin);
        } else if (m._tag === "Exit" && m.requestId !== null && pending.has(m.requestId)) {
          const call = pending.get(m.requestId)!;
          pending.delete(m.requestId);
          /** A failure frame holds `exit.cause[0].error.message`. Else the frame as JSON. */
          if (m.exit._tag === "Success") call.resolve(m.exit.value);
          else call.reject(new Error(m.exit.cause[0]?.error.message ?? JSON.stringify(raw).slice(0, 300)));
        } else if (m._tag !== "Exit" || m.requestId === "1") {
          console.error("[t3] stream ended:", JSON.stringify(raw).slice(0, 500));
          sock.close();
        }
      }
    };
    sock.onclose = () => {
      clearInterval(ping);
      for (const [id, call] of pending) {
        if (call.sock !== sock) continue;
        pending.delete(id);
        call.reject(new Error("T3 is not connected"));
      }
      /** A socket that `reconnect` dropped reports nothing. */
      if (ws !== sock) return;
      ws = null;
      report("down", g);
    };
    sock.onerror = () => sock.close();
  };

  void attempt();
  setInterval(attempt, 3000);
  /** One unary call on the open socket. Resolves with the `Exit` value. */
  const request = (tag: string, payload: unknown): Promise<unknown> => {
    if (ws?.readyState !== WebSocket.OPEN) return Promise.reject(new Error("T3 is not connected"));
    const id = String(++seq);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("timed out"));
      }, 30_000);
      pending.set(id, {
        sock: ws!,
        resolve: (value) => (clearTimeout(timer), resolve(value)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      ws!.send(JSON.stringify({ _tag: "Request", id, tag, payload, headers: [] }));
    });
  };

  return {
    /** One `workflows.answer`, `workflows.resume` or `workflows.cancel` call. */
    workflow: (tag: string, payload: unknown): Promise<unknown> => request(tag, payload),
    /** Sends one orchestration command and resolves when T3 accepts it. */
    dispatch: (command: Record<string, unknown>): Promise<void> =>
      request("orchestration.dispatchCommand", { ...command, commandId: crypto.randomUUID() }).then(() => {}),
    /** The labels, `updatedAt` and PR fields of one PR, fresh from the host. */
    async detail(ref: { projectId: string; host: string; repository: string; number: number }) {
      return decodeDetail(await request("pullRequests.detail", { ...ref, allowStale: false }));
    },
    /** The open review comments of one PR, fresh from the host. */
    async activity(ref: { projectId: string; host: string; repository: string; number: number }) {
      return decodeActivity(await request("pullRequests.activity", { ...ref, allowStale: false }));
    },
    /** The PRs of one project that match `query`, any state. */
    list: async (projectId: string, query: string) =>
      decodeListResult(await request("pullRequests.list", { state: "all", projectId, query })),
    /** The favicon file of a project folder, or null when T3 has none. */
    async projectFavicon(cwd: string): Promise<IconImage | null> {
      const { relativeUrl } = v.parse(
        obj({ relativeUrl: S }),
        await request("assets.createUrl", { resource: { _tag: "project-favicon", cwd } }),
      );
      if (!relativeUrl?.startsWith("/api/assets/")) return null;
      const origin = await readOrigin();
      if (!origin) throw new Error("T3 is not connected");
      /** The URL is signed, so the call sends no token. */
      return readIcon(await fetch(`${origin}${relativeUrl}`, { signal: AbortSignal.timeout(30_000) }));
    },
    /** The archived threads, which the shell stream leaves out. */
    archived: async (): Promise<Thread[]> =>
      v.parse(obj({ threads: listOf(ThreadSchema) }), await request("orchestration.getArchivedShellSnapshot", {}))
        .threads,
    /** Drops the open socket and connects again with the current token. Resolves with the first outcome. */
    reconnect(): Promise<Conn> {
      gen++;
      return new Promise<Conn>((resolve) => {
        waiters.push(resolve);
        const old = ws;
        ws = null;
        old?.close();
        void attempt();
      });
    },
  };
}
