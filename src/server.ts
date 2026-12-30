import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { GET as retoucheGet, POST as retouchePost } from "retouche-dev/next";

import index from "./page/index.html";
import upNext from "./page/up-next.html";
import {
  buildLinearTree,
  buildTree,
  computeStacks,
  defaultRules,
  hrefOf,
  issueKey,
  parseRules,
  liveLinks,
  stackTopology,
  type Topology,
} from "./server/build-tree.ts";
import { catchUpService } from "./server/catch-up.ts";
import { t3Cli } from "./server/cli.ts";
import { findRoutes } from "./server/find.ts";
import { hitomeLinear, hitomePr, twinComments, twinDetail } from "./server/hitome.ts";
import { install, installRoutes, readInstall, startRefresh, workflowsDir } from "./server/install.ts";
import { lastMessageRoutes } from "./server/last-message.ts";
import { mayBeLaunched, needsScan, openLineage } from "./server/lineage.ts";
import { fetchLinear } from "./server/linear-api.ts";
import { linearStore } from "./server/linear.ts";
import { groupJoins, mapKey, mapsOf } from "./server/maps.ts";
import {
  appleHelperPath,
  createModels,
  localModelRoutes,
  pickRoutes,
  readLocalConfig,
  readPickFile,
} from "./server/model.ts";
import { gitRoot, lineageMembers, memberLink, prGraph, prGraphRoutes, type GraphCtx } from "./server/pr-graph.ts";
import { prStore } from "./server/pr-store.ts";
import { projectIcons } from "./server/project-icons.ts";
import { publisher } from "./server/publisher.ts";
import { runItems } from "./server/runs.ts";
import { projectChoices, sendService } from "./server/send.ts";
import { settleRoutes } from "./server/settle.ts";
import { settledProjection, settledRevision, settledRoutes, settledSignature } from "./server/settled.ts";
import {
  connectShell,
  decodeDefinitionFiles,
  decodeRunSteps,
  readEnvironmentId,
  type Project,
  type RunStepsRaw,
  type RunsSnapshot,
  type Thread,
  USERDATA,
} from "./server/t3.ts";
import { parseToken, readToken, tokenResponse, writeToken } from "./server/token.ts";
import { viewsRoutes } from "./server/views.ts";
import { nextLinks, readLinks, serializeLinks, writeLinks } from "./server/virtual-links.ts";
import {
  type About,
  addImports,
  launchList,
  resolveEntries,
  scanAbout,
  scanFields,
  scanSettings,
  settingType,
} from "./server/workflow-start.ts";
import { workflowRoutes } from "./server/workflows.ts";
import { isGraphMember, type Scope } from "./shared/pr-graph-data.ts";
import type { RuleId } from "./shared/rules.ts";
import type { RunItem } from "./shared/runs.ts";
import {
  allRuns,
  allThreads,
  parseLabels,
  parseLinear,
  type Conn,
  type Label,
  type OpenComments,
  type Tree,
} from "./shared/tree.ts";
import type { Field, Setting } from "./shared/workflow-start.ts";
import type { InstallState } from "./shared/workflows-install.ts";

const threads = new Map<string, Thread>();
const projects = new Map<string, Project>();
let runs: RunItem[] | null = null;
let runsSnapshot: RunsSnapshot | null = null;
let runsOrigin: string | undefined;
/** The fields that the workflow files name, by workflow name. Null while unread or when the read failed. */
let fieldScan: Map<string, Field[]> | null = null;
let settingScan: Map<string, Setting[]> | null = null;
let aboutScan: Map<string, About> | null = null;
let scanError: string | null = null;
/** T3's Labs flag `workflowsEnabled`, read on each workflows snapshot. T3 defaults it to false. Null when unreadable. */
let workflowsEnabled: boolean | null = null;
const readWorkflowsEnabled = (): boolean | null => {
  try {
    return JSON.parse(readFileSync(join(USERDATA, "settings.json"), "utf8")).workflowsEnabled === true;
  } catch {
    return null;
  }
};
/** The folder of the packaged server. It holds `workflows/` only in the packaged app. */
const resources = dirname(process.execPath);
const installDir = workflowsDir(process.env);
const versionFile = process.env.WORKFLOWS_VERSION_FILE;
const appVersion = process.env.APP_VERSION;
let installKept: string[] = [];
let installUpdated: string | null = null;
const readWorkflowsInstall = (): InstallState => {
  const state = readInstall(resources, installDir);
  return state.kind === "bundle" ? { ...state, kept: installKept, updated: installUpdated } : state;
};
/** Keeps a bundle install current at each start of the packaged app. A failure is logged and never stops the server. */
if (versionFile && appVersion) {
  try {
    const r = startRefresh({ resources, dir: installDir, versionFile, version: appVersion });
    installKept = r.kept;
    installUpdated = r.updated;
  } catch (e) {
    console.log(`thread tree: could not update the repo workflows: ${e instanceof Error ? e.message : String(e)}`);
  }
}
let workflowsInstall = readWorkflowsInstall();
let readingFiles = false;
let latestSnapshot: RunsSnapshot | null = null;
let scannedRevision: number | null | undefined;
/** The fetched steps of each run in the tree, with the run `updatedAt` they were fetched at. */
const runSteps = new Map<string, { at: string; steps: RunStepsRaw }>();
let conn: Conn = "connecting";
let lastUpdate: string | null = null;
const environmentId = await readEnvironmentId();

const log = (m: string) => console.log(`thread tree: ${m}`);
let gotSnapshot = false;
let ready = false;
/** Ready once T3 answered: with a snapshot, or as down or unauthorized. */
function checkReady() {
  if (ready || conn === "connecting" || (conn === "up" && !gotSnapshot)) return;
  ready = true;
  log(conn === "up" ? `ready on ${server.url}` : `ready on ${server.url} (T3 ${conn})`);
  /** Runs synchronously, so it is safe only because `onConn` cannot fire while the module loads. */
  pub.flush();
}

const lineage = openLineage();
const spawners = new Map<string, string | null>();
/** Counts changes of a spawner or of the links, which move rows in the settled tree. */
let placement = 0;
/** Stores a spawner and bumps `placement` when the stored value changes. */
function setSpawner(id: string, s: string | null) {
  if (spawners.has(id) && spawners.get(id) === s) return;
  spawners.set(id, s);
  placement++;
}
/** The Lineage root that each hand-started thread joins through its T3 group. */
let joins = new Map<string, string>();
/** Recomputes `joins` and bumps `placement` when an edge changes. */
function syncJoins() {
  const next = groupJoins(threads.values(), {
    spawnerOf,
    known,
    isStep: (id) => !!threads.get(id)?.workflowRun,
    createdKey: (id) => {
      const t = threads.get(id) ?? rowOf(id);
      return `${t?.createdAt ?? ""} ${id}`;
    },
  });
  if (next.size === joins.size && [...next].every(([id, root]) => joins.get(id) === root)) return;
  joins = next;
  placement++;
}
/** The parent of a thread in a Lineage group: its join, else its spawner. */
const parentOf = (id: string) => joins.get(id) ?? spawnerOf(id);
/** Launched threads whose initial message was not written yet, with the retries left. */
const unresolved = new Map<string, number>();
/** Launched threads without a sender message. Only the full scan of launch tool calls can resolve them. */
const unscanned = new Set<string>();

let scanning = false;
/** The full scan takes seconds on a cold disk, so it runs in a Worker, and only when a requested view needs it. The worker path resolves from cwd in dev and from the bundle root in the binary. */
function scanIfNeeded(settledView = false) {
  if (scanning || !needsScan(unscanned, threads.values(), (id) => joins.get(id) ?? spawners.get(id), settledView))
    return;
  scanning = true;
  const ids = [...unscanned];
  const started = performance.now();
  const scan = new Worker("./src/server/lineage-scan.ts");
  scan.onmessage = (e: MessageEvent<[string, string][]>) => {
    scan.terminate();
    scanning = false;
    lineage.seed(e.data);
    placement++;
    log(`launch lineage scanned in ${Math.round(performance.now() - started)} ms`);
    for (const id of ids) {
      setSpawner(id, lineage.spawner(id));
      unscanned.delete(id);
    }
    changed();
    scanIfNeeded();
  };
}

const rows = new Map<string, ReturnType<typeof lineage.row>>();
/** The thread table row of an id. A missing id stays missing: a spawner row exists before its child. */
function rowOf(id: string) {
  if (!rows.has(id)) rows.set(id, lineage.row(id));
  return rows.get(id)!;
}
/** The id is in the thread table, archived and deleted rows included. */
const known = (id: string) => threads.has(id) || rowOf(id) !== null;

/** The map key of each thread, from its first message. A thread with no user message yet is read again. */
const mapKeys = new Map<string, string | null>();
function mapKeyOf(id: string): string | null {
  if (mapKeys.has(id)) return mapKeys.get(id)!;
  const text = lineage.firstMessage(id);
  if (text === null) return null;
  const key = mapKey(text, projects.get(threads.get(id)?.projectId ?? "")?.path, homedir());
  mapKeys.set(id, key);
  return key;
}

let retry: ReturnType<typeof setTimeout> | undefined;
function resolveSpawners() {
  for (const t of threads.values()) {
    if (t.parentThreadId || spawners.has(t.id) || unresolved.has(t.id) || !mayBeLaunched(t.id)) continue;
    const s = lineage.spawner(t.id);
    if (s) setSpawner(t.id, s);
    else unresolved.set(t.id, 3);
  }
  if (unresolved.size === 0 || retry) return;
  retry = setTimeout(() => {
    retry = undefined;
    for (const [id, left] of unresolved) {
      const s = lineage.spawner(id);
      if (s || left <= 1) {
        setSpawner(id, s);
        unresolved.delete(id);
      } else unresolved.set(id, left - 1);
      if (!s && left <= 1) unscanned.add(id);
    }
    changed();
    resolveSpawners();
    scanIfNeeded();
  }, 2000);
}

/** `wantsLinear` loads the Linear data. `linearTree` lays the tree out by Linear project. */
type Cfg = { rules: RuleId[]; labels: string[]; wantsLinear: boolean; linearTree: boolean };
/** The config of each open `/events` stream. */
const views = new Set<Cfg>();

const linear = parseLinear(process.env.LINEAR_WORKSPACE, process.env.LINEAR_TEAMS);

/** Virtual links of nested PRs, kept so a nested PR stays attached after its base changes. */
const virtualLinksFile =
  process.env.VIRTUAL_LINKS_FILE ?? join(homedir(), ".config", "t3-thread-tree", "virtual-links");
let links = readLinks(virtualLinksFile);

const viewsFile = process.env.VIEWS_FILE ?? join(homedir(), ".config", "t3-thread-tree", "views");

const treeFor = (
  settled: boolean,
  rules = defaultRules(),
  labels: string[] = [],
  wantsLinear = false,
  linearTree = false,
  topology?: Topology,
): Tree => ({
  conn: ready ? conn : "connecting",
  lastUpdate,
  linear,
  linearKey: linearSource.state(),
  settled: settledSignature(threads.values()),
  runs,
  workflows: runsSnapshot && launchList(runsSnapshot.workflows ?? [], fieldScan, settingScan, aboutScan),
  workflowScan: scanError,
  workflowsEnabled,
  workflowsInstall,
  t3Origin: runsOrigin ?? null,
  projectIcons: icons.urls(),
  projects: (linearTree ? buildLinearTree : buildTree)(
    {
      threads: threads.values(),
      projects,
      spawnerOf,
      joinOf: (id) => joins.get(id),
      environmentId,
      settled,
      now: Date.now(),
      labels,
      labelsOf: (p) => store.of(p)?.labels,
      autoMergeOf: (p) => store.of(p)?.autoMerge,
      commentsOf: commentStore.of,
      linearOf: wantsLinear ? linearSource.of : undefined,
      catchUpOf: (id) => catchUp.of(id),
      lastMessagesOf: lineage.lastMessages,
      runs: runsSnapshot,
      stepsOf: (runId) => runSteps.get(runId)?.steps,
      origin: runsOrigin,
      mapKeyOf,
      rowOf,
      links,
      topology,
    },
    rules,
  ),
});

/** The settled rows for `/settled` and `/find`, rebuilt only when a settled row or its placement can change. */
const settledRows = settledProjection({
  revision: () => `${settledRevision(threads.values(), projects)}|${placement}`,
  build: () => treeFor(true).projects,
  threads: () => threads,
});

const dropIfOffline = (e: Error) => (e.message === "T3 is not connected" ? "dropped" : Promise.reject(e));
const store = prStore<{ labels: Label[]; autoMerge: boolean }>({
  fetch: hitomePr(twinDetail, (r) =>
    shell
      .detail(r)
      .then((d) => ({ value: { labels: d.labels, autoMerge: d.autoMerge }, updatedAt: d.updatedAt }), dropIfOffline),
  ),
  empty: { labels: [], autoMerge: false },
  onChange: () => changed(),
});
const commentStore = prStore<OpenComments | null>({
  fetch: hitomePr(twinComments, (r) => shell.activity(r).then((value) => ({ value }), dropIfOffline)),
  empty: null,
  onChange: () => changed(),
});

const icons = projectIcons({ fetch: (cwd) => shell.projectFavicon(cwd), onChange: () => changed() });

const linearSource = linearStore({ fetch: hitomeLinear(fetchLinear), every: 600_000, onChange: () => changed() });

/** Tells the Linear source every issue key of the visible threads. It learns them even when no page wants Linear data. */
function syncLinear() {
  const keys = new Set<string>();
  for (const t of threads.values()) {
    const key = issueKey(t.title);
    if (key && !t.parentThreadId && !t.sideChat && !t.gone && !t.settledAt) keys.add(key);
  }
  /** The Issue key of each settled ancestor in the spawner chain of a visible thread: its header needs Linear data. */
  for (const t of threads.values()) {
    if (t.parentThreadId || t.sideChat || t.gone || t.settledAt) continue;
    const seen = new Set([t.id]);
    for (let id = parentOf(t.id); id && !seen.has(id); id = parentOf(id)) {
      seen.add(id);
      const a = threads.get(id);
      const title = a ? (a.settledAt || a.gone ? a.title : null) : rowOf(id)?.title;
      const key = title ? issueKey(title) : null;
      if (key) keys.add(key);
    }
  }
  const withSteps = new Set([...threads.values()].flatMap((t) => (t.workflowRun ? [t.workflowRun.runId] : [])));
  for (const r of runsSnapshot?.runs ?? []) {
    const key = withSteps.has(r.runId) ? issueKey(r.title) : null;
    if (key) keys.add(key);
  }
  linearSource.sync(
    keys,
    [...views].some((c) => c.wantsLinear),
  );
}

/** Fetches the steps of each run in the tree again when its `updatedAt` changed. A failed fetch keeps the old steps. */
function syncSteps(nodes: ReturnType<typeof allRuns>) {
  const live = new Set(nodes.map((n) => n.run!.runId));
  for (const id of runSteps.keys()) if (!live.has(id)) runSteps.delete(id);
  for (const n of nodes) {
    const { runId } = n.run!;
    const at = n.updatedAt;
    if (runSteps.get(runId)?.at === at) continue;
    runSteps.set(runId, { at, steps: runSteps.get(runId)?.steps ?? [] });
    shell.workflow("workflows.get", { runId }).then(
      (r) => {
        if (runSteps.get(runId)?.at !== at) return;
        runSteps.set(runId, { at, steps: decodeRunSteps(r) });
        changed();
      },
      (e: Error) => log(`could not read run ${runId}: ${e.message}`),
    );
  }
}

/** A failure of the connection, not of the read: the last scan stays and the next snapshot retries. */
const TRANSIENT = /not connected|timed out/i;

/**
 * Reads the workflow files when `revision` changed. A transient failure keeps the last scan and retries on the next
 * snapshot. Any other failure holds until the revision changes.
 */
function syncScan(snapshot: RunsSnapshot) {
  latestSnapshot = snapshot;
  const revision = snapshot.revision ?? null;
  if (readingFiles || (snapshot.workflows ?? []).length === 0 || revision === scannedRevision) return;
  readingFiles = true;
  shell
    .workflow("workflows.getDefinition", {})
    .then(
      (r) => {
        const { directory, files: raw } = decodeDefinitionFiles(r);
        const read = (path: string) => {
          if (directory === null) return null;
          try {
            return readFileSync(join(directory, path), "utf8");
          } catch {
            return null;
          }
        };
        const files = addImports(resolveEntries(raw, read), read);
        fieldScan = scanFields(files);
        settingScan = scanSettings(files);
        aboutScan = scanAbout(files, directory);
        scanError = null;
        scannedRevision = revision;
      },
      (e: Error) => {
        if (TRANSIENT.test(e.message)) return;
        if (e.message !== scanError) log(`could not read the workflow files: ${e.message}`);
        fieldScan = null;
        settingScan = null;
        aboutScan = null;
        scanError = e.message;
        scannedRevision = revision;
      },
    )
    .finally(() => {
      readingFiles = false;
      changed();
      if (latestSnapshot && (latestSnapshot.revision ?? null) !== revision) syncScan(latestSnapshot);
    });
}

/** Runs after a snapshot only: an empty stream at start must not drop stored links. */
function syncLinks() {
  const next = nextLinks(links, liveLinks(threads.values(), links), threads.values());
  if (serializeLinks(next) === serializeLinks(links)) return;
  links = next;
  placement++;
  try {
    writeLinks(virtualLinksFile, links);
  } catch (e) {
    log(`could not write the virtual links: ${(e as Error).message}`);
  }
}

function changed() {
  pub.invalidate();
}
/** Snoozes end on a clock, not on a stream event. */
setInterval(changed, 30_000);

const pub = publisher<Cfg, Topology, Tree>({
  keyOf: (c) => `${c.rules.join(",")}|${c.labels.join(",")}|${c.wantsLinear}|${c.linearTree}`,
  prepare: () => {
    resolveSpawners();
    syncJoins();
    store.sync(threads.values(), views.size > 0);
    commentStore.sync(threads.values(), views.size > 0);
    icons.sync(projects);
    syncLinear();
    if (gotSnapshot) syncLinks();
    return stackTopology(threads.values(), links);
  },
  build: (c, topology) => treeFor(false, c.rules, c.labels, c.wantsLinear, c.linearTree, topology),
  base: { rules: defaultRules(), labels: [], wantsLinear: false, linearTree: false },
  background: (tree) => {
    catchUp.sync(tree.projects.flatMap(allThreads), lineage.lastEntries, Date.now());
    syncSteps(tree.projects.flatMap(allRuns));
  },
});

/** The page saves the Linear API key here. `LINEAR_API_KEY` is the fallback when the file has none. */
const linearKeyFile = process.env.LINEAR_KEY_FILE ?? join(homedir(), ".config", "t3-thread-tree", "linear-key");
linearSource.setKey(readToken(linearKeyFile) ?? parseToken(process.env.LINEAR_API_KEY) ?? undefined);

/** The page saves the token here. `T3_TOKEN` is the fallback when the file has none. */
const tokenFile = process.env.T3_TOKEN_FILE ?? join(homedir(), ".config", "t3-thread-tree", "token");
let token = readToken(tokenFile) ?? parseToken(process.env.T3_TOKEN) ?? undefined;

log("connecting to T3…");
const shell = connectShell({
  token: () => token,
  onConn: (c) => {
    if (c !== conn && c !== "up")
      log(
        c === "down"
          ? "T3 not running, retrying every 3 s"
          : c === "no-token"
            ? "no T3 token set"
            : "T3 rejected the token",
      );
    if (c !== conn) {
      conn = c;
      changed();
    }
    checkReady();
  },
  onRuns: (snapshot, origin) => {
    runs = runItems(snapshot, origin, environmentId);
    runsSnapshot = snapshot;
    runsOrigin = origin;
    workflowsEnabled = readWorkflowsEnabled();
    workflowsInstall = readWorkflowsInstall();
    syncScan(snapshot);
    changed();
  },
  onEvent: (e) => {
    lastUpdate = new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
    switch (e.kind) {
      case "snapshot":
        if (e.fresh) {
          threads.clear();
          projects.clear();
        }
        gotSnapshot = true;
        for (const t of e.threads) threads.set(t.id, t);
        for (const [id, project] of e.projects) projects.set(id, project);
        break;
      case "thread":
        threads.set(e.thread.id, e.thread);
        break;
      case "thread.removed":
        threads.delete(e.id);
        break;
      case "project":
        projects.set(e.id, e.project);
        break;
      case "project.removed":
        projects.delete(e.id);
        break;
    }
    changed();
    checkReady();
  },
});

const graph = prGraph({
  list: (projectId, query) => shell.list(projectId, query),
  detail: (ref) => shell.detail(ref),
  archived: () => shell.archived(),
  readMap: (key) =>
    /^(\/|[A-Z]:)/.test(key)
      ? Bun.file(join(key, "map.md"))
          .text()
          .catch(() => null)
      : Promise.resolve(null),
  root: gitRoot,
  now: Date.now,
});

/** The spawner of a thread, also of an archived one that the scan never saw. */
const spawnerOf = (id: string) =>
  spawners.has(id) ? spawners.get(id) : mayBeLaunched(id) ? lineage.spawner(id) : null;

const createdKey = (t: Thread) => `${t.createdAt ?? ""} ${t.id}`;

/** The `hrefOf` and `threadOf` of a graph answer: the oldest of `list` that links a PR. */
const linkLookup = (list: Iterable<Thread>): Pick<GraphCtx, "hrefOf" | "threadOf"> => {
  const linking = [...list].toSorted((a, b) => createdKey(a).localeCompare(createdKey(b)));
  return {
    hrefOf: (id) => hrefOf(environmentId, id),
    threadOf: (repository, n) =>
      linking.find((t) => t.prs.some((p) => p.repository === repository && p.n === n))?.id ?? null,
  };
};

/** The members of a map, with the archived threads that the stream leaves out. Null when the map has none. */
const mapCtx = (key: string, archived: Thread[]): GraphCtx | null => {
  const all = new Map([...archived, ...threads.values()].map((t) => [t.id, t]));
  const created = (id: string) => `${all.get(id)?.createdAt ?? ""} ${id}`;
  const pool = [...all.values()].filter((t) => !t.parentThreadId && !t.sideChat && !t.workflowRun);
  const maps = mapsOf({
    ids: pool.map((t) => t.id),
    spawnerOf: parentOf,
    known,
    isStep: (id) => !!all.get(id)?.workflowRun,
    keyOf: mapKeyOf,
    createdKey: created,
  });
  const members = pool
    .filter((t) => maps.mapOf(t.id) === key)
    .toSorted((a, b) => created(a.id).localeCompare(created(b.id)));
  if (members.length === 0) return null;
  /** The oldest thread with this key as its own and no ancestor with it. Its map thread places the map. */
  const top = members.find((t) => mapKeyOf(t.id) === key && !maps.ancestors(t.id).some((a) => mapKeyOf(a) === key));
  const mapThread = top && maps.threadOf(maps.rootOf(top.id)!, key);
  const project = (mapThread && (all.get(mapThread)?.projectId ?? rowOf(mapThread)?.projectId)) || members[0].projectId;
  return {
    members,
    projects: [{ id: project, path: projects.get(project)?.path ?? null }],
    group: { mapKey: key, projectOf: () => project },
    ...linkLookup(all.values().filter((t) => !t.parentThreadId && !t.sideChat)),
  };
};

/** A thread of an unknown project is in the No project band. */
const bandOf = (t: Thread) => (projects.has(t.projectId) ? t.projectId : "none");

/** The members of a Lineage group, with the archived threads that the stream leaves out. Null when `id` is no group root. */
const lineageCtx = (id: string, archived: Thread[]): GraphCtx | null => {
  const all = new Map([...archived, ...threads.values()].map((t) => [t.id, t]));
  const created = (tid: string) => `${all.get(tid)?.createdAt ?? ""} ${tid}`;
  const pool = [...all.values()].filter((t) => !t.parentThreadId && !t.sideChat && !t.workflowRun);
  const stacks = computeStacks(
    pool.filter((t) => !t.gone && threads.has(t.id)).toSorted((a, b) => created(a.id).localeCompare(created(b.id))),
  ).map((st) => st.threads.map((t) => t.id));
  const members = lineageMembers({
    root: id,
    threads: pool,
    spawnerOf: parentOf,
    known,
    isStep: (tid) => !!all.get(tid)?.workflowRun,
    createdKey: created,
    stacks,
    issueKeyOf: (tid) => !!issueKey(all.get(tid)?.title ?? ""),
  });
  if (!members) return null;
  return {
    members,
    projects: [...new Set(members.map(bandOf))].map((pid) => ({ id: pid, path: projects.get(pid)?.path ?? null })),
    group: { mapKey: null, projectOf: (k) => members.find((t) => issueKey(t.title) === k)!.projectId },
    ...linkLookup(all.values().filter((t) => !t.parentThreadId && !t.sideChat)),
  };
};

/** The live graph members of All or of one project. Null when a project scope names no project. */
const bandCtx = (scope: Scope): GraphCtx | null => {
  if (scope.kind === "project" && scope.id !== "none" && !projects.has(scope.id)) return null;
  const members = [...threads.values()].filter(
    (t) =>
      isGraphMember({ live: !t.gone, settled: !!t.settledAt, step: !!t.workflowRun, prs: t.prs.filter(memberLink) }) &&
      (scope.kind !== "project" || bandOf(t) === scope.id),
  );
  const ids = scope.kind === "project" ? [scope.id] : [...new Set(members.map(bandOf))];
  return {
    members,
    projects: ids.map((id) => ({ id, path: projects.get(id)?.path ?? null })),
    group: null,
    ...linkLookup(threads.values()),
  };
};

const graphCtx = (scope: Scope) => (archived: Thread[]) =>
  scope.kind === "map"
    ? mapCtx(scope.key, archived)
    : scope.kind === "lineage"
      ? lineageCtx(scope.id, archived)
      : bandCtx(scope);

/** `PUT /local-model` saves the Local model config here. */
const localModelFile = process.env.LOCAL_MODEL_FILE ?? join(homedir(), ".config", "t3-thread-tree", "local-model");
const models = createModels({ localConfig: () => readLocalConfig(localModelFile), appleHelper: appleHelperPath() });
/** `PUT /model-pick` saves the pick and the Catch-up switch here. */
const pickFile = process.env.MODEL_PICK_FILE ?? join(homedir(), ".config", "t3-thread-tree", "model-pick");
const catchUp = catchUpService({
  run: (pick, job) => models.run(pick, job),
  settings: () => readPickFile(pickFile),
  onChange: () => changed(),
});
const resolveT3 = t3Cli();
void resolveT3().then((c) => c.command || log(`no t3 CLI at ${c.path}, sending is off`));
const send = sendService({
  cli: resolveT3,
  hasThread: (id) => threads.get(id)?.gone === false,
  hasProject: (id) => projects.has(id),
  projectList: () => projectChoices(projects, dirname(import.meta.dir)),
  hrefOf: (id) => hrefOf(environmentId, id),
  settingType: (key) => settingType(settingScan, key),
});

const server = Bun.serve({
  /** Above the 30 s CLI timeout, so a slow send still gets its 502 body. */
  idleTimeout: 40,
  hostname: "127.0.0.1",
  port: Number(process.env.PORT) || 4773,
  routes: {
    "/": index,
    "/up-next": upNext,
    /** Retouche overlay API; answers 404 unless NODE_ENV is "development". */
    "/api/retouche/*": { GET: retoucheGet, POST: retouchePost },
    "/models": { GET: async () => Response.json(await models.offered()) },
    ...send.routes,
    ...icons.routes,
    ...localModelRoutes(localModelFile),
    ...viewsRoutes(viewsFile),
    ...pickRoutes(pickFile, () => {
      if (!readPickFile(pickFile).catchUp) catchUp.clear();
      changed();
    }),
    ...workflowRoutes({ call: (tag, payload) => shell.workflow(tag, payload) }),
    ...installRoutes({
      versionFile,
      version: appVersion,
      log,
      run: () => {
        const r = install(resources, installDir);
        if (!("error" in r)) installKept = r.kept;
        workflowsInstall = readWorkflowsInstall();
        changed();
        return r;
      },
    }),
    ...settleRoutes({ dispatch: (c) => shell.dispatch(c), hasThread: (id) => threads.get(id)?.gone === false }),
    ...findRoutes((q) => settledRows.find(q)),
    ...settledRoutes({
      page: (after, limit) => {
        scanIfNeeded(true);
        return settledRows.page(after, limit);
      },
    }),
    ...prGraphRoutes({
      up: () => conn === "up",
      get: (scopeId, scope, refresh) => {
        scanIfNeeded(true);
        return graph.get(scopeId, scope, graphCtx(scope), refresh);
      },
      timeout: (req) => server.timeout(req, 0),
    }),
    ...lastMessageRoutes({ read: (id) => lineage.lastMessages([id]).get(id) ?? null, has: (id) => threads.has(id) }),
    "/token": {
      /** JSON only: a cross-site form cannot send it without a CORS preflight, which this server does not answer. */
      POST: async (req) => {
        if (!req.headers.get("content-type")?.startsWith("application/json"))
          return new Response(null, { status: 415 });
        const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
        const next = parseToken(body?.token);
        if (!next) return new Response("Not a valid token", { status: 400 });
        writeToken(tokenFile, next);
        token = next;
        scannedRevision = undefined;
        let waitTimer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<"timeout">((r) => (waitTimer = setTimeout(() => r("timeout"), 15_000)));
        const c = await Promise.race([shell.reconnect(), timeout]);
        clearTimeout(waitTimer);
        return tokenResponse(c);
      },
    },
    "/linear-key": {
      /** JSON only, like `/token`. The key is never sent back. */
      POST: async (req) => {
        if (!req.headers.get("content-type")?.startsWith("application/json"))
          return new Response(null, { status: 415 });
        const body = (await req.json().catch(() => null)) as { key?: unknown } | null;
        const next = parseToken(body?.key);
        if (!next) return new Response("Not a valid key", { status: 400 });
        writeToken(linearKeyFile, next);
        linearSource.setKey(next);
        return new Response(null, { status: 204 });
      },
    },
    "/events": (req) => {
      server.timeout(req, 0);
      const params = new URL(req.url).searchParams;
      const rules = parseRules(params.get("rules"));
      const labels = parseLabels(params.get("labels") ?? "");
      const wantsLinear = params.get("linear") === "1";
      const enc = new TextEncoder();
      const linearTree = params.get("tree") === "linear";
      const cfg: Cfg = { rules, labels, wantsLinear, linearTree };
      let unsubscribe: (() => void) | undefined;
      return new Response(
        new ReadableStream({
          start(ctrl) {
            const emit = (d: string, event?: string) =>
              ctrl.enqueue(enc.encode(`${event ? `event: ${event}\n` : ""}data: ${d}\n\n`));
            views.add(cfg);
            resolveSpawners();
            syncJoins();
            store.sync(threads.values(), true);
            commentStore.sync(threads.values(), true);
            syncLinear();
            unsubscribe = pub.subscribe(cfg, emit);
          },
          cancel() {
            unsubscribe?.();
            views.delete(cfg);
            store.sync(threads.values(), views.size > 0);
            commentStore.sync(threads.values(), views.size > 0);
            syncLinear();
          },
        }),
        { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } },
      );
    },
  },
});
log(`serving on ${server.url}`);
