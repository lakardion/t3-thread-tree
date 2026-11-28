import { describe, expect, test } from "bun:test";

import { entryRow, keptRow, stepRow, upNextKey } from "../src/page/up-next-keys.ts";

const ev = (key: string, mods: Partial<Record<"metaKey" | "ctrlKey" | "altKey", boolean>> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...mods,
});

describe("upNextKey", () => {
  test("j and ArrowDown move down, k and ArrowUp move up", () => {
    expect(upNextKey(ev("j"), "row", true)).toBe("down");
    expect(upNextKey(ev("ArrowDown"), "other", true)).toBe("down");
    expect(upNextKey(ev("k"), "row", true)).toBe("up");
    expect(upNextKey(ev("ArrowUp"), "other", true)).toBe("up");
  });
  test("Enter and Space open the focused row only", () => {
    expect(upNextKey(ev("Enter"), "row", true)).toBe("open");
    expect(upNextKey(ev(" "), "row", true)).toBe("open");
    expect(upNextKey(ev("Enter"), "other", true)).toBeNull();
    expect(upNextKey(ev(" "), "other", true)).toBeNull();
  });
  test("n opens next only with a target", () => {
    expect(upNextKey(ev("n"), "row", true)).toBe("next");
    expect(upNextKey(ev("n"), "row", false)).toBeNull();
  });
  test("Escape hides", () => {
    expect(upNextKey(ev("Escape"), "other", false)).toBe("hide");
  });
  test("a held modifier stops every key", () => {
    for (const mod of ["metaKey", "ctrlKey", "altKey"] as const) {
      expect(upNextKey(ev("j", { [mod]: true }), "row", true)).toBeNull();
      expect(upNextKey(ev("Escape", { [mod]: true }), "row", true)).toBeNull();
    }
  });
  test("in the issue key link no key acts", () => {
    expect(upNextKey(ev("Enter"), "link", true)).toBeNull();
    expect(upNextKey(ev("j"), "link", true)).toBeNull();
  });
  test("other keys do nothing", () => {
    expect(upNextKey(ev("x"), "row", true)).toBeNull();
    expect(upNextKey(ev("J"), "row", true)).toBeNull();
  });
});

describe("stepRow", () => {
  const ids = ["a", "b", "c"];
  test("moves one row", () => {
    expect(stepRow(ids, "a", 1)).toBe("b");
    expect(stepRow(ids, "c", -1)).toBe("b");
  });
  test("stops at the ends", () => {
    expect(stepRow(ids, "c", 1)).toBe("c");
    expect(stepRow(ids, "a", -1)).toBe("a");
  });
  test("with no row in focus, goes to the first row", () => {
    expect(stepRow(ids, null, 1)).toBe("a");
    expect(stepRow(ids, null, -1)).toBe("a");
  });
  test("with no rows, gives null", () => {
    expect(stepRow([], null, 1)).toBeNull();
  });
});

describe("entryRow", () => {
  test("the target row", () => expect(entryRow(["a", "b"], "b")).toBe("b"));
  test("else the first row", () => expect(entryRow(["a", "b"], null)).toBe("a"));
  test("else Open next", () => expect(entryRow([], null)).toBeNull());
});

describe("keptRow", () => {
  test("keeps the same row when it stays", () => expect(keptRow(["a", "b", "c"], ["c", "b"], "b")).toBe("b"));
  test("a gone row gives the row now at the same index", () =>
    expect(keptRow(["a", "b", "c"], ["a", "c"], "b")).toBe("c"));
  test("a gone last row gives the new last row", () => expect(keptRow(["a", "b", "c"], ["a", "b"], "c")).toBe("b"));
  test("an empty list gives Open next", () => expect(keptRow(["a"], [], "a")).toBeNull());
});
