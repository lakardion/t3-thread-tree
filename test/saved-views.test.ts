import { describe, expect, test } from "bun:test";

import { ALL, resolveView } from "../src/page/active-view.ts";
import { setCondition } from "../src/page/filter.ts";
import {
  addView,
  nameError,
  removeView,
  renameView,
  restoreView,
  saveView,
  shownView,
} from "../src/page/saved-views.ts";
import { BUILT_IN_VIEWS, type Condition, type SavedView } from "../src/shared/views.ts";

const view = (id: string, name = id): SavedView => ({ id, name, conditions: [] });
const [a, b, c] = [view("a"), view("b"), view("c")];
const all = [...BUILT_IN_VIEWS, a, b];

describe("shownView", () => {
  test("a built-in id stays while the list loads", () => {
    const pref = { id: "needs", tweaks: [] };
    expect(shownView(pref, null)).toEqual({ pref, pending: false });
  });
  test("a saved id while the list loads is pending and shows All", () => {
    expect(shownView({ id: "a", tweaks: [] }, null)).toEqual({ pref: ALL, pending: true });
  });
  test("a known saved id stays after the load", () => {
    const pref = { id: "a", tweaks: [] };
    expect(shownView(pref, [a])).toEqual({ pref, pending: false });
  });
  test("an unknown id becomes All after the load", () => {
    expect(shownView({ id: "gone", tweaks: [] }, [a])).toEqual({ pref: ALL, pending: false });
  });
});

describe("nameError", () => {
  test("trims, then asks for a name", () => {
    expect(nameError("  ", all)).toBe("Name required");
    expect(nameError(" ok ", all)).toBeNull();
  });
  test("limits the name to 40 code points", () => {
    expect(nameError("😀".repeat(40), all)).toBeNull();
    expect(nameError("😀".repeat(41), all)).toBe("At most 40 characters");
  });
  test("a name clash ignores case and includes the built-in views", () => {
    expect(nameError("B", all)).toBe("A view has this name");
    expect(nameError("all", all)).toBe("A view has this name");
    expect(nameError("needs YOU", all)).toBe("A view has this name");
  });
  test("a view keeps its own name when renamed", () => {
    expect(nameError("a", all, "a")).toBeNull();
    expect(nameError("b", all, "a")).toBe("A view has this name");
  });
});

describe("view list", () => {
  test("addView appends the trimmed name and returns the new id", () => {
    const r = addView([a], " New ", []);
    expect(r.views.map((x) => x.name)).toEqual(["a", "New"]);
    expect(r.views[1].id).toBe(r.id);
  });
  test("renameView trims and changes only that view", () => {
    expect(renameView([a, b], "b", " B2 ")).toEqual([a, { ...b, name: "B2" }]);
  });
  test("saveView replaces the conditions of that view only", () => {
    const cs: Condition[] = [{ facet: "pr", op: "is", values: ["open"] }];
    expect(saveView([a, b], "a", cs)).toEqual([{ ...a, conditions: cs }, b]);
  });
  test("saving a tweaked view gives one condition for each facet", () => {
    const own = { ...a, conditions: [{ facet: "pr", op: "is", values: ["open"] } satisfies Condition] };
    const pref = setCondition({ id: "a", tweaks: [] }, own, "pr", { facet: "pr", op: "is", values: ["draft"] }, []);
    const next = setCondition(pref, own, "checks", { facet: "checks", op: "is", values: ["failing"] }, []);
    const { conditions } = resolveView(next, [own]);
    expect(saveView([own], "a", conditions)[0].conditions.map((x) => x.facet)).toEqual(["pr", "checks"]);
  });
  test("restoreView puts a removed view back at its index", () => {
    for (const id of ["a", "b", "c"]) {
      const list = [a, b, c];
      const { views, removed } = removeView(list, id);
      expect(views).toHaveLength(2);
      expect(restoreView(views, removed)).toEqual(list);
    }
  });
  test("restoreView clamps the index to the end", () => {
    expect(restoreView([a], { view: c, index: 5 })).toEqual([a, c]);
  });
});
