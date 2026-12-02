import { describe, expect, test } from "bun:test";

import {
  activeView,
  migrateDisplay,
  migrateView,
  resolveView,
  SECTIONS_KEY,
  VIEW_KEY,
} from "../src/page/active-view.ts";
import { BUILT_IN_VIEWS, type Condition } from "../src/shared/views.ts";

const store = (init: Record<string, string>) => {
  const data = new Map(Object.entries(init));
  return {
    data,
    load: (k: string) => data.get(k) ?? null,
    save: (k: string, v: string) => void data.set(k, v),
    forget: (k: string) => void data.delete(k),
  };
};

describe("migrateView", () => {
  test("filter needs gives the Needs you view, and any other value or none gives All", () => {
    for (const [filter, id] of [
      ["needs", "needs"],
      ["all", "all"],
      ["x", "all"],
      [undefined, "all"],
    ] as const) {
      const s = store(filter ? { "thread-tree:filter": filter } : {});
      migrateView(s);
      expect(JSON.parse(s.data.get(VIEW_KEY)!)).toEqual({ id, tweaks: [] });
    }
  });

  test("removes the old keys", () => {
    const s = store({ "thread-tree:filter": "needs", "thread-tree:snoozed": "0" });
    migrateView(s);
    expect([...s.data.keys()]).toEqual([VIEW_KEY]);
  });

  test("keeps an existing view and still removes the old keys", () => {
    const view = JSON.stringify({ id: "all", tweaks: [] });
    const s = store({ [VIEW_KEY]: view, "thread-tree:filter": "needs", "thread-tree:snoozed": "1" });
    migrateView(s);
    expect([...s.data]).toEqual([[VIEW_KEY, view]]);
  });
});

describe("migrateDisplay", () => {
  test("removes the old layout, group and tree-group keys", () => {
    const s = store({
      "thread-tree:layout": "flat",
      "thread-tree:group": "status",
      "thread-tree:tree-group": "linear",
    });
    migrateDisplay(s);
    expect([...s.data.keys()]).toEqual([]);
  });

  test("rewrites the closed section ids", () => {
    const s = store({
      [SECTIONS_KEY]: JSON.stringify([
        "idle",
        "done",
        "needs-input",
        "status:working",
        "checks:failing",
        "lm:x",
        "t:k1",
      ]),
    });
    migrateDisplay(s);
    expect(JSON.parse(s.data.get(SECTIONS_KEY)!)).toEqual([
      "status:idle",
      "status:snoozed",
      "status:done",
      "status:needs-input",
      "status:working",
      "checks:failing",
    ]);
  });

  test("writes nothing without a stored list, and leaves bad JSON and a changed-free list alone", () => {
    const none = store({});
    migrateDisplay(none);
    expect(none.data.has(SECTIONS_KEY)).toBe(false);
    const bad = store({ [SECTIONS_KEY]: "{" });
    migrateDisplay(bad);
    expect(bad.data.get(SECTIONS_KEY)).toBe("{");
    const kept = JSON.stringify(["status:idle"]);
    const same = store({ [SECTIONS_KEY]: kept });
    let writes = 0;
    migrateDisplay({ ...same, save: () => void writes++ });
    expect(writes).toBe(0);
  });
});

describe("activeView", () => {
  test("reads a stored view, and bad or missing data as All", () => {
    const all = { id: "all", tweaks: [] };
    expect(activeView().parse(null)).toEqual(all);
    expect(activeView().parse("{")).toEqual(all);
    expect(activeView().parse('{"id":1}')).toEqual(all);
    expect(activeView().parse('{"id":"needs","tweaks":[]}')).toEqual({ id: "needs", tweaks: [] });
  });

  test("a bad tweak reads the whole value as All", () => {
    expect(activeView().parse('{"id":"needs","tweaks":[{"facet":"nope","condition":null}]}')).toEqual({
      id: "all",
      tweaks: [],
    });
  });

  test("format round-trips", () => {
    const a = { id: "needs", tweaks: [{ facet: "pr" as const, condition: null }] };
    expect(activeView().parse(activeView().format(a))).toEqual(a);
  });
});

describe("resolveView", () => {
  const [all, needs] = BUILT_IN_VIEWS;
  const c = (facet: Condition["facet"], ...values: string[]): Condition => ({ facet, op: "is", values });

  test("an unknown id opens All", () => {
    expect(resolveView({ id: "gone", tweaks: [] }, BUILT_IN_VIEWS)).toEqual({ view: all, conditions: all.conditions });
  });

  test("with no tweak the conditions are the saved ones", () => {
    expect(resolveView({ id: "needs", tweaks: [] }, BUILT_IN_VIEWS)).toEqual({
      view: needs,
      conditions: needs.conditions,
    });
  });

  test("a tweak replaces, adds or removes the condition of its facet", () => {
    const tweaks = [
      { facet: "status" as const, condition: null },
      { facet: "pr" as const, condition: c("pr", "open") },
      { facet: "pr" as const, condition: c("pr", "draft") },
    ];
    expect(resolveView({ id: "needs", tweaks }, BUILT_IN_VIEWS).conditions).toEqual([c("pr", "draft")]);
    const swap = [{ facet: "status" as const, condition: c("status", "done") }];
    expect(resolveView({ id: "needs", tweaks: swap }, BUILT_IN_VIEWS).conditions).toEqual([c("status", "done")]);
  });
});
