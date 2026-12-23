/**
 * The perf measure script:
 * `bun run scripts/bench.ts [A] [B] [C] [L] [S] [T] [--seconds 30] [--push-ms 1000] [--server] [--churn] [--motion] [--layout tree|flat] [--group none|status|linear] [--out file.json]`.
 * Each scenario reports the server build and flush cost, the real server on a stub T3, the page in Chrome on the
 * stress demo, and Find. `--motion` lets the page run View Transitions. One bundle size is reported once. All data is
 * synthetic. `--push-ms 0` makes the stub T3 send no steps (an idle server). `--server` skips the bundle, the page and
 * Find. `S` is every thread in a stack, to load the stack topology. `T` is a tiny smoke scenario that runs only
 * when named. One run at a time per machine: a lock folder in
 * the temp folder holds the others back.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tailwind from "bun-plugin-tailwind";
import { chromium } from "playwright-core";

import { buildTree, computeStacks, defaultRules, liveLinks, stackTopology } from "../src/server/build-tree.ts";
import type { Tree } from "../src/shared/tree.ts";
import { decodeStress, type StressConfig, stressData } from "./stress.ts";
import { startStubT3 } from "./stub-t3.ts";

type Audit = { commit: number; rows: number };
/** The layout and grouping that the page starts with. A missing value keeps the default. */
type Ui = { layout?: string; group?: string };
declare global {
  interface Window {
    audits?: Audit[];
    vtCount?: number;
    longTasks?: number[];
  }
}

const ROOT = join(import.meta.dir, "..");
const SCENARIOS: Record<string, { live: number; settled: number; stacks: number }> = {
  A: { live: 50, settled: 1300, stacks: 0.16 },
  B: { live: 200, settled: 3000, stacks: 0.25 },
  C: { live: 500, settled: 5000, stacks: 0.25 },
  L: { live: 1000, settled: 5000, stacks: 0.25 },
  S: { live: 200, settled: 600, stacks: 1 },
  T: { live: 20, settled: 50, stacks: 0.16 },
};
/** The CDP metrics that the page section reports per push. */
const KEYS = ["ScriptDuration", "RecalcStyleDuration", "LayoutDuration", "TaskDuration"];
const WARM_PUSHES = 3;
const MEASURED_PUSHES = 15;
const FOLD_ROUNDS = 3;

const onExit: (() => void)[] = [];
/** Registers a cleanup for the end of the process and returns it. It runs once, from the caller or at exit. */
const cleanup = (fn: () => void) => {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    fn();
  };
  onExit.push(once);
  return once;
};
/** A signal runs every cleanup at once: kills the children, drops the temp folders and the lock. */
const shutdown = () => {
  onExit.forEach((f) => f());
  process.exit(1);
};
process.on("exit", () => onExit.forEach((f) => f()));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, shutdown);

const LOCK = join(tmpdir(), "t3-thread-tree-stress.lock");

/** A lock is stale when its process is gone. A lock with no readable pid is stale after 10 s. */
function stale(): boolean {
  let pid = NaN;
  try {
    pid = Number(readFileSync(join(LOCK, "pid"), "utf8").trim());
  } catch {
    /** The holder has not written its pid yet, or the folder is gone. */
  }
  if (!Number.isInteger(pid) || pid <= 0) {
    try {
      return Date.now() - statSync(LOCK).mtimeMs > 10_000;
    } catch {
      return false;
    }
  }
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ESRCH";
  }
}

async function acquireLock() {
  let told = false;
  for (;;) {
    try {
      mkdirSync(LOCK);
      writeFileSync(join(LOCK, "pid"), String(process.pid));
      cleanup(() => rmSync(LOCK, { recursive: true, force: true }));
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    if (!existsSync(LOCK)) continue;
    if (stale()) rmSync(LOCK, { recursive: true, force: true });
    else {
      if (!told) console.log("Another stress run holds the lock. Waiting.");
      told = true;
      await Bun.sleep(2000);
    }
  }
}

const quantile = (xs: number[], p: number) => xs.toSorted((a, b) => a - b)[Math.max(0, Math.ceil(p * xs.length) - 1)];
const median = (xs: number[]) => quantile(xs, 0.5);
const round = (n: number, digits = 1) => Number(n.toFixed(digits));

/** Median and p95 of `fn` in ms, after a warm-up. */
function measure(fn: () => unknown, repeats = 35) {
  for (let i = 0; i < 10; i++) fn();
  const times = Array.from({ length: repeats }, () => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  });
  return { p50: round(quantile(times, 0.5), 2), p95: round(quantile(times, 0.95), 2) };
}

/** RSS in KiB of a process and all its descendants. */
function treeRss(root: number): number {
  const rows = Bun.spawnSync(["ps", "-A", "-o", "pid=,ppid=,rss="]).stdout.toString().trim().split("\n");
  const procs = rows.map((r) => r.trim().split(/\s+/).map(Number));
  const family = new Set([root]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [pid, ppid] of procs) if (family.has(ppid) && !family.has(pid)) grew = !!family.add(pid);
  }
  return procs.reduce((sum, [pid, , rss]) => sum + (family.has(pid) ? rss : 0), 0);
}

/** Samples the RSS of a process tree every 500 ms. Returns a stop function that gives the peak in MiB. */
function watchRss(root: number): () => number {
  let peak = 0;
  const sample = () => void (peak = Math.max(peak, treeRss(root)));
  sample();
  const timer = setInterval(sample, 500);
  return () => {
    clearInterval(timer);
    sample();
    return round(peak / 1024, 0);
  };
}

const freePort = () => {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
  const port = s.port!;
  void s.stop(true);
  return port;
};

/** Env for a child process: a temp HOME and every file variable inside it, so nothing reads the real config. */
const childEnv = (dir: string, extra: Record<string, string>): Record<string, string> => ({
  PATH: process.env.PATH ?? "",
  HOME: dir,
  T3_USERDATA: dir,
  T3_TOKEN_FILE: join(dir, "token"),
  VIRTUAL_LINKS_FILE: join(dir, "virtual-links"),
  VIEWS_FILE: join(dir, "views"),
  LINEAR_KEY_FILE: join(dir, "linear-key"),
  LOCAL_MODEL_FILE: join(dir, "local-model"),
  MODEL_PICK_FILE: join(dir, "model-pick"),
  T3CODE_WORKFLOWS: join(dir, "workflows"),
  ...extra,
});

const stressEnv = (cfg: StressConfig): Record<string, string> => ({
  STRESS_LIVE: String(cfg.live),
  STRESS_SETTLED: String(cfg.settled),
  STRESS_STACKS: String(cfg.stacks),
  STRESS_PUSH_MS: String(cfg.pushMs),
  STRESS_CHURN: cfg.churn ? "1" : "0",
  STRESS_SEED: String(cfg.seed),
});

/** The server cost on the stress data, in this process: `buildTree`, and one full flush. */
function inProcess(cfg: StressConfig) {
  const state = stressData(cfg, Date.now());
  const { threads, projects } = decodeStress(state);
  const rules = defaultRules();
  const input = {
    threads,
    projects,
    spawnerOf: () => undefined,
    environmentId: "stress",
    settled: false,
    now: state.now,
  };
  const body = (given: typeof input): string => {
    const tree: Tree = {
      projects: buildTree(given, rules),
      conn: "up",
      lastUpdate: null,
      linear: null,
      linearKey: "no-key",
      settled: "",
      runs: null,
      workflows: null,
      workflowScan: null,
      workflowsEnabled: false,
      workflowsInstall: null,
      t3Origin: null,
      projectIcons: {},
    };
    return JSON.stringify(tree);
  };
  /** The links sync, one topology, the build for the tree, and the build and stringify for one client. */
  const flush = () => {
    const links = liveLinks(threads, new Map());
    const given = { ...input, topology: stackTopology(threads, links) };
    buildTree(given, rules);
    return body(given);
  };
  return {
    buildMs: measure(() => buildTree(input, rules)),
    flushMs: measure(flush),
    linksMs: measure(() => liveLinks(threads, new Map())),
    topologyMs: measure(() => stackTopology(threads, new Map())),
    stacksMs: measure(() => computeStacks(threads)),
    bodyKiB: round(Buffer.byteLength(body(input)) / 1024),
  };
}

/** Calls `onFrame` with the data and the event name (if any) of each server-sent event, until `signal` aborts. */
async function readFrames(url: string, onFrame: (data: string, event?: string) => void, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body!) {
    buffer += decoder.decode(chunk, { stream: true });
    for (let end = buffer.indexOf("\n\n"); end >= 0; end = buffer.indexOf("\n\n")) {
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const event = /^event: (.*)\n/.exec(frame)?.[1];
      const data = /(?:^|\n)data: (.*)$/.exec(frame)?.[1];
      if (data !== undefined) onFrame(data, event);
    }
  }
}

type ServerStats = { at: number; builds: number; linkMs: number[]; cpuUs: { user: number; system: number } };

/** The real `src/server.ts` on a stub T3: builds per flush, pushes and CPU per minute, change to push delay. */
async function realServer(cfg: StressConfig, seconds: number) {
  const dir = mkdtempSync(join(tmpdir(), "t3-stress-"));
  const stub = await startStubT3({ cfg, dir });
  const statsFile = join(dir, "stats.json");
  const port = freePort();
  const server = Bun.spawn([process.execPath, "--preload", "./scripts/bench-preload.ts", "src/server.ts"], {
    cwd: ROOT,
    env: childEnv(dir, { PORT: String(port), T3_TOKEN: stub.token, BENCH_STATS: statsFile }),
    stdout: "pipe",
    stderr: "pipe",
  });
  const stopRss = watchRss(server.pid);
  const clean = cleanup(() => {
    server.kill();
    stub.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const abort = new AbortController();
  const log: string[] = [];
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream) log.push(...new TextDecoder().decode(chunk).split("\n").filter(Boolean));
  };
  void pump(server.stdout);
  void pump(server.stderr);
  try {
    for (let i = 0; !log.some((l) => l.includes("ready on")); i++) {
      if (i > 300 || server.exitCode !== null) throw new Error(`The server did not start:\n${log.join("\n")}`);
      await Bun.sleep(200);
    }
    const frames: number[] = [];
    const pings: number[] = [];
    const delays: { at: number; ms: number }[] = [];
    const seen = new Set<number>();
    let first = true;
    void readFrames(
      `http://127.0.0.1:${port}/events`,
      (data, event) => {
        if (event === "ping") {
          pings.push(Date.now());
          return;
        }
        const arrived = performance.now();
        frames.push(Date.now());
        /** A title marker ` · #i` that ends in a quote is new in the first frame that holds it. */
        for (const [, id] of data.matchAll(/ · #(\d+)"/g)) {
          const step = Number(id);
          if (seen.has(step)) continue;
          seen.add(step);
          const sent = stub.sentAt.get(step);
          if (!first && sent !== undefined) delays.push({ at: Date.now(), ms: arrived - sent });
        }
        first = false;
      },
      abort.signal,
    ).catch(() => {});
    await Bun.sleep(4000);
    const stats = () => JSON.parse(readFileSync(statsFile, "utf8")) as ServerStats;
    const before = stats();
    await Bun.sleep(seconds * 1000);
    const after = stats();
    const peakMiB = stopRss();
    const window = after.at - before.at;
    const inWindow = (t: number) => t >= before.at && t <= after.at;
    const pushes = frames.filter(inWindow).length;
    const pingCount = pings.filter(inWindow).length;
    const ms = delays.filter((d) => d.at >= before.at && d.at <= after.at).map((d) => d.ms);
    const cpuMs = (after.cpuUs.user + after.cpuUs.system - before.cpuUs.user - before.cpuUs.system) / 1000;
    /** Response size and time of one GET. The body is read as text, not parsed. */
    const timed = async (path: string) => {
      const t0 = performance.now();
      const text = await (await fetch(`http://127.0.0.1:${port}${path}`)).text();
      return { ms: performance.now() - t0, kib: Buffer.byteLength(text) / 1024 };
    };
    const findE = await timed("/find?q=e");
    const find12 = await timed("/find?q=12");
    const settled: number[] = [];
    for (let i = 0; i < 6; i++) settled.push((await timed("/settled?limit=50")).ms);
    return {
      findE: { ms: round(findE.ms), kib: round(findE.kib) },
      find12: { ms: round(find12.ms), kib: round(find12.kib) },
      settledColdMs: round(settled[0]),
      settledWarmMs: round(median(settled.slice(1))),
      pushes,
      pings: pingCount,
      buildsPerFlush: pushes + pingCount ? round((after.builds - before.builds) / (pushes + pingCount), 2) : null,
      syncLinksMs:
        after.linkMs.length > before.linkMs.length ? round(median(after.linkMs.slice(before.linkMs.length)), 2) : null,
      pushesPerMin: round((pushes * 60_000) / window),
      cpuMsPerMin: round((cpuMs * 60_000) / window, 0),
      pingsPerMin: round((pingCount * 60_000) / window),
      cpuMsPerPush: pushes ? round(cpuMs / pushes, 2) : null,
      delayMs: ms.length
        ? { n: ms.length, median: round(median(ms)), max: round(Math.max(...ms)) }
        : { n: 0, median: null, max: null },
      rssMiB: peakMiB,
      logTail: log.slice(-5),
    };
  } finally {
    abort.abort();
    clean();
  }
}

/** A page build with counters for the pushes: the commit time of each push, and the `ThreadRow` renders in it. */
const counters: Bun.BunPlugin = {
  name: "bench counters",
  setup(build) {
    build.onLoad({ filter: /\/src\/page\/app\.tsx$/ }, async ({ path }) => {
      let contents = await Bun.file(path).text();
      const hook = (key: string, value: string) => {
        if (!contents.includes(key)) throw new Error(`Missing bench hook: ${key}`);
        contents = contents.replace(key, value);
      };
      hook(
        "function App() {",
        `function App() {
  benchLayoutEffect(() => {
    const a = window.audit;
    if (!a || a.done) return;
    a.done = true;
    window.audits.push({ commit: performance.now() - a.start, rows: a.rows });
  });`,
      );
      hook(
        "  const runs = railRuns(t.children);",
        "  if (window.audit) window.audit.rows++;\n  const runs = railRuns(t.children);",
      );
      return { contents: `import { useLayoutEffect as benchLayoutEffect } from "react";\n${contents}`, loader: "tsx" };
    });
    /** The parse line sits after the identical-frame check, so a dropped frame starts no audit. */
    build.onLoad({ filter: /\/src\/page\/tree-store\.ts$/ }, async ({ path }) => {
      let contents = await Bun.file(path).text();
      const hook = (key: string, value: string) => {
        if (!contents.includes(key)) throw new Error(`Missing bench hook: ${key}`);
        contents = contents.replace(key, value);
      };
      hook(
        "          const parsed = JSON.parse(data) as Tree;",
        `          window.audits ??= [];
          window.audit = { start: performance.now(), rows: 0, done: false };
          const parsed = JSON.parse(data) as Tree;`,
      );
      return { contents, loader: "ts" };
    });
  },
};

/** A minified production build of the page, with the counters or clean. */
async function buildPage(withCounters: boolean) {
  const root = join(ROOT, "src/page");
  const built = await Bun.build({
    entrypoints: [join(root, "index.html")],
    root,
    target: "browser",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: withCounters ? [counters, tailwind] : [tailwind],
  });
  if (!built.success) throw new Error(built.logs.map((l) => l.message).join("\n"));
  return built.outputs;
}

/** The page in Chrome on the stress demo: per push script, style, layout and commit cost, then Find. */
async function pageRun(cfg: StressConfig, assets: Map<string, Blob>, motion: boolean, ui: Ui) {
  const dir = mkdtempSync(join(tmpdir(), "t3-stress-"));
  const demoPort = freePort();
  const demo = Bun.spawn(["bun", "run", "scripts/demo.ts"], {
    cwd: ROOT,
    env: childEnv(dir, { ...stressEnv(cfg), PORT: String(demoPort), NODE_ENV: "production", CLIS: "0", T3CLI: "0" }),
    stdout: "ignore",
    stderr: "ignore",
  });
  const stopDemoRss = watchRss(demo.pid);
  const demoUrl = `http://127.0.0.1:${demoPort}`;
  const proxy = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 0,
    async fetch(req) {
      const { pathname, search } = new URL(req.url);
      const asset = assets.get(pathname === "/" ? "/index.html" : pathname);
      if (asset) return new Response(asset);
      const res = await fetch(`${demoUrl}${pathname}${search}`, {
        method: req.method,
        headers: req.headers,
        body: req.body,
      });
      return new Response(res.body, { status: res.status, headers: res.headers });
    },
  });
  const profile = join(dir, "chrome");
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: true,
    viewport: { width: 1400, height: 1000 },
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  /** Counts the View Transitions that the page starts. */
  await context.addInitScript(() => {
    window.vtCount = 0;
    const start = document.startViewTransition?.bind(document);
    if (start)
      document.startViewTransition = (...a: Parameters<typeof start>) => {
        window.vtCount = (window.vtCount ?? 0) + 1;
        return start(...a);
      };
  });
  for (const [key, value] of Object.entries(ui))
    if (value) await context.addInitScript(([k, v]) => localStorage.setItem(`thread-tree:${k}`, v), [key, value]);
  /** Records the long tasks, from the start of the load. */
  await context.addInitScript(() => {
    window.longTasks = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.longTasks?.push(e.duration);
    }).observe({ type: "longtask", buffered: true });
  });
  /** The browser process is the oldest one that runs on this profile. */
  const chromePid = Number(
    Bun.spawnSync(["pgrep", "-f", "--", `--user-data-dir=${profile}`])
      .stdout.toString()
      .split("\n")[0],
  );
  const clean = cleanup(() => {
    demo.kill();
    if (Number.isInteger(chromePid)) Bun.spawnSync(["kill", String(chromePid)]);
    void proxy.stop(true);
    rmSync(dir, { recursive: true, force: true });
  });
  if (!Number.isInteger(chromePid)) throw new Error("Found no Chrome process.");
  const stopBrowserRss = watchRss(chromePid);
  try {
    for (let i = 0; !(await fetch(`${demoUrl}/models`).catch(() => null))?.ok; i++) {
      if (i > 300 || demo.exitCode !== null) throw new Error("The demo did not start.");
      await Bun.sleep(200);
    }
    const page = await context.newPage();
    page.on("pageerror", (e) => console.error("pageerror", e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    const metrics = async () =>
      Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    await page.goto(`http://127.0.0.1:${proxy.port}/`);
    await page.locator(".thread-row").first().waitFor({ timeout: 30_000 });
    const domRows = await page.locator(".thread-row").count();
    const pushed = (n: number) =>
      page.waitForFunction((count) => (window.audits?.length ?? 0) >= count, n, { timeout: 60_000 });
    await pushed(WARM_PUSHES);
    const firstOpen = (await page.evaluate(() => window.audits ?? []))[0];
    const longestTaskMs = await page.evaluate(() => Math.max(0, ...(window.longTasks ?? [])));
    const dom = () =>
      page.evaluate(() => ({
        rows: document.querySelectorAll(".thread-row").length,
        nodes: document.getElementsByTagName("*").length,
      }));
    const domOpen = await dom();
    /** Metrics read right after each push commits; the delta to the read before is the cost of that push. */
    const deltas: Record<string, number>[] = [];
    let last = await metrics();
    const vtBefore = await page.evaluate(() => window.vtCount ?? 0);
    for (let n = WARM_PUSHES + 1; n <= WARM_PUSHES + MEASURED_PUSHES; n++) {
      await pushed(n);
      const now = await metrics();
      deltas.push(Object.fromEntries(KEYS.map((key) => [key, (now[key] - last[key]) * 1000])));
      last = now;
    }
    const audits = (await page.evaluate(() => window.audits ?? [])).slice(WARM_PUSHES, WARM_PUSHES + MEASURED_PUSHES);
    const transitionsPerPush = round(((await page.evaluate(() => window.vtCount ?? 0)) - vtBefore) / MEASURED_PUSHES);
    const perPush = (key: string) => round(median(deltas.map((d) => d[key])));

    const settle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))));
    const fold = (name: string) => page.getByRole("button", { name, exact: true });
    const sections = page.locator('button[data-stop^="sec:"]');
    const foldable = (await fold("Collapse all").count()) > 0;
    const foldRuns: Record<string, { ms: number; taskMs: number; rows: number }[]> = {
      "Collapse all": [],
      "Expand all": [],
    };
    const rounds = foldable || (await sections.count()) > 0 ? FOLD_ROUNDS : 0;
    for (let i = 0; i < rounds; i++) {
      for (const label of Object.keys(foldRuns)) {
        await page.waitForTimeout(300);
        const before = await metrics();
        const t0 = performance.now();
        if (foldable) await fold(label).click();
        else await sections.evaluateAll((all) => all.forEach((b) => (b as HTMLButtonElement).click()));
        await settle();
        const ms = performance.now() - t0;
        const after = await metrics();
        foldRuns[label].push({
          ms,
          taskMs: (after.TaskDuration - before.TaskDuration) * 1000,
          rows: (await dom()).rows,
        });
      }
    }
    const folded = (label: string) => {
      const runs = foldRuns[label];
      if (!runs.length) return null;
      return {
        ms: round(median(runs.map((r) => r.ms))),
        taskMs: round(median(runs.map((r) => r.taskMs))),
        rows: runs[0].rows,
      };
    };

    await page.keyboard.press("Meta+k");
    await page.waitForSelector("[data-find] input");
    await page.keyboard.type("qqq");
    await page.getByText("Search settled threads").click();
    await page.waitForTimeout(800);
    const find = [];
    for (const q of ["e", "12", "a", "perf"]) {
      await page.fill("[data-find] input", "qqq");
      await page.waitForTimeout(800);
      const before = await metrics();
      const t0 = performance.now();
      await page.fill("[data-find] input", q);
      await page.waitForFunction(
        () => [...document.querySelectorAll("[cmdk-group-heading]")].some((h) => h.textContent === "Settled"),
        null,
        { timeout: 20_000 },
      );
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))));
      const ms = performance.now() - t0;
      const after = await metrics();
      const items = await page.evaluate(() => document.querySelectorAll("[cmdk-item]").length);
      find.push({
        q,
        ms: round(ms, 0),
        scriptMs: round((after.ScriptDuration - before.ScriptDuration) * 1000, 0),
        items,
      });
    }
    return {
      domRows,
      firstOpenCommitMs: round(firstOpen?.commit ?? NaN),
      longestTaskMs: round(longestTaskMs),
      domOpen,
      collapseAll: folded("Collapse all"),
      expandAll: folded("Expand all"),
      scriptMsPerPush: perPush("ScriptDuration"),
      styleMsPerPush: perPush("RecalcStyleDuration"),
      transitionsPerPush,
      layoutMsPerPush: perPush("LayoutDuration"),
      taskMsPerPush: perPush("TaskDuration"),
      msgToCommitMs: round(median(audits.map((x) => x.commit))),
      rowRendersPerPush: median(audits.map((x) => x.rows)),
      find,
      findMs: median(find.map((f) => f.ms)),
      demoRssMiB: stopDemoRss(),
      browserRssMiB: stopBrowserRss(),
    };
  } finally {
    clean();
  }
}

/** The initial JS of a clean production build, raw and gzip. */
async function bundle() {
  const js = (await buildPage(false)).filter((f) => f.path.endsWith(".js") && f.kind === "entry-point");
  const bytes = await Promise.all(js.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  return {
    files: js.length,
    rawBytes: bytes.reduce((sum, b) => sum + b.byteLength, 0),
    gzipBytes: bytes.reduce((sum, b) => sum + Bun.gzipSync(b).byteLength, 0),
  };
}

type Result = Awaited<ReturnType<typeof runScenario>>;

async function runScenario(
  name: string,
  seconds: number,
  pushMs: number,
  churn: boolean,
  motion: boolean,
  ui: Ui,
  assets: Map<string, Blob> | null,
) {
  const cfg: StressConfig = { ...SCENARIOS[name], pushMs, churn, seed: 1 };
  console.log(`Scenario ${name}: server build`);
  const server = inProcess(cfg);
  console.log(`Scenario ${name}: real server, ${seconds} s`);
  const real = await realServer(cfg, seconds);
  if (!assets) return { scenario: name, ...SCENARIOS[name], churn, server, real, page: null };
  console.log(`Scenario ${name}: page and find`);
  const page = await pageRun(cfg, assets, motion, ui);
  return { scenario: name, ...SCENARIOS[name], churn, server, real, page };
}

function table(results: Result[], sizes: Awaited<ReturnType<typeof bundle>> | null) {
  const rows: [string, (r: Result) => string | number | null | undefined][] = [
    ["buildTree p50 ms", (r) => r.server.buildMs.p50],
    ["flush p50 ms", (r) => r.server.flushMs.p50],
    ["links sync p50 ms", (r) => r.server.linksMs.p50],
    ["topology p50 ms", (r) => r.server.topologyMs.p50],
    ["computeStacks p50 ms", (r) => r.server.stacksMs.p50],
    ["body KiB", (r) => r.server.bodyKiB],
    ["builds per flush", (r) => r.real.buildsPerFlush],
    ["syncLinks ms per flush", (r) => r.real.syncLinksMs],
    ["pushes per min", (r) => r.real.pushesPerMin],
    ["pings per min", (r) => r.real.pingsPerMin],
    ["CPU ms per min", (r) => r.real.cpuMsPerMin],
    ["CPU ms per push", (r) => r.real.cpuMsPerPush],
    ["delay median ms", (r) => r.real.delayMs.median],
    ["delay max ms", (r) => r.real.delayMs.max],
    ["page script ms per push", (r) => r.page?.scriptMsPerPush],
    ["style ms per push", (r) => r.page?.styleMsPerPush],
    ["task ms per push", (r) => r.page?.taskMsPerPush],
    ["transitions per push", (r) => r.page?.transitionsPerPush],
    ["message to commit ms", (r) => r.page?.msgToCommitMs],
    ["ThreadRow renders per push", (r) => r.page?.rowRendersPerPush],
    ["first open commit ms", (r) => r.page?.firstOpenCommitMs],
    ["longest task ms", (r) => r.page?.longestTaskMs],
    ["mounted rows", (r) => r.page?.domOpen.rows],
    ["DOM nodes", (r) => r.page?.domOpen.nodes],
    ["collapse all task ms", (r) => r.page?.collapseAll?.taskMs],
    ["expand all task ms", (r) => r.page?.expandAll?.taskMs],
    ["expand all rows", (r) => r.page?.expandAll?.rows],
    ["find ms", (r) => r.page?.findMs],
    ["find e ms", (r) => r.page?.find.find((f) => f.q === "e")?.ms],
    ["find 12 ms", (r) => r.page?.find.find((f) => f.q === "12")?.ms],
    ["find e KiB", (r) => r.real.findE.kib],
    ["find 12 KiB", (r) => r.real.find12.kib],
    ["settled cold ms", (r) => r.real.settledColdMs],
    ["settled warm ms", (r) => r.real.settledWarmMs],
    ["RSS server MiB", (r) => r.real.rssMiB],
    ["RSS demo MiB", (r) => r.page?.demoRssMiB],
    ["RSS browser MiB", (r) => r.page?.browserRssMiB],
  ];
  const width = Math.max(...rows.map(([label]) => label.length)) + 2;
  const head = "".padEnd(width) + results.map((r) => r.scenario.padStart(10)).join("");
  const lines = rows.map(
    ([label, get]) => label.padEnd(width) + results.map((r) => String(get(r) ?? "-").padStart(10)).join(""),
  );
  const bundleLine = sizes ? [`bundle initial JS: ${sizes.rawBytes} B raw, ${sizes.gzipBytes} B gzip`] : [];
  return [head, ...lines, ...bundleLine].join("\n");
}

const args = process.argv.slice(2);
const flag = (name: string) => args[args.indexOf(name) + 1];
const seconds = args.includes("--seconds") ? Number(flag("--seconds")) : 30;
const pushMs = args.includes("--push-ms") ? Number(flag("--push-ms")) : 1000;
const serverOnly = args.includes("--server");
const churn = args.includes("--churn");
const motion = args.includes("--motion");
const ui: Ui = {
  layout: args.includes("--layout") ? flag("--layout") : undefined,
  group: args.includes("--group") ? flag("--group") : undefined,
};
const out = args.includes("--out") ? flag("--out") : undefined;
const names = args.filter((a) => a in SCENARIOS);

await acquireLock();
const sizes = serverOnly ? null : await bundle();
const assets = serverOnly
  ? null
  : new Map((await buildPage(true)).map((f) => [`/${f.path.replace(/^\.\//, "")}`, f as Blob]));
const results: Result[] = [];
for (const name of names.length ? names : ["A", "B", "C"]) {
  const result = await runScenario(name, seconds, pushMs, churn, motion, ui, assets);
  console.log(JSON.stringify(result));
  results.push(result);
}
console.log(table(results, sizes));
if (out) await Bun.write(out, JSON.stringify({ scenarios: results, bundle: sizes }, null, 2));
process.exit(0);
