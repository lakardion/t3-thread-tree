import { describe, expect, test } from "bun:test";

import { merge, step, type Entry, type PresenceState } from "../src/page/presence.tsx";

const id = (s: string) => s;
const shown = (...keys: string[]): Entry<string>[] => keys.map((key) => ({ key, item: key }));

describe("merge", () => {
  test("a new item is added with enter", () => {
    expect(merge(shown("a", "b"), ["a", "b", "c"], id, true)).toEqual([
      { key: "a", item: "a" },
      { key: "b", item: "b" },
      { key: "c", item: "c", phase: "enter" },
    ]);
  });

  test("a removed item keeps its slot with leave and its last data", () => {
    const out = merge(shown("a", "b", "c"), ["a", "c"], id, true);
    expect(out.map((e) => [e.key, e.phase])).toEqual([
      ["a", undefined],
      ["b", "leave"],
      ["c", undefined],
    ]);
    expect(out[1].item).toBe("b");
  });

  test("a removed first item stays first", () => {
    expect(merge(shown("a", "b"), ["b"], id, true).map((e) => e.key)).toEqual(["a", "b"]);
  });

  test("two removed neighbours stay in order", () => {
    expect(merge(shown("a", "b", "c", "d"), ["a", "d"], id, true).map((e) => e.key)).toEqual(["a", "b", "c", "d"]);
  });

  test("an item that returns during its leave becomes enter", () => {
    const leaving = merge(shown("a", "b"), ["a"], id, true);
    const back = merge(leaving, ["a", "b"], id, true);
    expect(back.map((e) => [e.key, e.phase])).toEqual([
      ["a", undefined],
      ["b", "enter"],
    ]);
  });

  test("without animate, a removed item drops and no entry has a phase", () => {
    const out = merge(shown("a", "b"), ["b", "c"], id, false);
    expect(out.map((e) => [e.key, e.phase])).toEqual([
      ["b", undefined],
      ["c", undefined],
    ]);
  });

  test("a reorder keeps the current order", () => {
    expect(merge(shown("a", "b", "c"), ["c", "a", "b"], id, true).map((e) => e.key)).toEqual(["c", "a", "b"]);
  });
});

describe("step", () => {
  const start = (quiet: string, ...keys: string[]): PresenceState<string> => ({
    keys: keys.join("\n"),
    quiet,
    shown: shown(...keys),
  });
  const on = () => true;

  test("a row change with the same quiet key animates", () => {
    const next = step(start("a", "x", "y"), ["y", "z"], id, "a", on);
    expect(next.shown.map((e) => [e.key, e.phase])).toEqual([
      ["x", "leave"],
      ["y", undefined],
      ["z", "enter"],
    ]);
  });

  test("a row change with a new quiet key shows at once", () => {
    const next = step(start("a", "x", "y"), ["y", "z"], id, "b", on);
    expect(next.shown.map((e) => [e.key, e.phase])).toEqual([
      ["y", undefined],
      ["z", undefined],
    ]);
    expect(next.quiet).toBe("b");
  });

  test("a new quiet key alone keeps the rows and stores the key", () => {
    const s = start("a", "x");
    const next = step(s, ["x"], id, "b", on);
    expect(next.shown).toBe(s.shown);
    expect(step(next, ["x", "z"], id, "b", on).shown.at(-1)?.phase).toBe("enter");
  });

  test("no change returns the same state", () => {
    const s = start("a", "x");
    expect(step(s, ["x"], id, "a", on)).toBe(s);
  });

  test("without motion a row change shows at once", () => {
    expect(step(start("a", "x"), ["z"], id, "a", () => false).shown).toEqual([{ key: "z", item: "z" }]);
  });
});
