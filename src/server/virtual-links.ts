/** The stored virtual links: a nested PR keeps its parent PR after GitHub changes its base. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import * as v from "valibot";

import type { Thread } from "./t3.ts";
import { prKey, type Links } from "./virtual-stacks.ts";

const Entries = v.array(v.object({ host: v.string(), repository: v.string(), n: v.number(), parent: v.number() }));

/** A missing or bad file gives no links. */
export function readLinks(file: string): Links {
  try {
    const entries = v.parse(Entries, JSON.parse(readFileSync(file, "utf8")));
    return new Map(entries.map((e) => [prKey(e.host, e.repository, e.n), e.parent]));
  } catch {
    return new Map();
  }
}

/** The rename keeps a crash from leaving half a file. */
export function writeLinks(file: string, links: Links): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, serializeLinks(links));
  renameSync(`${file}.tmp`, file);
}

export function serializeLinks(links: Links): string {
  return JSON.stringify(
    [...links].map(([key, parent]) => {
      const [host, repository, n] = key.split("\t");
      return { host, repository, n: Number(n), parent };
    }),
  );
}

/** The stored links with the live ones on top, minus those of PRs that no thread of the stream links as open. */
export function nextLinks(stored: Links, live: Links, threads: Iterable<Thread>): Links {
  const open = new Set<string>();
  for (const t of threads) for (const p of t.prs) if (p.state === "open") open.add(prKey(p.host, p.repository, p.n));
  return new Map([...stored, ...live].filter(([key]) => open.has(key)));
}
