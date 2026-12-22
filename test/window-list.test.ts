import { describe, expect, test } from "bun:test";

import { follow, frozen, offsets, place, range, reach, runs, segments } from "../src/page/window-list.ts";

const keys = (n: number) => Array.from({ length: n }, (_, i) => `k${i}`);
const heights = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe("offsets", () => {
  test("is empty for no keys but still has the total", () => {
    expect(offsets([], new Map())).toEqual([0]);
  });
  test("uses 36 px for every key when none is measured", () => {
    expect(offsets(keys(3), new Map())).toEqual([0, 36, 72, 108]);
  });
  test("uses the mean of the measured heights for a key with no height", () => {
    expect(offsets(keys(4), heights({ k0: 20, k1: 40 }))).toEqual([0, 20, 60, 90, 120]);
  });
  test("ignores the heights of keys that are gone from the mean", () => {
    expect(offsets(keys(2), heights({ k0: 10, gone: 1000 }))).toEqual([0, 10, 20]);
  });
  test("mixes measured and estimated heights", () => {
    expect(offsets(keys(3), heights({ k1: 50 }))).toEqual([0, 50, 100, 150]);
  });
});

describe("range", () => {
  const offs = [0, 10, 20, 30, 40, 50];
  test("is the items that overlap the viewport", () => {
    expect(range(offs, 12, 33)).toEqual([1, 3]);
    expect(range(offs, 10, 10)).toEqual([1, 1]);
  });
  test("clamps a viewport above the list to the first item", () => {
    expect(range(offs, -100, -50)).toEqual([0, 0]);
    expect(range(offs, -100, 5)).toEqual([0, 0]);
  });
  test("clamps a viewport past the list to the last item", () => {
    expect(range(offs, 500, 600)).toEqual([4, 4]);
    expect(range(offs, 45, 600)).toEqual([4, 4]);
  });
  test("is empty for an empty list", () => {
    expect(range([0], 0, 100)).toEqual([0, -1]);
  });
});

describe("runs", () => {
  test("merges neighbours into runs", () => {
    expect(runs([1, 2, 3, 7, 9, 10])).toEqual([
      [1, 3],
      [7, 7],
      [9, 10],
    ]);
    expect(runs([])).toEqual([]);
  });
});

describe("segments", () => {
  test("is the range alone with no kept index", () => {
    expect(segments([3, 5], [], 20)).toEqual([[3, 5]]);
  });
  test("adds a kept index inside the range with no change", () => {
    expect(segments([3, 8], [5], 20)).toEqual([[3, 8]]);
  });
  test("adds a kept index before the range with its neighbours", () => {
    expect(segments([10, 12], [2], 20)).toEqual([
      [1, 3],
      [10, 12],
    ]);
  });
  test("adds a kept index after the range with its neighbours", () => {
    expect(segments([3, 5], [15], 20)).toEqual([
      [3, 5],
      [14, 16],
    ]);
  });
  test("clamps the neighbours at both ends", () => {
    expect(segments([5, 6], [0, 19], 20)).toEqual([
      [0, 1],
      [5, 6],
      [18, 19],
    ]);
  });
  test("merges runs that touch", () => {
    expect(segments([3, 5], [7], 20)).toEqual([[3, 8]]);
    expect(segments([3, 5], [8], 20)).toEqual([
      [3, 5],
      [7, 9],
    ]);
  });
  test("is empty for an empty list", () => {
    expect(segments([0, -1], [], 0)).toEqual([]);
  });
});

describe("frozen", () => {
  test("gives the same keys when an item before the range is removed", () => {
    const before = keys(10);
    const shown = ["k4", "k5", "k6"];
    const after = before.filter((k) => k !== "k1");
    expect(frozen(before, shown).map((i) => before[i])).toEqual(shown);
    expect(frozen(after, shown).map((i) => after[i])).toEqual(shown);
  });
  test("drops a frozen key that left", () => {
    expect(
      frozen(
        keys(10).filter((k) => k !== "k5"),
        ["k4", "k5", "k6"],
      ),
    ).toEqual([4, 5]);
  });
  test("does not add a new key between two frozen keys", () => {
    const now = ["k4", "new", "k5"];
    expect(frozen(now, ["k4", "k5"]).map((i) => now[i])).toEqual(["k4", "k5"]);
  });
  test("returns a frozen key that moved in ascending index order", () => {
    const now = ["k6", "k4", "k5"];
    expect(frozen(now, ["k4", "k5", "k6"])).toEqual([0, 1, 2]);
  });
  test("is empty for an empty list", () => {
    expect(frozen([], ["k1"])).toEqual([]);
  });
});

describe("place", () => {
  const offs = [0, 10, 20, 30, 40, 50];
  const all = keys(5);
  test("puts the space before the first run, between runs and after the last run", () => {
    const out = place(all, offs, [
      [1, 1],
      [3, 3],
    ]);
    expect(out.render).toEqual([
      { index: 1, key: "k1" },
      { index: 3, key: "k3" },
    ]);
    expect(out.gaps).toEqual([10, 10, 10]);
  });
  test("has no space inside a run", () => {
    expect(place(all, offs, [[0, 2]]).gaps).toEqual([0, 0, 0, 20]);
  });
  test("has one space for an empty list", () => {
    expect(place([], [0], [])).toEqual({ render: [], gaps: [0] });
  });
});

describe("reach", () => {
  test("keeps the viewport between the spacers around a run", () => {
    expect(reach(1000, 3000, 800)).toEqual([1000, 2200]);
  });
  test("has no limit on a side with no spacer", () => {
    expect(reach(null, 3000, 800)).toEqual([-Infinity, 2200]);
    expect(reach(1000, null, 800)).toEqual([1000, Infinity]);
  });
  test("pins a run that is shorter than the viewport to its top", () => {
    expect(reach(1000, 1500, 800)).toEqual([1000, 1000]);
  });
});

describe("follow", () => {
  const offs = offsets(keys(40), new Map());
  test("keeps the held span for a move of less than 32 px", () => {
    expect(follow([100, 500], [131, 469], offs, [], 40).span).toEqual([100, 500]);
  });
  test("gives the seen span for a move of 32 px on one side", () => {
    expect(follow([100, 500], [132, 500], offs, [], 40).span).toEqual([132, 500]);
    expect(follow([100, 500], [100, 468], offs, [], 40).span).toEqual([100, 468]);
  });
  test("settles when an unmount moves the seen top by 3 px across an item edge", () => {
    /** Item 11 starts at 396. The seen top is 398 while item 10 is mounted, and 395 while it is not. */
    let held: [number, number] = [398, 698];
    let list = follow(held, held, offs, [], 40).list;
    const lists: string[] = [];
    for (let round = 0; round < 10; round++) {
      const top = list[0][0] === 10 ? 398 : 395;
      ({ span: held, list } = follow(held, [top, top + 300], offs, [], 40));
      lists.push(JSON.stringify(list));
    }
    expect(lists[9]).toBe(lists[8]);
  });
});
