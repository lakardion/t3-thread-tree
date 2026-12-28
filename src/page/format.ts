import { allThreads, type Group, type Label, type PrNode, type ThreadNode, type Tree } from "../shared/tree.ts";

/** Adjacent groups with the same stack id form one run. A branch with no stack is a run of one. */
export function stackRuns(bs: Group[]): Group[][] {
  const runs: Group[][] = [];
  for (const b of bs) {
    const last = runs.at(-1);
    if (b.stack && last?.[0]?.stack?.id === b.stack.id) last.push(b);
    else runs.push([b]);
  }
  return runs;
}

/** The PR a stack group opened: the first PR of its thread with a stack position. */
export const ownPr = (g: Group): PrNode | undefined => allThreads(g).find((t) => t.stack?.pos)?.prs[0];

/** The stack position of the PR a stack group opened, or undefined when no thread of it has one. */
export const ownPos = (g: Group): number | undefined =>
  allThreads(g).find((t) => t.stack?.pos)?.stack?.pos ?? undefined;

/** The label of a stack stop: its PR number, or its position when it has no PR. */
export const stopLabel = (n: number | undefined, pr: number | undefined): string => (pr ? `#${pr}` : n ? `${n}` : "");

/** `tally` counts the virtual (`v`) and joined (`g`) branch rows with a PR that hang under a main stop. */
export type RailStop = {
  id: string;
  label: string;
  p: PrNode | undefined;
  n: number | undefined;
  tally?: { v: number; g: number };
};
export type RailRow = { t: ThreadNode; chip: string | undefined; stop: RailStop; n: number | undefined };

/**
 * The stops and rows of one stack run. Each thread with a stack position is a stop, in position order;
 * a group with no such thread is one stop. A row with no stop of its own takes its group's first stop.
 * A stop's number is its stack position, so it stays right when a filter hides other stops.
 * Each branch chain sits after the row that holds its parent PR, a nested chain after its parent branch row.
 * A chain whose parent has no row goes last. Chains keep unit order, rows in a chain keep their place.
 */
export function railRows(run: Group[]): { stops: RailStop[]; rows: RailRow[] } {
  const stops: RailStop[] = [];
  const rows: RailRow[] = [];
  const branches: RailRow[] = [];
  for (const g of run) {
    const byPos = g.threads.filter((t) => t.stack?.pos).toSorted((a, b) => a.stack!.pos! - b.stack!.pos!);
    const own = new Map(byPos.map((t) => [t.id, { id: t.id, label: g.label, p: t.prs[0], n: t.stack!.pos! }]));
    const merged = g.threads[0]?.prs[0]?.state === "merged" ? g.threads[0].prs[0] : undefined;
    const first = own.values().next().value ?? { id: g.id, label: g.label, p: ownPr(g) ?? merged, n: ownPos(g) };
    if (!g.threads.every((t) => t.branch)) stops.push(...(own.size ? own.values() : [first]));
    [...byPos, ...g.threads.filter((x) => !own.has(x.id))].forEach((t, j) => {
      if (t.branch) {
        branches.push({
          t,
          chip: t.key ?? undefined,
          stop: { id: t.id, label: g.label, p: t.prs[0], n: undefined },
          n: undefined,
        });
        return;
      }
      const stop = own.get(t.id);
      const numbered = stop ?? (!own.size && j === 0 ? first : undefined);
      rows.push({ t, chip: t.key ?? undefined, stop: stop ?? first, n: numbered?.n });
    });
  }
  branches.sort((a, b) => a.t.branch!.at - b.t.branch!.at);
  const chains = new Map<number, RailRow[]>();
  for (const r of branches) chains.set(r.t.branch!.chain, [...(chains.get(r.t.branch!.chain) ?? []), r]);
  for (const c of chains.values()) c.sort((a, b) => (a.t.branch!.pos ?? Infinity) - (b.t.branch!.pos ?? Infinity));
  const out: RailRow[] = [];
  const placed = new Set<number>();
  const place = (r: RailRow, root: RailStop | undefined) => {
    out.push(r);
    const b = r.t.branch;
    if (root && b && b.pos !== null) {
      root.tally ??= { v: 0, g: 0 };
      root.tally[b.kind === "virtual" ? "v" : "g"] += 1;
    }
    for (const [chain, c] of chains) {
      if (placed.has(chain) || !r.t.prs.some((p) => p.n === c[0].t.branch!.parent)) continue;
      placed.add(chain);
      c.forEach((x) => place(x, root));
    }
  };
  for (const r of rows) place(r, r.stop);
  for (const [chain, c] of chains)
    if (!placed.has(chain)) {
      placed.add(chain);
      c.forEach((x) => place(x, undefined));
    }
  return { stops, rows: out };
}

/** A stop with no number whose PR is merged. */
export const isMergedStop = (s: RailStop): boolean => !s.n && s.p?.state === "merged";

/** A row with no number whose thread's first PR is merged. */
export const isMergedRow = (r: RailRow): boolean => !r.n && r.t.prs[0]?.state === "merged";

/** The rows of one branch chain. */
export const chainRows = (rows: RailRow[], chain: number): RailRow[] => rows.filter((r) => r.t.branch?.chain === chain);

/** The PRs of a chain in chain order, each once: the first PR of a row with a place in it, and each other PR in the stack that the chain names. */
export const chainPrs = (rows: RailRow[], chain: number): PrNode[] => [
  ...new Map(
    chainRows(rows, chain).flatMap(({ t }) => {
      const { pos, number } = t.branch!;
      return t.prs
        .filter((p, i) => (i === 0 && pos !== null) || (i > 0 && number !== undefined && p.stack?.number === number))
        .map((p) => [p.n, p] as const);
    }),
  ).values(),
];

export type RailItem =
  | { kind: "row"; row: RailRow }
  | { kind: "pile"; what: "merged" | "branch" | "more"; rows: RailRow[] };

/**
 * The body items of a rail. Each pile sits at its first row.
 * A closed rail piles its main merged rows, keeps the rows of its first two other main stops and piles every
 * other row, branch rows included, into one `more` pile after them.
 * An open rail folds the rows of each chain of `closedChains` into a `branch` pile. Chains nested under it stay.
 * A chain with one row does not fold: its pile would take the same space.
 * When `mergedOpen` is off, the merged rows left form one `merged` pile for each rail.
 */
export function railView(
  rows: RailRow[],
  {
    open,
    mergedOpen,
    closedChains = new Set(),
  }: { open: boolean; mergedOpen: boolean; closedChains?: ReadonlySet<number> },
): RailItem[] {
  const kept = new Set(
    rows
      .filter((r) => !r.t.branch && !isMergedRow(r))
      .map((r) => r.stop.id)
      .filter((id, i, ids) => ids.indexOf(id) === i)
      .slice(0, 2),
  );
  const folds = (chain: number) => closedChains.has(chain) && chainRows(rows, chain).length > 1;
  const keyOf = (r: RailRow) => {
    const b = r.t.branch;
    if (!open) return b ? "more" : isMergedRow(r) ? "merged:0" : kept.has(r.stop.id) ? undefined : "more";
    const key = b && folds(b.chain) ? `branch:${b.chain}` : undefined;
    return key ?? (!mergedOpen && isMergedRow(r) ? `merged:${b?.chain ?? 0}` : undefined);
  };
  const items: RailItem[] = [];
  const piles = new Map<string, RailRow[]>();
  const more: RailRow[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) items.push({ kind: "row", row });
    else if (key === "more") more.push(row);
    else if (piles.has(key)) piles.get(key)!.push(row);
    else {
      piles.set(key, [row]);
      items.push({ kind: "pile", what: key.split(":")[0] as "merged" | "branch", rows: piles.get(key)! });
    }
  }
  /** The `more` pile comes last; its first row is the first one after the last kept row. */
  if (more.length > 0) {
    const last = Math.max(-1, ...items.flatMap((i) => (i.kind === "row" ? [rows.indexOf(i.row)] : [])));
    const lead = more.find((r) => rows.indexOf(r) > last);
    items.push({ kind: "pile", what: "more", rows: lead ? [lead, ...more.filter((r) => r !== lead)] : more });
  }
  /** A merged or more pile of held rows has nothing to count. A branch pile stays: it reopens its chain. */
  return items.filter((i) => i.kind === "row" || i.what === "branch" || !i.rows.every((r) => r.t.held));
}

/** The thread ids that show the stack number of their joined stack: the first row item of each chain. */
export function numberRows(items: RailItem[]): Set<string> {
  const seen = new Set<number>();
  const ids = new Set<string>();
  for (const it of items) {
    if (it.kind !== "row") continue;
    const b = it.row.t.branch;
    if (!b || seen.has(b.chain)) continue;
    seen.add(b.chain);
    if (b.number) ids.add(it.row.t.id);
  }
  return ids;
}

export type RailLines = {
  depth: number;
  /** Columns left of the node whose line passes the row. */
  through: { col: number; dotted: boolean }[];
  /** The elbow from the column left of the node, on the first row of a chain. */
  elbow?: { dotted: boolean };
  above: boolean;
  aboveDotted: boolean;
  below: boolean;
  belowDotted: boolean;
};

/**
 * The rail lines of each item: the node column, the lines that pass by it and the elbow of a chain.
 * A line is dotted when the row it leads to is virtual.
 */
export function railLines(items: RailItem[]): RailLines[] {
  const branchOf = (it: RailItem | undefined) =>
    it?.kind === "row" ? it.row.t.branch : it?.what === "more" ? undefined : it?.rows[0].t.branch;
  const depth = (it: RailItem) => branchOf(it)?.depth ?? 0;
  const seen = new Set<number>();
  const starts = items.map((it) => {
    const c = branchOf(it)?.chain;
    return c !== undefined && !seen.has(c) && !!seen.add(c);
  });
  const dotted = (i: number | undefined) => i !== undefined && branchOf(items[i])?.kind === "virtual";
  /** The first later chain start in column `c + 1` before the rail leaves column `c`: a fork that hangs off the line. */
  const forkAt = (i: number, c: number) => {
    for (let j = i + 1; j < items.length; j++) {
      const d = depth(items[j]);
      if (d <= c) return undefined;
      if (d === c + 1 && starts[j]) return j;
    }
    return undefined;
  };
  /** The next item at column `c` before the rail leaves it. A chain start at `c` hangs off the column to its left. */
  const nextAt = (i: number, c: number) => {
    for (let j = i + 1; j < items.length; j++) {
      const d = depth(items[j]);
      if (d < c) return undefined;
      if (d === c) return c > 0 && starts[j] ? undefined : j;
    }
    return undefined;
  };
  return items.map((it, i) => {
    const d = depth(it);
    const start = d > 0 && starts[i];
    const through: RailLines["through"] = [];
    for (let c = 0; c < d; c++) {
      const next = nextAt(i, c) ?? forkAt(i, c);
      if (next !== undefined) through.push({ col: c, dotted: dotted(next) });
    }
    const next = nextAt(i, d) ?? forkAt(i, d);
    return {
      depth: d,
      through,
      elbow: start ? { dotted: dotted(i) } : undefined,
      above: d === 0 ? i > 0 : !start,
      aboveDotted: !start && dotted(i),
      below: next !== undefined,
      belowDotted: dotted(next),
    };
  });
}

/** The Issue key that every row shares, else null. Null for no rows. */
export const sharedKey = (rows: RailRow[]): string | null =>
  rows.length && rows.every((r) => r.t.key === rows[0].t.key) ? (rows[0].t.key ?? null) : null;

/** The caption of a branch pile: "⑂ TIB-1 · 2 more" with a shared key, else "⑂ 2 more". Held rows are not counted. */
export function branchCaption(rows: RailRow[]): string {
  const n = rows.filter((r) => !r.t.held).length;
  const key = sharedKey(rows);
  return n ? `⑂ ${key ? `${key} · ` : ""}${n} more` : `⑂ ${key ?? "more"}`;
}

/** The `branch:` fold ids of the chains of `threads` in stack `stack`. A chain with one thread does not fold. */
export function branchIds(stack: string, threads: ThreadNode[]): string[] {
  const chains = threads.flatMap((t) => t.branch?.chain ?? []);
  return [...new Set(chains.filter((c, i) => chains.indexOf(c) !== i))].map((c) => `branch:${stack}:${c}`);
}

/**
 * The rail color of a stack PR: grey when draft or unknown, red when blocked, green when approved, blue otherwise.
 * The `-fg` tokens keep 4.5:1 contrast against `--background` text in both themes.
 */
export function prTone(p: PrNode | undefined): string {
  if (!p || p.draft) return "var(--muted-foreground)";
  if (p.checks === "failing" || p.conflicting || p.review === "changes-requested") return "var(--status-failed-fg)";
  if (p.review === "approved") return "var(--status-done-fg)";
  return "var(--status-working-fg)";
}

/** "now" below 1 minute, then "12m", "3h", "2d". */
export function ago(iso: string, now: number): string {
  const m = Math.floor((now - Date.parse(iso)) / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return `${Math.floor(m / 1440)}d`;
}

/** `ago` of a time in ms. */
export const agoAt = (at: number, now: number): string => ago(new Date(at).toISOString(), now);

/** The phrase with its elapsed time: "Working 12m", "Approval · 3m". */
export function phraseWith(t: Pick<ThreadNode, "status" | "phrase" | "since">, now: number): string {
  if (!t.since) return t.phrase;
  return `${t.phrase}${t.status === "needs-input" ? " ·" : ""} ${ago(t.since, now)}`;
}

/** The title without its key prefix and the separators after it. */
export function stripKey(title: string, key: string): string {
  if (!title.startsWith(key)) return title;
  return title.slice(key.length).replace(/^[\s·:-]+/, "") || title;
}

/** The one thread of a loose group that folds into its row, else null. */
export const folded = (b: Group): ThreadNode | null =>
  b.kind === "loose" && b.threads.length === 1 ? b.threads[0] : null;

/** The Linear issue URL, else null. With teams set, only a key of a listed team links. */
export function linearHref(key: string, linear: Tree["linear"]): string | null {
  if (!linear || (linear.teams.length && !linear.teams.includes(key.slice(0, key.lastIndexOf("-"))))) return null;
  return `https://linear.app/${linear.workspace}/issue/${key}`;
}

/** The fold ids of a group and of the groups and PR stacks in it. A group that folds into its one thread has none. */
export const groupIds = (g: Group): string[] =>
  g.kind === "loose" ? foldIds(g) : folded(g) ? g.threads.flatMap(mapFolds) : [g.id, ...foldIds(g)];

/** The fold ids of the Map heads in a thread and its subthreads. A head folds under its own id. */
export const mapFolds = (t: ThreadNode): string[] => [...(t.map ? [t.id] : []), ...t.children.flatMap(mapFolds)];

/** The fold ids of the rows in a project: its groups, its PR stacks and the Map heads of its threads. */
export const foldIds = (project: Group): string[] => [
  ...stackRuns(project.groups).flatMap((run) =>
    run[0].stack
      ? [
          `rail:${run[0].stack.id}`,
          `merged:${run[0].stack.id}`,
          ...branchIds(
            run[0].stack.id,
            run.flatMap((g) => g.threads),
          ),
          ...run.flatMap(foldIds),
        ]
      : groupIds(run[0]),
  ),
  ...project.threads.flatMap(mapFolds),
];

/** Initials of the first three words of a label name: "ready-for-review" gives "RFR". */
export const initials = (name: string): string =>
  name
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Black or white text for a label color of six hex digits. */
export const ink = (hex: string): string => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000" : "#fff";
};

/**
 * The Label pill of a row: its first watched label in list order, the count of the other names, and the tooltip.
 * Only the open PRs of the row count. Null for a settled row or with no match.
 */
export function labelPill(t: ThreadNode, watched: string[]): { label: Label; more: number; tip: string } | null {
  if (t.settled || !watched.length) return null;
  const order = watched.map((w) => w.toLowerCase());
  const hits = t.prs
    .filter((p) => p.state === "open")
    .flatMap((p) => p.labels.filter((l) => order.includes(l.name.toLowerCase())).map((l) => ({ l, n: p.n })))
    .toSorted((a, b) => order.indexOf(a.l.name.toLowerCase()) - order.indexOf(b.l.name.toLowerCase()));
  if (!hits.length) return null;
  const names = new Set(hits.map((h) => h.l.name.toLowerCase()));
  return {
    label: hits[0].l,
    more: names.size - 1,
    tip: hits.map((h) => `${h.l.name}: #${h.n}`).join(" · "),
  };
}

/** "2026-12-04" as "Dec 4". Read as UTC, so the local zone never moves the day. */
export const shortDate = (d: string) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
