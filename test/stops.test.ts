import { describe, expect, test } from "bun:test";

import { foldClicks, foldTarget, hoverTarget, nextStop, refocusIndex, stopsIn } from "../src/page/stops.ts";

type Fake = { id: string; skip?: boolean; hidden?: boolean };
const root = (els: Fake[]) =>
  ({
    querySelectorAll: () =>
      els.map((e) => ({ id: e.id, closest: () => (e.skip ? {} : null), checkVisibility: () => !e.hidden })),
  }) as unknown as ParentNode;

describe("stopsIn", () => {
  test("keeps the DOM order and drops inert, closing and hidden rows", () => {
    const stops = stopsIn(
      root([{ id: "a" }, { id: "inert", skip: true }, { id: "b" }, { id: "hid", hidden: true }, { id: "c" }]),
    );
    expect(stops.map((s) => (s as unknown as Fake).id)).toEqual(["a", "b", "c"]);
  });
});

describe("nextStop", () => {
  test("moves in the middle and stops at both ends", () => {
    expect(nextStop(3, 1, 1)).toBe(2);
    expect(nextStop(3, 1, -1)).toBe(0);
    expect(nextStop(3, 2, 1)).toBeNull();
    expect(nextStop(3, 0, -1)).toBeNull();
  });
});

describe("refocusIndex", () => {
  test("follows an id that moved", () => {
    expect(refocusIndex(["b", "c", "a"], { id: "a", index: 0 })).toBe(2);
  });
  test("picks the nearest of duplicate ids", () => {
    expect(refocusIndex(["a", "x", "x", "a"], { id: "a", index: 2 })).toBe(3);
  });
  test("falls back to the old index when the id left, clamped to the end", () => {
    expect(refocusIndex(["a", "b", "c"], { id: "gone", index: 1 })).toBe(1);
    expect(refocusIndex(["a", "b"], { id: "gone", index: 5 })).toBe(1);
  });
  test("is -1 with no stops", () => {
    expect(refocusIndex([], { id: "a", index: 0 })).toBe(-1);
  });
});

describe("stopsIn fold stops", () => {
  test("keeps a fold stop", () => {
    expect(stopsIn(root([{ id: "fold:a" }])).map((s) => (s as unknown as Fake).id)).toEqual(["fold:a"]);
  });
});

class FakeEl {
  constructor(
    public name: string,
    public fold = false,
    public row: { find: FakeEl | null } | null = null,
  ) {}
  hasAttribute = (a: string) => a === "data-fold" && this.fold;
  closest = () => (this.row ? { querySelector: () => this.row!.find } : null);
}
const asEl = (e: FakeEl) => e as unknown as HTMLElement;

describe("foldTarget", () => {
  test("a fold stop returns itself", () => {
    const f = new FakeEl("fold", true, { find: null });
    expect(foldTarget(asEl(f))).toBe(f as unknown as HTMLElement);
  });
  test("a title stop returns the fold of its row", () => {
    const fold = new FakeEl("fold", true);
    const title = new FakeEl("title", false, { find: fold });
    expect(foldTarget(asEl(title))).toBe(fold as unknown as HTMLElement);
  });
  test("a header trigger with no row returns itself", () => {
    const head = new FakeEl("head");
    expect(foldTarget(asEl(head))).toBe(head as unknown as HTMLElement);
  });
  test("a Lineage root title stop returns the group fold", () => {
    const group = new FakeEl("group fold", true);
    const title = new FakeEl("title", false, { find: group });
    expect(foldTarget(asEl(title))).toBe(group as unknown as HTMLElement);
  });
  test("a row without a fold returns null", () => {
    const title = new FakeEl("title", false, { find: null });
    expect(foldTarget(asEl(title))).toBeNull();
  });
});

describe("foldClicks", () => {
  test("o clicks open and closed, l only closed, h only open", () => {
    expect([foldClicks("toggle", true), foldClicks("toggle", false)]).toEqual([true, true]);
    expect([foldClicks("expand", false), foldClicks("expand", true)]).toEqual([true, false]);
    expect([foldClicks("collapse", true), foldClicks("collapse", false)]).toEqual([true, false]);
  });
});

describe("hoverTarget", () => {
  const make = () => {
    const marks: string[] = [];
    const h = hoverTarget<string>((el, on) => marks.push(`${on ? "+" : "-"}${el}`));
    return { h, marks };
  };
  test("a hover after focus gives the hovered row", () => {
    const { h, marks } = make();
    h.hover("b");
    expect(h.target("a", false)).toBe("b");
    expect(marks).toEqual(["+b"]);
  });
  test("a focus move after hover gives the focused stop", () => {
    const { h, marks } = make();
    h.hover("b");
    h.clear();
    expect(h.target("c", false)).toBe("c");
    expect(marks).toEqual(["+b", "-b"]);
  });
  test("focus in a field gives no hover target", () => {
    const { h } = make();
    h.hover("b");
    expect(h.target("input", true)).toBe("input");
  });
  test("a move to another row moves the mark", () => {
    const { h, marks } = make();
    h.hover("a");
    h.hover("a");
    h.hover("b");
    expect(marks).toEqual(["+a", "-a", "+b"]);
  });
});
