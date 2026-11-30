/**
 * PROTOTYPE (virtual stacks ticket 005): two looks for a branch rail, switched by `?variant=A|B`.
 * A follows the Claude Opus 5.5 mockup, B the Codex gpt-6.2-sol mockup. Throwaway: never merge.
 */
import { useEffect } from "react";

import type { RailItem, RailRow } from "./format.ts";

export type Variant = "A" | "B";
const VARIANTS: Record<Variant, string> = { A: "Claude Opus 5.5", B: "Codex gpt-6.2-sol" };
const KEYS = Object.keys(VARIANTS) as Variant[];
const asked = new URLSearchParams(location.search).get("variant");
export const VARIANT: Variant = KEYS.includes(asked as Variant) ? (asked as Variant) : "A";

const prOf = (r: RailRow) => r.t.prs[0]?.n;

/** Main rows keep their order; after each row come the branch chains based on its PR, each chain in `pos` order. */
export function orderForks(rows: RailRow[]): RailRow[] {
  const forks = rows.filter((r) => r.t.fork);
  const out: RailRow[] = [];
  const add = (r: RailRow) => {
    out.push(r);
    forks
      .filter((f) => f.t.fork!.on === prOf(r))
      .toSorted((a, b) => a.t.fork!.pos - b.t.fork!.pos)
      .forEach(add);
  };
  rows.filter((r) => !r.t.fork).forEach(add);
  return [...out, ...forks.filter((f) => !out.includes(f))];
}

/** The fork depth of each row: 0 on the main rail, one more than the row it is based on. */
export function depths(rows: RailRow[]): Map<RailRow, number> {
  const byPr = new Map<number | undefined, number>();
  const out = new Map<RailRow, number>();
  for (const r of rows) {
    const d = r.t.fork ? (byPr.get(r.t.fork.on) ?? 0) + 1 : 0;
    out.set(r, d);
    byPr.set(prOf(r), d);
  }
  return out;
}

/** The main-rail PR that a branch row descends from. */
function rootOf(r: RailRow, rows: RailRow[]): number | undefined {
  let at: RailRow | undefined = r;
  while (at?.t.fork) {
    const on: number = at.t.fork.on;
    at = rows.find((x) => prOf(x) === on);
  }
  return at ? prOf(at) : undefined;
}

/** For variant A: how many virtual and joined gh rows hang off each main-rail PR. */
export function tallies(rows: RailRow[]): Map<number | undefined, { v: number; g: number }> {
  const out = new Map<number | undefined, { v: number; g: number }>();
  for (const r of rows.filter((x) => x.t.fork)) {
    const root = rootOf(r, rows);
    const t = out.get(root) ?? { v: 0, g: 0 };
    if (r.t.fork!.kind === "virtual") t.v += 1;
    else t.g += 1;
    out.set(root, t);
  }
  return out;
}

export function Tally({ v, g }: { v: number; g: number }) {
  if (VARIANT !== "A" || v + g === 0) return null;
  return (
    <span className="ml-1 border-l pl-1 text-muted-foreground" title={`${v} virtual, ${g} joined gh stack PRs`}>
      {v > 0 && `⑂${v}`}
      {v > 0 && g > 0 && " "}
      {g > 0 && `⧉${g}`}
    </span>
  );
}

export type Lines = {
  depth: number;
  /** Columns left of the node whose line passes through the row, with their style. */
  through: { col: number; dotted: boolean }[];
  /** The elbow from the column left of the node, set on the first row of a branch chain. */
  elbow?: { dotted: boolean };
  above: boolean;
  aboveDotted: boolean;
  below: boolean;
  belowDotted: boolean;
};

const firstRow = (it: RailItem | undefined) =>
  it?.kind === "row" ? it.row : it?.what === "branch" ? it.rows[0] : undefined;
const virtualRow = (it: RailItem | undefined) => firstRow(it)?.t.fork?.kind === "virtual";
const chainStart = (it: RailItem | undefined) => firstRow(it)?.t.fork?.pos === 1;

/** The fold key of the branch chain a row sits in, named by the chain's first PR. */
export function chainKey(r: RailRow, rows: RailRow[], stackId: string): string | undefined {
  const f = r.t.fork;
  if (!f) return undefined;
  const first = rows.find((x) => x.t.fork?.on === f.on && x.t.fork.kind === f.kind && x.t.fork.pos === 1) ?? r;
  return `branch:${stackId}:${prOf(first)}`;
}

/** Replaces each folded branch, its chain and every branch nested under it, with one `branch` pile at the fork. */
export function foldBranches(
  items: RailItem[],
  depth: Map<RailRow, number>,
  keyOf: (r: RailRow) => string | undefined,
  folded: (key: string) => boolean,
): RailItem[] {
  const out: RailItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const key = it.kind === "row" && chainStart(it) ? keyOf(it.row) : undefined;
    if (it.kind !== "row" || !key || !folded(key)) {
      out.push(it);
      continue;
    }
    const d = depth.get(it.row) ?? 0;
    const rows = [it.row];
    while (items[i + 1]?.kind === "row") {
      const next = items[i + 1] as { kind: "row"; row: RailRow };
      const dn = depth.get(next.row) ?? 0;
      if (dn < d || (dn === d && chainStart(next))) break;
      rows.push(next.row);
      i++;
    }
    out.push({ kind: "pile", what: "branch", rows, key });
  }
  return out;
}

/** The rail lines of each body item: the node column, the lines that pass by it and the fork elbow. */
export function lines(items: RailItem[], depth: Map<RailRow, number>): Lines[] {
  const d = (it: RailItem) => {
    const r = it.kind === "row" ? it.row : it.what === "branch" ? it.rows[0] : undefined;
    return r ? (depth.get(r) ?? 0) : 0;
  };
  /** The next item at column `c` before the rail leaves that column. */
  const nextAt = (i: number, c: number) => {
    for (let j = i + 1; j < items.length; j++) {
      const dj = d(items[j]);
      if (dj < c) return undefined;
      /** A new chain at this column hangs off the column to its left, not this one. */
      if (dj === c) return c > 0 && chainStart(items[j]) ? undefined : items[j];
    }
    return undefined;
  };
  return items.map((it, i) => {
    const depthHere = d(it);
    const start = depthHere > 0 && chainStart(it);
    const through: Lines["through"] = [];
    for (let c = 0; c < depthHere; c++) {
      const next = nextAt(i, c);
      if (next) through.push({ col: c, dotted: virtualRow(next) });
    }
    const next = nextAt(i, depthHere);
    const after = items[i + 1];
    const childStart = after && d(after) === depthHere + 1 && chainStart(after);
    return {
      depth: depthHere,
      through,
      elbow: start ? { dotted: virtualRow(it) } : undefined,
      above: depthHere === 0 ? i > 0 : !start,
      aboveDotted: !start && virtualRow(it),
      below: !!next || !!childStart,
      belowDotted: next ? virtualRow(next) : false,
    };
  });
}

/** `⑂ 1/2 on #102` for a virtual row; a joined gh row shows `⧉ 1/2`, with `on #n` in variant A. */
export function ForkBadge({ fork }: { fork: { on: number; kind: "virtual" | "gh"; pos: number; total: number } }) {
  const virtual = fork.kind === "virtual";
  const text = `${virtual ? "⑂" : "⧉"} ${fork.pos}/${fork.total}${virtual || VARIANT === "A" ? ` on #${fork.on}` : ""}`;
  return (
    <span
      className="inline-flex flex-none items-center rounded-full border px-1.5 font-mono text-[11px] leading-5 text-muted-foreground"
      style={{ borderStyle: VARIANT === "A" && virtual ? "dashed" : "solid" }}
      title={
        virtual ? `Virtual stack ${fork.pos} of ${fork.total}, based on #${fork.on}` : `Joined gh stack on #${fork.on}`
      }
    >
      {text}
    </span>
  );
}

/** Draws the lines of one body item, in a gutter of `20 px` per column. */
export function ForkLines({ l, color, y }: { l: Lines; color: string; y: number }) {
  const line = `color-mix(in oklch, ${color} 45%, transparent)`;
  const muted = "color-mix(in oklch, var(--muted-foreground) 45%, transparent)";
  const x = (c: number) => c * 20 + 9;
  const seg = (top: number, height: number | string, col: number, dotted: boolean, tone = line) => ({
    position: "absolute" as const,
    left: x(col),
    top,
    height,
    width: 0,
    borderLeft: `2px ${dotted ? "dotted" : "solid"} ${tone}`,
  });
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {l.through.map((t) => (
        <span key={t.col} style={{ ...seg(0, "100%", t.col, t.dotted, muted) }} />
      ))}
      {l.elbow && (
        <span
          style={{
            position: "absolute",
            left: x(l.depth - 1),
            top: 0,
            width: 20 - 2,
            height: y,
            borderLeft: `2px ${l.elbow.dotted ? "dotted" : "solid"} ${line}`,
            borderBottom: `2px ${l.elbow.dotted ? "dotted" : "solid"} ${line}`,
            borderBottomLeftRadius: VARIANT === "A" ? 10 : 0,
          }}
        />
      )}
      {l.above && <span style={seg(0, y, l.depth, l.aboveDotted)} />}
      {l.below && <span style={{ ...seg(y, `calc(100% - ${y}px)`, l.depth, l.belowDotted) }} />}
    </span>
  );
}

/** The floating variant switcher: arrows and ← → keys cycle, the choice lives in the URL. */
export function ProtoSwitcher() {
  const go = (step: number) => {
    const next = KEYS[(KEYS.indexOf(VARIANT) + step + KEYS.length) % KEYS.length];
    const url = new URL(location.href);
    url.searchParams.set("variant", next);
    location.replace(url);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full bg-foreground px-3 py-1.5 text-xs text-background shadow-lg">
      <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
        ←
      </button>
      <span className="font-semibold">
        Branch rail {VARIANT} · {VARIANTS[VARIANT]}
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next variant">
        →
      </button>
    </div>
  );
}
