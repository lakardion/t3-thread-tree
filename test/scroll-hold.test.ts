import { describe, expect, test } from "bun:test";

import { holdStep } from "../src/page/scroll-hold.ts";

const at = { top: 500, height: 1000, room: 0 };

describe("holdStep", () => {
  test("a clamp turns the lost height into room and holds the top", () => {
    expect(holdStep(at, 400, 900, 500, true)).toEqual({ top: 500, height: 1000, room: 100 });
  });

  test("a second shrink frame while held adds to the room", () => {
    const held = holdStep(at, 400, 900, 500, true);
    expect(holdStep(held, 450, 950, 500, true)).toEqual({ top: 500, height: 1000, room: 150 });
  });

  test("a shrink with no clamp leaves no room", () => {
    expect(holdStep({ top: 100, height: 1000, room: 0 }, 100, 900, 500, true)).toEqual({
      top: 100,
      height: 900,
      room: 0,
    });
  });

  test("the same shrink without a user toggle leaves no room", () => {
    expect(holdStep(at, 400, 900, 500, false).room).toBe(0);
  });

  test("a scroll up while the old top still fits leaves no room", () => {
    expect(holdStep(at, 300, 1000, 500, true).room).toBe(0);
  });

  test("a scroll up gives room back and keeps the scroll end reachable", () => {
    const next = holdStep({ top: 500, height: 1000, room: 100 }, 450, 1000, 500, true);
    expect(next.room).toBe(50);
    expect(450 + 500).toBeLessThanOrEqual(1000 - (100 - next.room));
  });

  test("a scroll up past the room gives all of it back", () => {
    expect(holdStep({ top: 500, height: 1000, room: 100 }, 300, 1000, 500, true).room).toBe(0);
  });

  test("our own restore at the end changes nothing", () => {
    const held = { top: 500, height: 1000, room: 100 };
    expect(holdStep(held, 500, 1000, 500, true)).toEqual(held);
  });

  test("a sub-pixel rounding of the scroll offset neither holds nor trims", () => {
    const held = { top: 672.5, height: 1573, room: 310 };
    const rounded = holdStep(held, 672, 1572, 900, true);
    expect(rounded.room).toBe(310);
    expect(holdStep(rounded, 672.5, 1573, 900, true).room).toBe(310);
  });

  test("a fractional clamp holds whole pixels", () => {
    expect(holdStep({ top: 500.5, height: 1000.5, room: 0 }, 400, 900, 500, true).room).toBe(101);
  });

  test("growth into room shrinks the room by the growth", () => {
    expect(holdStep({ top: 500, height: 1000, room: 100 }, 500, 1040, 500, true).room).toBe(60);
  });
});
