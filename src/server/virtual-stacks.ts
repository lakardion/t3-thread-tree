/**
 * Stack units: a parent gh stack with the virtual and joined stacks that hang from its PRs.
 * A virtual stack is a chain of PRs based on the head branch of a PR in a gh stack. A joined stack is a gh stack
 * based on such a head. The match is pure; the stored links keep a nested PR attached after its base changes.
 */
import type { Pr, Thread } from "./t3.ts";

export const STACK_SOURCES = new Set(["created", "stack", "agent"]);

/** `order` holds the open PRs, which get numbers. `slots` adds merged PRs at their place in the stack. */
export type Stack = { set: Set<number>; threads: Thread[]; order: number[]; slots: number[] };

/** Stored virtual links: nested PR key to the number of its parent PR, in the same host and repository. */
export type Links = Map<string, number>;

export type Branch = {
  kind: "virtual" | "joined";
  /** The PR the chain forks from. */
  parent: number;
  /** The PRs of the chain, bottom first. */
  prs: number[];
  /** 1 for a chain on the parent gh stack, +1 for each chain under it. */
  depth: number;
  /** The slot index, in the parent gh stack, of the main rail stop the chain hangs from. */
  fork: number;
  /** The index in `stacks` of a joined stack. A virtual branch has none. */
  si?: number;
};

export type Unit = {
  /** Index of the parent gh stack in `stacks`. Its id is the unit's stack id. */
  root: number;
  /** Indexes of the joined stacks. */
  joined: number[];
  branches: Branch[];
  /** Branch thread ids in branch order: fork, depth, `createdAt`. */
  threads: string[];
};

export const prKey = (host: string, repository: string, n: number) => `${host}\t${repository}\t${n}`;
const headKey = (host: string, repository: string, head: string) => `${host}\t${repository}\t${head}`;
const numOf = (key: string) => Number(key.slice(key.lastIndexOf("\t") + 1));

type Cand = { key: string; n: number; head: string; base: string; open: boolean; host: string; repository: string };
type Parent = { key: string; live: boolean };

const counts = (p: Pr) => STACK_SOURCES.has(p.source) && p.state !== "closed";

export function matchUnits(stacks: Stack[], threads: Thread[], stored: Links): { units: Unit[]; live: Links } {
  /** Stack PRs by key, with their stack and slot. */
  const inStack = new Map<string, { si: number; slot: number }>();
  const byHead = new Map<string, string>();
  const addHead = (p: Pr, head: string | null, key: string) => {
    if (head !== null && !byHead.has(headKey(p.host, p.repository, head)))
      byHead.set(headKey(p.host, p.repository, head), key);
  };
  const stackKeys = stacks.map(() => [] as string[]);
  stacks.forEach((st, si) => {
    const add = (p: Pr, n: number, head: string | null) => {
      const key = prKey(p.host, p.repository, n);
      if (!inStack.has(key)) {
        inStack.set(key, { si, slot: st.slots.indexOf(n) });
        stackKeys[si].push(key);
      }
      addHead(p, head, key);
    };
    for (const p of st.threads.flatMap((t) => t.prs).filter(counts)) {
      add(p, p.n, p.head);
      p.stackSlots?.forEach((n, i) => add(p, n, p.stackHeads?.[i] ?? null));
    }
  });

  const cands = new Map<string, Cand>();
  for (const p of threads.flatMap((t) => t.prs)) {
    const key = prKey(p.host, p.repository, p.n);
    if (!STACK_SOURCES.has(p.source) || (p.state !== "open" && p.state !== "merged")) continue;
    if (p.head === null || p.base === null || inStack.has(key) || cands.has(key)) continue;
    cands.set(key, {
      key,
      n: p.n,
      head: p.head,
      base: p.base,
      open: p.state === "open",
      host: p.host,
      repository: p.repository,
    });
    addHead(p, p.head, key);
  }

  /** The parent PR key of a nested PR: the live base, else the stored link when the live base matches no head. */
  const parentOf = (
    host: string,
    repository: string,
    base: string | null,
    keys: string[],
    own: (k: string) => boolean,
    canStore: boolean,
  ): Parent | null => {
    const hit = base === null ? undefined : byHead.get(headKey(host, repository, base));
    if (hit !== undefined && !own(hit)) return { key: hit, live: true };
    const n = canStore ? keys.map((k) => stored.get(k)).find((x) => x !== undefined) : undefined;
    const kept = n === undefined ? undefined : prKey(host, repository, n);
    return kept !== undefined && !own(kept) && (inStack.has(kept) || cands.has(kept))
      ? { key: kept, live: false }
      : null;
  };

  const kids = new Map<string, ({ cand: Cand } | { si: number })[]>();
  const attach = (parent: string, kid: { cand: Cand } | { si: number }) =>
    kids.set(parent, [...(kids.get(parent) ?? []), kid]);
  const parents = new Map<string, Parent>();
  for (const c of cands.values()) {
    const par = parentOf(c.host, c.repository, c.base, [c.key], (k) => k === c.key, c.open);
    if (par) {
      parents.set(c.key, par);
      attach(par.key, { cand: c });
    }
  }
  /** Whether the parent chain of a PR ends at a gh stack PR. */
  const anchored = (key: string) => {
    const seen = new Set<string>();
    for (let k: string | undefined = key; k !== undefined && !seen.has(k); k = parents.get(k)?.key) {
      if (inStack.has(k)) return true;
      seen.add(k);
    }
    return false;
  };
  /** The keys of the open PRs of each stack. */
  const openKeys: string[][] = [];
  const isRoot = stacks.map(() => true);
  stacks.forEach((st, si) => {
    const link = st.threads.flatMap((t) => t.prs).find((p) => counts(p) && p.stackBase !== null);
    if (!link) return;
    openKeys[si] = st.order.map((n) => prKey(link.host, link.repository, n));
    const par = parentOf(
      link.host,
      link.repository,
      link.stackBase,
      openKeys[si],
      (k) => inStack.get(k)?.si === si,
      true,
    );
    if (par && anchored(par.key)) {
      isRoot[si] = false;
      parents.set(`stack:${si}`, par);
      attach(par.key, { si });
    }
  });

  const live: Links = new Map();
  const units: Unit[] = [];
  const unitOfThread = new Map<string, { fork: number; depth: number; createdAt: string; unit: Unit }>();
  const inStackThread = new Set(stacks.flatMap((st) => st.threads.map((t) => t.id)));
  const record = (id: string, b: Branch, unit: Unit, createdAt: string | null) => {
    if (!unitOfThread.has(id)) unitOfThread.set(id, { fork: b.fork, depth: b.depth, createdAt: createdAt ?? "", unit });
  };

  /** The threads outside every stack by the key of each of their open stack PRs, in thread order. */
  const chainThreads = new Map<string, Thread[]>();
  for (const t of threads) {
    if (inStackThread.has(t.id)) continue;
    for (const key of new Set(
      t.prs
        .filter((p) => p.state === "open" && STACK_SOURCES.has(p.source))
        .map((p) => prKey(p.host, p.repository, p.n)),
    )) {
      const list = chainThreads.get(key);
      if (list) list.push(t);
      else chainThreads.set(key, [t]);
    }
  }

  stacks.forEach((_, root) => {
    if (!isRoot[root]) return;
    const unit: Unit = { root, joined: [], branches: [], threads: [] };
    units.push(unit);
    const chainOf = new Map<string, Branch>();
    const branchOfStack = new Map<number, Branch>();
    const place = (key: string): { depth: number; fork: number; chain: Branch | null } => {
      const loc = inStack.get(key);
      if (loc?.si === root) return { depth: 0, fork: loc.slot, chain: null };
      const chain = loc ? branchOfStack.get(loc.si)! : chainOf.get(key)!;
      return { depth: chain.depth, fork: chain.fork, chain };
    };
    const seen = new Set<string>();
    const queue = [...stackKeys[root]];
    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      if (seen.has(key)) continue;
      seen.add(key);
      const here = kids.get(key) ?? [];
      const lowest = here.flatMap((k) => ("cand" in k ? [k.cand.n] : [])).toSorted((a, b) => a - b)[0];
      const at = place(key);
      for (const kid of here) {
        if ("cand" in kid) {
          const c = kid.cand;
          let chain =
            c.n === lowest && at.chain?.kind === "virtual" && at.chain.prs.at(-1) === numOf(key) ? at.chain : null;
          if (chain) chain.prs.push(c.n);
          else {
            chain = { kind: "virtual", parent: numOf(key), prs: [c.n], depth: at.depth + 1, fork: at.fork };
            unit.branches.push(chain);
          }
          chainOf.set(c.key, chain);
          if (parents.get(c.key)!.live && c.open) live.set(c.key, numOf(key));
          queue.push(c.key);
        } else {
          const st = stacks[kid.si];
          const b: Branch = {
            kind: "joined",
            parent: numOf(key),
            prs: [...st.slots],
            depth: at.depth + 1,
            fork: at.fork,
            si: kid.si,
          };
          unit.joined.push(kid.si);
          unit.branches.push(b);
          branchOfStack.set(kid.si, b);
          if (parents.get(`stack:${kid.si}`)!.live) for (const k of openKeys[kid.si]) live.set(k, numOf(key));
          for (const t of st.threads) record(t.id, b, unit, t.createdAt);
          queue.push(...stackKeys[kid.si]);
        }
      }
    }
    for (const t of new Set([...chainOf.keys()].flatMap((k) => chainThreads.get(k) ?? []))) {
      const p = t.prs.find(
        (x) => x.state === "open" && STACK_SOURCES.has(x.source) && chainOf.has(prKey(x.host, x.repository, x.n)),
      );
      if (p) record(t.id, chainOf.get(prKey(p.host, p.repository, p.n))!, unit, t.createdAt);
    }
  });

  for (const [id, r] of [...unitOfThread].toSorted(
    ([ia, a], [ib, b]) =>
      a.fork - b.fork || a.depth - b.depth || a.createdAt.localeCompare(b.createdAt) || ia.localeCompare(ib),
  ))
    r.unit.threads.push(id);
  return { units, live };
}
