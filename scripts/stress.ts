/**
 * Seeded synthetic T3 shell data for stress runs. The demo and the stub T3 server both read it, so the same seed
 * gives the same threads. Items have the raw shape that `decodeThread` reads.
 */

import { decodeItem, decodeThread, type Project, type Thread } from "../src/server/t3.ts";

export type StressConfig = {
  live: number;
  settled: number;
  /** Share of threads that carry a PR stack, 0 to 1. */
  stacks: number;
  pushMs: number;
  /** A step adds or settles a thread, instead of renaming one. */
  churn: boolean;
  seed: number;
};

type RawPr = {
  number: number;
  url: string;
  host: string;
  repository: string;
  source: string;
  stack: { base: string; number: number; layers: { state: string; number: number; headBranch: string }[] };
  snapshot: {
    state: string;
    title: string;
    headBranch: string;
    baseBranch: string;
    syncedAt: string;
    updatedAt: string;
  };
};

export type RawThread = {
  id: string;
  projectId: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  settledAt: string | null;
  pendingRuntimeRequest: { kind: string; createdAt: string; blocking: boolean } | null;
  pullRequests: RawPr[];
};

export type RawProject = {
  id: string;
  title: string;
  workspaceRoot: string;
  repositoryIdentity: { owner: string; name: string };
};

export type StressState = {
  cfg: StressConfig;
  now: number;
  rand: () => number;
  projects: RawProject[];
  threads: RawThread[];
  nextThread: number;
};

export function stressConfig(env: Record<string, string | undefined>): StressConfig | null {
  if (env.STRESS_LIVE === undefined) return null;
  return {
    live: Number(env.STRESS_LIVE),
    settled: Number(env.STRESS_SETTLED ?? 0),
    stacks: Number(env.STRESS_STACKS ?? 0),
    pushMs: Number(env.STRESS_PUSH_MS ?? 1000),
    churn: env.STRESS_CHURN === "1",
    seed: Number(env.STRESS_SEED ?? 1),
  };
}

/** mulberry32: a small seeded PRNG that returns floats in [0, 1). */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const REPOS = [
  { owner: "acme", name: "storefront" },
  { owner: "acme", name: "api-gateway" },
];
const PROJECT_COUNT = 8;
const STATUSES = ["running", "running", "idle", "idle", "completed", "completed", "completed"];
const MARK = / · #\d+$/;

const iso = (ms: number) => new Date(ms).toISOString();

const pick = <T>(rand: () => number, xs: T[]): T => xs[Math.floor(rand() * xs.length)];

/** Fisher-Yates on a copy. */
const shuffled = <T>(rand: () => number, xs: T[]): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export function stressData(cfg: StressConfig, now: number): StressState {
  const rand = mulberry32(cfg.seed);
  const projects: RawProject[] = Array.from({ length: PROJECT_COUNT }, (_, i) => ({
    id: `stress-project-${i}`,
    title: `${REPOS[i % 2].name}-${Math.floor(i / 2)}`,
    workspaceRoot: `/stress/${REPOS[i % 2].name}-${Math.floor(i / 2)}`,
    repositoryIdentity: REPOS[i % 2],
  }));
  const total = cfg.live + cfg.settled;
  const keys = Math.max(1, Math.floor(total * 0.7));
  const threads: RawThread[] = Array.from({ length: total }, (_, i) => {
    const age = Math.floor(rand() * 20_000) * 60_000;
    const updated = now - age;
    const live = i < cfg.live;
    const title = rand() < 0.8 ? `PERF-${1 + Math.floor(rand() * keys)} Stress thread ${i}` : `Stress thread ${i}`;
    return {
      id: `stress-thread-${i}`,
      projectId: pick(rand, projects).id,
      title,
      status: live ? pick(rand, STATUSES) : "completed",
      createdAt: iso(updated - 3_600_000),
      updatedAt: iso(updated),
      settledAt: live ? null : iso(updated + 60_000),
      pendingRuntimeRequest:
        live && rand() < 0.1 ? { kind: "approval", createdAt: iso(updated), blocking: true } : null,
      pullRequests: [],
    };
  });

  /** Stacks of 2 to 4 PRs, one thread per PR, each stack in one repo. A lone remainder thread gets none. */
  const order = shuffled(
    rand,
    threads.map((_, i) => i),
  ).slice(0, Math.round(total * cfg.stacks));
  let pr = 1000;
  let stack = 0;
  for (let at = 0; order.length - at >= 2; stack++) {
    const size = Math.min(2 + Math.floor(rand() * 3), order.length - at);
    const members = order.slice(at, at + size);
    at += size;
    const repo = REPOS[stack % 2];
    const owned = projects.filter((p) => p.repositoryIdentity.name === repo.name);
    const numbers = members.map(() => pr++);
    const layers = numbers.map((number) => ({ state: "open", number, headBranch: `stress-branch-${number}` }));
    members.forEach((m, k) => {
      const t = threads[m];
      t.projectId = pick(rand, owned).id;
      t.pullRequests = [
        {
          number: numbers[k],
          url: `https://github.com/${repo.owner}/${repo.name}/pull/${numbers[k]}`,
          host: "github.com",
          repository: `${repo.owner}/${repo.name}`,
          source: "created",
          stack: { base: "main", number: numbers[0], layers },
          snapshot: {
            state: "open",
            title: `PR ${numbers[k]}`,
            headBranch: `stress-branch-${numbers[k]}`,
            baseBranch: k === 0 ? "main" : `stress-branch-${numbers[k - 1]}`,
            syncedAt: t.updatedAt,
            updatedAt: t.updatedAt,
          },
        },
      ];
    });
  }
  return { cfg, now, rand, projects, threads, nextThread: total };
}

/**
 * One push of changes, applied to `state` and returned. The default step renames a live thread with the marker
 * ` · #<i>`. The churn step alternately adds a live thread and settles one. Every changed title holds the marker.
 */
export function stressStep(state: StressState, i: number): RawThread[] {
  const { cfg, rand, threads } = state;
  const at = iso(state.now + i * 1000);
  const live = threads.filter((t) => !t.settledAt);
  if (cfg.churn && i % 2 === 1) {
    const id = state.nextThread++;
    const added: RawThread = {
      id: `stress-thread-${id}`,
      projectId: pick(rand, state.projects).id,
      title: `PERF-${id} Added thread ${id} · #${i}`,
      status: "running",
      createdAt: at,
      updatedAt: at,
      settledAt: null,
      pendingRuntimeRequest: null,
      pullRequests: [],
    };
    threads.push(added);
    return [added];
  }
  const t = pick(rand, live);
  t.title = `${t.title.replace(MARK, "")} · #${i}`;
  t.updatedAt = at;
  if (cfg.churn) t.settledAt = at;
  return [t];
}

/** Decodes raw items as the real server does. */
export const decodeThreads = (raw: RawThread[]): Thread[] => raw.flatMap((r) => decodeThread(r) ?? []);

/** The threads and projects of `state`, as the server types. */
export function decodeStress(state: StressState): { threads: Thread[]; projects: Map<string, Project> } {
  const seeded = decodeItem({ kind: "snapshot", snapshot: { threads: [], projects: state.projects } });
  return {
    threads: decodeThreads(state.threads),
    projects: new Map(seeded?.kind === "snapshot" ? seeded.projects : []),
  };
}
