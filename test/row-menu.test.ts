import { describe, expect, test } from "bun:test";

import { closeFocus, openMenu, registerMenu, tabNext } from "../src/page/row-menu.ts";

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
