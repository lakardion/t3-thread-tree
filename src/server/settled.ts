import { find, hits, type Hit } from "../shared/find.ts";
import type { Group, ThreadNode } from "../shared/tree.ts";
import type { Project, Thread } from "./t3.ts";

/** The most settled hits that Find returns. */
export const FIND_CAP = 50;

/** Settle time in ms, zero-padded so a string compare orders it, then the id. A bad date sorts first. */
export const settledKey = (t: Thread) => `${String(Date.parse(t.settledAt ?? "") || 0).padStart(16, "0")} ${t.id}`;

const listed = (t: Thread) => !!t.settledAt && !t.workflowRun && !t.parentThreadId && !t.sideChat && !t.gone;

/** The count, newest settle key and newest update of the threads that pass `keep`. */
function newest(threads: Iterable<Thread>, keep: (t: Thread) => boolean) {
  let count = 0;
  let key = "";
  let updated = 0;
  for (const t of threads) {
    if (!keep(t)) continue;
    count++;
    const k = settledKey(t);
    if (k > key) key = k;
    updated = Math.max(updated, Date.parse(t.updatedAt) || 0);
  }
  return { count, key, updated };
}

/** Changes when a settled thread appears, leaves or changes: `count:newest settle:newest update`. Empty with none. */
export function settledSignature(threads: Iterable<Thread>): string {
  const { count, key, updated } = newest(threads, listed);
  return count ? `${count}:${key}:${updated}` : "";
}

/** The PR fields that stack building reads. */
const stackPr = (p: Thread["prs"][number]) =>
  [p.host, p.repository, p.n, p.source, p.state, p.head, p.base, p.syncedAt, p.stackBase, p.stackNumber].join(
    "\u0002",
  ) + `\u0002${p.stackSlots?.join(",")}\u0002${p.stackLayers?.join(",")}\u0002${p.stackHeads?.join(",")}`;

/**
 * Changes when a settled row or its text can change: the count, newest settle and newest update of every thread with
 * `settledAt` (subthreads included), each project's id, title and path, and the id, title and stack PR fields of every
 * other thread.
 */
export function settledRevision(threads: Iterable<Thread>, projects: Map<string, Project>): string {
  const all = [...threads];
  const { count, key, updated } = newest(all, (t) => !!t.settledAt);
  const rest = all.filter((t) => !t.settledAt).map((t) => [t.id, t.title, ...t.prs.map(stackPr)].join("\u0001"));
  const named = [...projects].map(([id, p]) => `${id}\u0000${p.title}\u0000${p.path ?? ""}`);
  return `${count}:${key}:${updated}:${Bun.hash(rest.join("\u0003"))}:${Bun.hash(named.join("\u0001"))}`;
}

const withChildren = (t: ThreadNode): ThreadNode[] => [t, ...t.children.flatMap(withChildren)];
const settledIn = (b: Group): ThreadNode[] => [
  ...b.groups.flatMap(settledIn),
  ...b.threads.flatMap(withChildren).filter((t) => t.settled),
];

/** Every settled row of the tree with its sort key, newest settle first. Nested rows count. */
export function settledKeyed(projects: Group[], threads: Map<string, Thread>) {
  return projects
    .flatMap((p) =>
      /** A Map header takes `settled` from its thread but has its own id, such as `map:<key>`. */
      settledIn(p)
        .filter((t) => {
          const th = threads.get(t.id);
          return !!th && listed(th);
        })
        .map((t) => ({
          project: { id: p.id, label: p.label, kind: "project", repo: p.repo, groups: [], threads: [] } as Group,
          t,
          key: settledKey(threads.get(t.id)!),
        })),
    )
    .toSorted((a, b) => (a.key < b.key ? 1 : -1));
}

/** The page after `after` of a `settledKeyed` list. `next` is null on the last page. */
export function pageOf(keyed: ReturnType<typeof settledKeyed>, after: string | null, limit: number) {
  const rest = after === null ? keyed : keyed.filter((k) => k.key < after);
  const page = rest.slice(0, limit);
  return {
    items: page.map(({ project, t }) => ({ project, t })),
    next: rest.length > limit ? page[page.length - 1].key : null,
    total: keyed.length,
  };
}

/**
 * One page of settled threads, newest settle first. `projects` is the tree with settled threads; nested rows count.
 * `after` is the `next` of the previous page. `next` is null on the last page.
 */
export const settledPage = (projects: Group[], threads: Map<string, Thread>, after: string | null, limit: number) =>
  pageOf(settledKeyed(projects, threads), after, limit);

/** The settled rows of the settled tree, ordered for pages and indexed for Find. Rebuilds only when `revision()` changes. */
export function settledProjection(o: {
  revision: () => string;
  build: () => Group[];
  threads: () => Map<string, Thread>;
}) {
  let at: string | null = null;
  let keyed: ReturnType<typeof settledKeyed> = [];
  let corpus: Hit[] = [];
  const fresh = () => {
    const rev = o.revision();
    if (rev === at) return;
    const tree = o.build();
    keyed = settledKeyed(tree, o.threads());
    corpus = hits(tree)
      .filter((h) => h.t.settled)
      .map((h) => ({ ...h, t: { ...h.t, children: [] } }));
    at = rev;
  };
  return {
    page(after: string | null, limit: number) {
      fresh();
      return pageOf(keyed, after, limit);
    },
    find(q: string) {
      fresh();
      const found = find(corpus, q);
      return { hits: found.slice(0, FIND_CAP), total: found.length };
    },
  };
}

/** `GET /settled?after=&limit=`: a page of `settledPage`. `limit` defaults to 50 and clamps to 1..1000. */
export function settledRoutes(o: { page: (after: string | null, limit: number) => ReturnType<typeof settledPage> }) {
  return {
    "/settled": {
      GET: (req: Request) => {
        const params = new URL(req.url).searchParams;
        const n = Number.parseInt(params.get("limit") ?? "", 10);
        const limit = Number.isNaN(n) ? 50 : Math.min(Math.max(n, 1), 1000);
        return Response.json(o.page(params.get("after"), limit));
      },
    },
  };
}
