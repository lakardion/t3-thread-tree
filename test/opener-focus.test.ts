import { describe, expect, test } from "bun:test";

import { closeTarget } from "../src/page/opener-focus.ts";

const stops = ["a", "b", "c"];

describe("closeTarget", () => {
  test("an opener that can take focus gets it", () => {
    expect(closeTarget({ focusable: true, stop: { id: "a", index: 0, own: true } }, stops, 1)).toBe("opener");
  });

  test("an opener that rendered again is found by its stop id", () => {
    expect(closeTarget({ focusable: false, stop: { id: "c", index: 0, own: true } }, stops, 1)).toBe(2);
    expect(closeTarget({ focusable: false, stop: { id: "b", index: 0, own: false } }, stops, 1)).toBe(1);
  });

  test("a stop opener that left gets the stop at its old index, or the last stop", () => {
    expect(closeTarget({ focusable: false, stop: { id: "x", index: 1, own: true } }, stops, 1)).toBe(1);
    expect(closeTarget({ focusable: false, stop: { id: "x", index: 7, own: true } }, stops, 1)).toBe(2);
  });

  test("another opener that left gets the first stop in the list view, else the first stop", () => {
    expect(closeTarget({ focusable: false, stop: { id: "x", index: 2, own: false } }, stops, 1)).toBe(1);
    expect(closeTarget({ focusable: false, stop: null }, stops, -1)).toBe(0);
  });

  test("with no stop, nothing gets focus", () => {
    expect(closeTarget({ focusable: false, stop: { id: "x", index: 1, own: true } }, [], -1)).toBeNull();
    expect(closeTarget({ focusable: false, stop: null }, [], -1)).toBeNull();
  });
});
