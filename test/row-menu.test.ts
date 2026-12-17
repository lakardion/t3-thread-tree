import { describe, expect, test } from "bun:test";

import {
  closeFocus,
  graphStop,
  openMenu,
  pinLabel,
  pinStop,
  registerGraph,
  registerMenu,
  registerPin,
  rowPin,
  rowStop,
  tabNext,
} from "../src/page/row-menu.ts";

describe("tabNext", () => {
  const list = ["a", "b", "c"];
  test("moves forward and back", () => {
    expect(tabNext(list, "a", false)).toBe("b");
    expect(tabNext(list, "c", true)).toBe("b");
  });
  test("returns undefined at both ends and for an unknown element", () => {
    expect(tabNext(list, "c", false)).toBeUndefined();
    expect(tabNext(list, "a", true)).toBeUndefined();
    expect(tabNext(list, "x", false)).toBeUndefined();
  });
});

describe("closeFocus", () => {
  test("Tab wins over the way the menu opened", () => {
    expect(closeFocus("key", "tab")).toBe("next");
    expect(closeFocus("trigger", "tab")).toBe("next");
    expect(closeFocus("key", "tab-back")).toBe("prev");
  });
  test("any other close returns to the trigger, or to the stop after m", () => {
    expect(closeFocus("trigger", "other")).toBe("trigger");
    expect(closeFocus("key", "other")).toBe("stop");
  });
  test("a press outside does not move focus back to the stop", () => {
    expect(closeFocus("key", "outside")).toBe("trigger");
  });
});

describe("menu registry", () => {
  test("opens a registered stop and forgets it after unregister", () => {
    let n = 0;
    const off = registerMenu("s1", () => n++);
    expect(openMenu("s1")).toBe(true);
    expect(n).toBe(1);
    off();
    expect(openMenu("s1")).toBe(false);
  });
  test("an unknown stop is not opened", () => {
    expect(openMenu("none")).toBe(false);
  });
  test("a stale unregister keeps a newer opener", () => {
    let n = 0;
    const stale = registerMenu("s2", () => {});
    const off = registerMenu("s2", () => n++);
    stale();
    expect(openMenu("s2")).toBe(true);
    expect(n).toBe(1);
    off();
  });
});

describe("rowPin", () => {
  test("top-level thread, run, Lineage header, project header and rail pin by id", () => {
    for (const kind of ["thread", "run", "lineage", "header", "rail"] as const)
      expect(rowPin(kind, "a")).toEqual({ id: "a" });
  });
  test("a Lineage root row pins the group", () => {
    expect(rowPin("lineage-root", "a")).toEqual({ id: "a", group: true });
  });
  test("nested rows, milestones and rails with no unit have no pin", () => {
    expect(rowPin("thread", "a", true)).toBeUndefined();
    expect(rowPin("run", "a", true)).toBeUndefined();
    expect(rowPin("lineage", "a", true)).toBeUndefined();
    expect(rowPin("milestone", "a")).toBeUndefined();
    expect(rowPin("rail", undefined)).toBeUndefined();
  });
});

describe("pin registry", () => {
  test("toggles a registered stop of any shape and forgets it after unregister", () => {
    let n = 0;
    const offs = ["t1", "g1", "rail:s1"].map((s) => registerPin(s, () => n++));
    for (const s of ["t1", "g1", "rail:s1"]) expect(pinStop(s)).toBe(true);
    expect(n).toBe(3);
    offs.forEach((off) => off());
    expect(pinStop("t1")).toBe(false);
  });
  test("an unknown stop has no pin", () => {
    expect(pinStop("none")).toBe(false);
  });
  test("a stale unregister keeps the newer toggle", () => {
    let n = 0;
    const old = registerPin("s2", () => {});
    registerPin("s2", () => n++);
    old();
    expect(pinStop("s2")).toBe(true);
    expect(n).toBe(1);
  });
});

describe("graph registry", () => {
  test("g on a head and on its fold stop opens the graph, and unregister forgets it", () => {
    let n = 0;
    const off = registerGraph("h1", () => n++);
    expect(graphStop(rowStop("h1"))).toBe(true);
    expect(graphStop(rowStop("fold:h1"))).toBe(true);
    expect(n).toBe(2);
    off();
    expect(graphStop("h1")).toBe(false);
    expect(n).toBe(2);
  });
  test("a head with no scope has no graph", () => {
    expect(graphStop("none")).toBe(false);
  });
  test("a stale unregister keeps the newer opener", () => {
    let n = 0;
    const old = registerGraph("h2", () => {});
    registerGraph("h2", () => n++);
    old();
    expect(graphStop("h2")).toBe(true);
    expect(n).toBe(1);
  });
});

describe("rowStop", () => {
  test("strips only the fold prefix", () => {
    expect(rowStop("fold:x")).toBe("x");
    expect(rowStop("rail:s")).toBe("rail:s");
    expect(rowStop("x")).toBe("x");
  });
});

describe("pinLabel", () => {
  test("names the four labels", () => {
    expect(pinLabel(false, false)).toBe("Pin");
    expect(pinLabel(true, false)).toBe("Unpin");
    expect(pinLabel(false, true)).toBe("Pin group");
    expect(pinLabel(true, true)).toBe("Unpin group");
  });
});
