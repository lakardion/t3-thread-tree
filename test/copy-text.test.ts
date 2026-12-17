import { describe, expect, test } from "bun:test";

import { mdLink, prList, prMarkdown } from "../src/page/copy-text.ts";

const pr = (n: number, title: string | null, state = "open") => ({ n, title, state, url: `https://gh.test/pull/${n}` });

describe("mdLink", () => {
  test("escapes backslashes and brackets in the text", () => {
    expect(mdLink(String.raw`[WIP] a\b`, "https://x.test")).toBe(String.raw`[\[WIP\] a\\b](https://x.test)`);
  });
});

describe("prMarkdown", () => {
  test("uses the title, else the number", () => {
    expect(prMarkdown(pr(7, "Fix the rail"))).toBe("[Fix the rail](https://gh.test/pull/7)");
    expect(prMarkdown(pr(7, null))).toBe("[#7](https://gh.test/pull/7)");
  });
});

describe("prList", () => {
  test("lists the open PRs in the given order", () => {
    expect(prList([pr(1, "A"), pr(2, "B", "merged"), pr(3, null)])).toBe(
      "- [A](https://gh.test/pull/1)\n- [#3](https://gh.test/pull/3)",
    );
  });

  test("is empty with no open PR", () => {
    expect(prList([pr(2, "B", "closed")])).toBe("");
  });
});
