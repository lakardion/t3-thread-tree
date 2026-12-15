import { describe, expect, test } from "bun:test";

import { HOLD_MS, holdRule } from "../src/page/key-hints.ts";

const ev = (
  key: string,
  mods: Partial<Record<"repeat" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {},
) => ({
  key,
  repeat: false,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

/** A rule with a fake clock: `fire()` runs the pending timer. */
function setup(key: "Alt" | "Control") {
  const calls: boolean[] = [];
  let fn: (() => void) | undefined;
  let waits = 0;
  const rule = holdRule(
    key,
    (on) => calls.push(on),
    (f, ms) => {
      expect(ms).toBe(HOLD_MS);
      fn = f;
      waits++;
      return waits;
    },
    () => {
      fn = undefined;
    },
  );
  return { rule, calls, fire: () => fn?.(), waits: () => waits };
}

describe.each(["Alt", "Control"] as const)("hold rule, hold key %s", (key) => {
  const flag = key === "Alt" ? "altKey" : "ctrlKey";
  const otherFlag = key === "Alt" ? ("ctrlKey" as const) : ("altKey" as const);
  const other = key === "Alt" ? "Control" : "Alt";
  /** A real keydown of the hold key sets its own flag. */
  const hold = (mods: Parameters<typeof ev>[1] = {}) => ev(key, { [flag]: true, ...mods });
  test("a tap shows nothing", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.rule.up(hold());
    s.fire();
    expect(s.calls).toEqual([]);
  });
  test("a hold shows, and release hides", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.fire();
    expect(s.calls).toEqual([true]);
    s.rule.up(hold());
    expect(s.calls).toEqual([true, false]);
  });
  test("another key before the hold cancels it", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.rule.down(ev("a"));
    s.fire();
    expect(s.calls).toEqual([]);
  });
  test("another key after the hold hides", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.fire();
    s.rule.down(ev("a"));
    expect(s.calls).toEqual([true, false]);
  });
  test("the hold key with another modifier starts no hold", () => {
    for (const m of ["metaKey", otherFlag, "shiftKey"] as const) {
      const s = setup(key);
      s.rule.down(hold({ [m]: true }));
      s.fire();
      expect(s.waits()).toBe(0);
      expect(s.calls).toEqual([]);
    }
  });
  test("a repeated hold key keydown neither restarts the hold nor hides", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.rule.down(hold({ repeat: true }));
    expect(s.waits()).toBe(1);
    s.fire();
    s.rule.down(hold({ repeat: true }));
    expect(s.calls).toEqual([true]);
  });
  test("hide() cancels a pending hold and hides shown hints", () => {
    const s = setup(key);
    s.rule.down(hold());
    s.rule.hide();
    s.fire();
    expect(s.calls).toEqual([]);
    s.rule.down(hold());
    s.fire();
    s.rule.hide();
    expect(s.calls).toEqual([true, false]);
  });
  test("the other of Alt and Control starts no hold", () => {
    const s = setup(key);
    s.rule.down(ev(other, { [otherFlag]: true }));
    s.fire();
    expect(s.waits()).toBe(0);
    expect(s.calls).toEqual([]);
  });
});

describe("hold rule, Control", () => {
  test("Control, then c, before the hold shows nothing", () => {
    const s = setup("Control");
    s.rule.down(ev("Control", { ctrlKey: true }));
    s.rule.down(ev("c", { ctrlKey: true }));
    s.fire();
    expect(s.calls).toEqual([]);
  });
  test("Control, then AltGraph, before the hold shows nothing", () => {
    const s = setup("Control");
    s.rule.down(ev("Control", { ctrlKey: true }));
    s.rule.down(ev("AltGraph", { ctrlKey: true, altKey: true }));
    s.fire();
    expect(s.calls).toEqual([]);
  });
});
