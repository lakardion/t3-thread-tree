import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Thread } from "../src/server/t3.ts";
import { nextLinks, readLinks, writeLinks } from "../src/server/virtual-links.ts";
import { prKey, type Links } from "../src/server/virtual-stacks.ts";

const key = (n: number) => prKey("github.com", "org/repo", n);
const thread = (...prs: [number, string][]): Thread =>
  ({
    prs: prs.map(([n, state]) => ({ n, state, host: "github.com", repository: "org/repo", source: "created" })),
  }) as unknown as Thread;
const dir = () => mkdtempSync(join(tmpdir(), "virtual-links-"));

describe("virtual links file", () => {
  test("a missing file and bad JSON read as no links", () => {
    const d = dir();
    expect(readLinks(join(d, "none")).size).toBe(0);
    writeFileSync(join(d, "bad"), "{");
    expect(readLinks(join(d, "bad")).size).toBe(0);
  });

  test("links round-trip, and the folder is made", () => {
    const file = join(dir(), "a", "b", "links");
    const links: Links = new Map([[key(10), 2]]);
    writeLinks(file, links);
    expect(readLinks(file)).toEqual(links);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual([
      { host: "github.com", repository: "org/repo", n: 10, parent: 2 },
    ]);
  });
});

describe("nextLinks", () => {
  test("keeps links of open PRs and drops merged, closed and absent ones", () => {
    const stored: Links = new Map([
      [key(10), 2],
      [key(11), 2],
      [key(12), 2],
      [key(13), 2],
    ]);
    const next = nextLinks(stored, new Map(), [thread([10, "open"], [11, "merged"], [12, "closed"])]);
    expect([...next.keys()]).toEqual([key(10)]);
  });

  test("a live link wins over a stored one", () => {
    const next = nextLinks(new Map([[key(10), 1]]), new Map([[key(10), 2]]), [thread([10, "open"])]);
    expect(next.get(key(10))).toBe(2);
  });
});
