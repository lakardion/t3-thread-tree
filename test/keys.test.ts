import { describe, expect, test } from "bun:test";

import {
  findEnter,
  graphKey,
  keyPlace,
  pageKey,
  type GraphKeyContext,
  type KeyContext,
  type KeyEvent,
} from "../src/page/keys.ts";

const ev = (key: string, mods: Partial<KeyEvent> = {}): KeyEvent => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  defaultPrevented: false,
  ...mods,
});
const ctx = (c: Partial<KeyContext> = {}): KeyContext => ({
  mac: true,
  field: false,
  panel: false,
  overlay: null,
  stop: null,
  toast: false,
  modified: false,
  ...c,
});

describe("pin key", () => {
  test("p pins a thread or header stop, and does nothing with no stop", () => {
    expect(pageKey(ev("p"), ctx({ stop: "thread" }))).toBe("pin");
    expect(pageKey(ev("p"), ctx({ stop: "header" }))).toBe("pin");
    expect(pageKey(ev("p"), ctx())).toBeNull();
    expect(pageKey(ev("p", { repeat: true }), ctx({ stop: "thread" }))).toBeNull();
  });
});

describe("graph key", () => {
  test("g acts on a thread or header stop, and does nothing elsewhere", () => {
    expect(pageKey(ev("g"), ctx({ stop: "thread" }))).toBe("graph");
    expect(pageKey(ev("g"), ctx({ stop: "header" }))).toBe("graph");
    expect(pageKey(ev("g"), ctx())).toBeNull();
    expect(pageKey(ev("g"), ctx({ stop: "thread", field: true }))).toBeNull();
    expect(pageKey(ev("g"), ctx({ stop: "thread", overlay: "dialog" }))).toBeNull();
    expect(pageKey(ev("g", { metaKey: true }), ctx({ stop: "thread" }))).toBeNull();
  });
});

describe("graph at all key", () => {
  test("G opens with or without a stop", () => {
    expect(pageKey(ev("G", { shiftKey: true }), ctx())).toBe("graphAll");
    expect(pageKey(ev("g", { shiftKey: true }), ctx({ stop: "thread" }))).toBe("graphAll");
  });
  test("Caps Lock G with no Shift does nothing", () => {
    expect(pageKey(ev("G"), ctx())).toBeNull();
    expect(pageKey(ev("G"), ctx({ stop: "thread" }))).toBeNull();
  });
  test("does nothing with another modifier, in a field, with an overlay, the panel or on repeat", () => {
    expect(pageKey(ev("G", { shiftKey: true, metaKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true, altKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true }), ctx({ field: true }))).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true }), ctx({ overlay: "dialog" }))).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true }), ctx({ panel: true }))).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true, repeat: true }), ctx())).toBeNull();
    expect(pageKey(ev("G", { shiftKey: true, defaultPrevented: true }), ctx())).toBeNull();
  });
});

describe("plain keys", () => {
  test("n acts on a free page", () => {
    expect(pageKey(ev("n"), ctx())).toBe("next");
  });
  test("t opens Triage", () => {
    expect(pageKey(ev("t"), ctx())).toBe("triage");
    expect(pageKey(ev("t"), ctx({ stop: "thread" }))).toBe("triage");
    expect(pageKey(ev("t", { repeat: true }), ctx())).toBeNull();
  });
  test("0 and other keys do nothing", () => {
    expect(pageKey(ev("0"), ctx())).toBeNull();
    expect(pageKey(ev("/"), ctx())).toBeNull();
  });
  test("do nothing in a field, with the panel open, or with an overlay", () => {
    for (const c of [
      ctx({ field: true }),
      ctx({ panel: true }),
      ctx({ overlay: "dialog" }),
      ctx({ overlay: "menu" }),
      ctx({ overlay: "find" }),
    ]) {
      for (const k of ["n", "t", "v", "[", "]", "1", "f"]) expect(pageKey(ev(k), c)).toBeNull();
      expect(pageKey(ev("D", { shiftKey: true }), c)).toBeNull();
    }
  });
  test("do nothing with a modifier, on repeat, or when handled", () => {
    for (const m of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }]) {
      expect(pageKey(ev("n", m), ctx())).toBeNull();
      expect(pageKey(ev("t", m), ctx())).toBeNull();
    }
    expect(pageKey(ev("n", { repeat: true }), ctx())).toBeNull();
    expect(pageKey(ev("o", { repeat: true }), ctx({ stop: "thread" }))).toBeNull();
    expect(pageKey(ev("n", { defaultPrevented: true }), ctx())).toBeNull();
  });
});

describe("view keys", () => {
  test("v, [, ], 1 to 9 and f act with or without a stop", () => {
    for (const c of [ctx(), ctx({ stop: "thread" }), ctx({ stop: "header" })]) {
      expect(pageKey(ev("v"), c)).toBe("views");
      expect(pageKey(ev("["), c)).toBe("prevView");
      expect(pageKey(ev("]"), c)).toBe("nextView");
      expect(pageKey(ev("f"), c)).toBe("filter");
      for (const d of "123456789") expect(pageKey(ev(d), c)).toBe("pickView");
    }
  });
  test("0 does nothing", () => {
    expect(pageKey(ev("0"), ctx())).toBeNull();
  });
  test("do nothing with a modifier, on repeat or when handled", () => {
    for (const k of ["v", "[", "]", "f", "1", "9"]) {
      for (const m of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }])
        expect(pageKey(ev(k, m), ctx())).toBeNull();
      expect(pageKey(ev(k, { repeat: true }), ctx())).toBeNull();
      expect(pageKey(ev(k, { defaultPrevented: true }), ctx())).toBeNull();
    }
  });
  test("D takes Shift and no other modifier", () => {
    expect(pageKey(ev("D", { shiftKey: true }), ctx())).toBe("display");
    expect(pageKey(ev("D", { shiftKey: true }), ctx({ stop: "thread" }))).toBe("display");
    expect(pageKey(ev("D"), ctx())).toBeNull();
    expect(pageKey(ev("d", { shiftKey: true, metaKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("D", { shiftKey: true, altKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("D", { shiftKey: true, repeat: true }), ctx())).toBeNull();
    expect(pageKey(ev("D", { shiftKey: true }), ctx({ field: true }))).toBeNull();
    expect(pageKey(ev("D", { shiftKey: true }), ctx({ panel: true }))).toBeNull();
  });
});

describe("save keys", () => {
  const m = ctx({ modified: true });
  test("Cmd+S saves and Cmd+Shift+S saves as new, only with a modified view", () => {
    expect(pageKey(ev("s", { metaKey: true }), m)).toBe("save");
    expect(pageKey(ev("S", { metaKey: true }), m)).toBe("save");
    expect(pageKey(ev("s", { metaKey: true, shiftKey: true }), m)).toBe("saveAs");
    expect(pageKey(ev("S", { metaKey: true, shiftKey: true }), m)).toBe("saveAs");
    expect(pageKey(ev("s", { metaKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("s", { metaKey: true, shiftKey: true }), ctx())).toBeNull();
  });
  test("work with a stop", () => {
    expect(pageKey(ev("s", { metaKey: true }), ctx({ modified: true, stop: "thread" }))).toBe("save");
  });
  test("Ctrl on other platforms, and the wrong modifier does nothing", () => {
    const o = ctx({ modified: true, mac: false });
    expect(pageKey(ev("s", { ctrlKey: true }), o)).toBe("save");
    expect(pageKey(ev("s", { ctrlKey: true, shiftKey: true }), o)).toBe("saveAs");
    expect(pageKey(ev("s", { metaKey: true }), o)).toBeNull();
    expect(pageKey(ev("s", { ctrlKey: true }), m)).toBeNull();
    expect(pageKey(ev("s", { metaKey: true, altKey: true }), m)).toBeNull();
  });
  test("do nothing in a field, with an overlay or the panel, or when handled", () => {
    for (const c of [
      ctx({ modified: true, field: true }),
      ctx({ modified: true, overlay: "dialog" }),
      ctx({ modified: true, overlay: "menu" }),
      ctx({ modified: true, panel: true }),
    ]) {
      expect(pageKey(ev("s", { metaKey: true }), c)).toBeNull();
      expect(pageKey(ev("s", { metaKey: true, shiftKey: true }), c)).toBeNull();
    }
    expect(pageKey(ev("s", { metaKey: true, defaultPrevented: true }), m)).toBeNull();
  });
});

describe("Find key", () => {
  test("Cmd+K on mac and Ctrl+K elsewhere open Find", () => {
    expect(pageKey(ev("k", { metaKey: true }), ctx())).toBe("find");
    expect(pageKey(ev("K", { metaKey: true }), ctx())).toBe("find");
    expect(pageKey(ev("k", { ctrlKey: true }), ctx({ mac: false }))).toBe("find");
  });
  test("works in a field, with the panel open, and with Find open", () => {
    expect(pageKey(ev("k", { metaKey: true }), ctx({ field: true }))).toBe("find");
    expect(pageKey(ev("k", { metaKey: true }), ctx({ panel: true }))).toBe("find");
    expect(pageKey(ev("k", { metaKey: true }), ctx({ field: true, overlay: "find" }))).toBe("find");
  });
  test("does nothing in another dialog or a menu", () => {
    expect(pageKey(ev("k", { metaKey: true }), ctx({ overlay: "dialog" }))).toBeNull();
    expect(pageKey(ev("k", { metaKey: true }), ctx({ overlay: "menu" }))).toBeNull();
    expect(pageKey(ev("k", { metaKey: true }), ctx({ overlay: "graph" }))).toBeNull();
    expect(pageKey(ev("k", { metaKey: true }), ctx({ overlay: "keys" }))).toBeNull();
  });
  test("ignores the other platform key and extra modifiers", () => {
    expect(pageKey(ev("k", { ctrlKey: true }), ctx())).toBeNull();
    expect(pageKey(ev("k", { metaKey: true }), ctx({ mac: false }))).toBeNull();
    expect(pageKey(ev("k", { metaKey: true, shiftKey: true }), ctx())).toBeNull();
  });
});

describe("row keys", () => {
  test("j and k move anywhere on a free page, also on repeat", () => {
    expect(pageKey(ev("j"), ctx())).toBe("down");
    expect(pageKey(ev("k"), ctx())).toBe("up");
    expect(pageKey(ev("j", { repeat: true }), ctx({ stop: "header" }))).toBe("down");
    expect(pageKey(ev("k", { repeat: true }), ctx())).toBe("up");
  });
  test("arrows move only from a stop, also on repeat", () => {
    expect(pageKey(ev("ArrowDown"), ctx())).toBeNull();
    expect(pageKey(ev("ArrowUp"), ctx())).toBeNull();
    expect(pageKey(ev("ArrowDown"), ctx({ stop: "header" }))).toBe("down");
    expect(pageKey(ev("ArrowUp", { repeat: true }), ctx({ stop: "thread" }))).toBe("up");
  });
  test("o, l and h act on any stop", () => {
    for (const stop of ["thread", "header"] as const) {
      expect(pageKey(ev("o"), ctx({ stop }))).toBe("toggle");
      expect(pageKey(ev("l"), ctx({ stop }))).toBe("expand");
      expect(pageKey(ev("h"), ctx({ stop }))).toBe("collapse");
    }
    for (const k of ["o", "l", "h"]) expect(pageKey(ev(k), ctx())).toBeNull();
  });
  test("s acts only on a thread stop", () => {
    expect(pageKey(ev("s"), ctx({ stop: "thread" }))).toBe("send");
    expect(pageKey(ev("s"), ctx({ stop: "header" }))).toBeNull();
    expect(pageKey(ev("s"), ctx())).toBeNull();
  });
  test("do nothing in a field, with the panel or an overlay, or with a modifier", () => {
    for (const c of [
      ctx({ stop: "thread", field: true }),
      ctx({ stop: "thread", panel: true }),
      ctx({ stop: "thread", overlay: "dialog" }),
      ctx({ stop: "thread", overlay: "menu" }),
      ctx({ stop: "thread", overlay: "find" }),
    ]) {
      for (const k of ["j", "k", "ArrowDown", "ArrowUp", "o", "l", "h", "s"]) expect(pageKey(ev(k), c)).toBeNull();
    }
    for (const k of ["j", "ArrowDown", "o", "s"]) {
      for (const m of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }]) {
        expect(pageKey(ev(k, m), ctx({ stop: "thread" }))).toBeNull();
      }
    }
  });
});

describe("PR graph keys", () => {
  const gctx = (c: Partial<GraphKeyContext> = {}): GraphKeyContext => ({ field: false, menu: false, card: true, ...c });
  test("each key gives its action on a card", () => {
    expect(graphKey(ev("j"), gctx())).toBe("next");
    expect(graphKey(ev("ArrowDown"), gctx())).toBe("next");
    expect(graphKey(ev("k"), gctx())).toBe("prev");
    expect(graphKey(ev("ArrowUp"), gctx())).toBe("prev");
    expect(graphKey(ev("h"), gctx())).toBe("base");
    expect(graphKey(ev("ArrowLeft"), gctx())).toBe("base");
    expect(graphKey(ev("l"), gctx())).toBe("child");
    expect(graphKey(ev("ArrowRight"), gctx())).toBe("child");
    expect(graphKey(ev("Enter"), gctx())).toBe("open");
    expect(graphKey(ev("p"), gctx())).toBe("pr");
    expect(graphKey(ev("a"), gctx())).toBe("nextAnomaly");
    expect(graphKey(ev("A", { shiftKey: true }), gctx())).toBe("prevAnomaly");
    expect(graphKey(ev("s"), gctx())).toBe("scope");
    expect(graphKey(ev("r"), gctx())).toBe("refresh");
    expect(graphKey(ev("x"), gctx())).toBeNull();
  });
  test("with no card in focus, j, k, a, A, s and r act and the others do nothing", () => {
    const c = gctx({ card: false });
    expect(graphKey(ev("j"), c)).toBe("next");
    expect(graphKey(ev("k"), c)).toBe("prev");
    expect(graphKey(ev("a"), c)).toBe("nextAnomaly");
    expect(graphKey(ev("A", { shiftKey: true }), c)).toBe("prevAnomaly");
    expect(graphKey(ev("s"), c)).toBe("scope");
    expect(graphKey(ev("r"), c)).toBe("refresh");
    for (const k of ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "h", "l", "Enter", "p"])
      expect(graphKey(ev(k), c)).toBeNull();
  });
  test("a modifier cancels a key, and only Shift+A moves back", () => {
    for (const m of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }])
      for (const k of ["j", "ArrowDown", "h", "Enter", "p", "s", "r"]) expect(graphKey(ev(k, m), gctx())).toBeNull();
    for (const m of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }])
      expect(graphKey(ev("a", m), gctx())).toBeNull();
    expect(graphKey(ev("A", { shiftKey: true, metaKey: true }), gctx())).toBeNull();
    expect(graphKey(ev("A"), gctx())).toBeNull();
  });
  test("only the moves repeat", () => {
    for (const k of ["j", "k", "h", "l", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"])
      expect(graphKey(ev(k, { repeat: true }), gctx())).not.toBeNull();
    for (const k of ["Enter", "p", "a", "s", "r"]) expect(graphKey(ev(k, { repeat: true }), gctx())).toBeNull();
    expect(graphKey(ev("A", { shiftKey: true, repeat: true }), gctx())).toBeNull();
  });
  test("do nothing in a field, with the picker or sort menu open, or when handled", () => {
    for (const c of [gctx({ field: true }), gctx({ menu: true })])
      for (const k of ["j", "ArrowDown", "h", "Enter", "p", "a", "s", "r"]) expect(graphKey(ev(k), c)).toBeNull();
    expect(graphKey(ev("j", { defaultPrevented: true }), gctx())).toBeNull();
  });
});

describe("menu key", () => {
  test("m opens the menu of a thread or header stop, and does nothing elsewhere", () => {
    expect(pageKey(ev("m"), ctx({ stop: "thread" }))).toBe("menu");
    expect(pageKey(ev("m"), ctx({ stop: "header" }))).toBe("menu");
    expect(pageKey(ev("m"), ctx())).toBeNull();
    expect(pageKey(ev("m"), ctx({ stop: "thread", field: true }))).toBeNull();
    expect(pageKey(ev("m"), ctx({ stop: "thread", overlay: "menu" }))).toBeNull();
    expect(pageKey(ev("m"), ctx({ stop: "thread", overlay: "dialog" }))).toBeNull();
    expect(pageKey(ev("m", { metaKey: true }), ctx({ stop: "thread" }))).toBeNull();
    expect(pageKey(ev("m", { repeat: true }), ctx({ stop: "thread" }))).toBeNull();
  });
});

describe("settle key", () => {
  test("e settles on a thread stop, and does nothing on a header or with no stop", () => {
    expect(pageKey(ev("e"), ctx({ stop: "thread" }))).toBe("settle");
    expect(pageKey(ev("e"), ctx({ stop: "header" }))).toBeNull();
    expect(pageKey(ev("e"), ctx())).toBeNull();
  });
  test("does nothing in a field, with the panel or an overlay, with a modifier or on repeat", () => {
    for (const c of [{ field: true }, { panel: true }, { overlay: "dialog" as const }])
      expect(pageKey(ev("e"), ctx({ stop: "thread", ...c }))).toBeNull();
    expect(pageKey(ev("e", { metaKey: true }), ctx({ stop: "thread" }))).toBeNull();
    expect(pageKey(ev("e", { repeat: true }), ctx({ stop: "thread" }))).toBeNull();
  });
});

describe("undo key", () => {
  test("Cmd+Z on mac and Ctrl+Z elsewhere undo while the toast shows", () => {
    expect(pageKey(ev("z", { metaKey: true }), ctx({ toast: true }))).toBe("undo");
    expect(pageKey(ev("z", { ctrlKey: true }), ctx({ mac: false, toast: true }))).toBe("undo");
  });
  test("does nothing with no toast", () => {
    expect(pageKey(ev("z", { metaKey: true }), ctx())).toBeNull();
  });
  test("does nothing in a field, with an overlay or the panel open", () => {
    for (const c of [{ field: true }, { overlay: "dialog" as const }, { overlay: "find" as const }, { panel: true }])
      expect(pageKey(ev("z", { metaKey: true }), ctx({ toast: true, ...c }))).toBeNull();
  });
  test("ignores the other platform key, extra modifiers and a plain z", () => {
    expect(pageKey(ev("z", { ctrlKey: true }), ctx({ toast: true }))).toBeNull();
    expect(pageKey(ev("z", { metaKey: true }), ctx({ mac: false, toast: true }))).toBeNull();
    expect(pageKey(ev("z", { metaKey: true, shiftKey: true }), ctx({ toast: true }))).toBeNull();
    expect(pageKey(ev("z"), ctx({ toast: true }))).toBeNull();
  });
});

describe("Settings key", () => {
  test(", opens the panel and closes it", () => {
    expect(pageKey(ev(","), ctx())).toBe("settings");
    expect(pageKey(ev(","), ctx({ panel: true }))).toBe("settings");
  });
  test("does nothing in a field, with an overlay, a modifier or on repeat", () => {
    expect(pageKey(ev(","), ctx({ field: true }))).toBeNull();
    expect(pageKey(ev(","), ctx({ panel: true, field: true }))).toBeNull();
    expect(pageKey(ev(","), ctx({ overlay: "dialog" }))).toBeNull();
    expect(pageKey(ev(",", { metaKey: true }), ctx())).toBeNull();
    expect(pageKey(ev(",", { repeat: true }), ctx())).toBeNull();
  });
});

describe("Looks done key", () => {
  test("d opens Looks done, with or without a stop", () => {
    expect(pageKey(ev("d"), ctx())).toBe("looksDone");
    expect(pageKey(ev("d"), ctx({ stop: "thread" }))).toBe("looksDone");
  });
  test("does nothing in a field, with the panel or an overlay", () => {
    for (const c of [{ field: true }, { panel: true }, { overlay: "dialog" as const }])
      expect(pageKey(ev("d"), ctx(c))).toBeNull();
  });
});

describe("findEnter", () => {
  const on = { mac: true, enterShows: true, canShow: true };
  const off = { ...on, enterShows: false };

  test("off: Enter and Cmd+Enter are left to cmdk", () => {
    expect(findEnter(ev("Enter"), off)).toBeNull();
    expect(findEnter(ev("Enter", { metaKey: true }), off)).toBeNull();
  });

  test("on: Enter shows, or is left to cmdk when it cannot show", () => {
    expect(findEnter(ev("Enter"), on)).toBe("show");
    expect(findEnter(ev("Enter"), { ...on, canShow: false })).toBeNull();
  });

  test("on: Cmd+Enter opens on mac, Ctrl+Enter off macOS, and the wrong modifier is a plain Enter", () => {
    expect(findEnter(ev("Enter", { metaKey: true }), on)).toBe("open");
    expect(findEnter(ev("Enter", { metaKey: true }), { ...on, canShow: false })).toBe("open");
    expect(findEnter(ev("Enter", { ctrlKey: true }), { ...on, mac: false })).toBe("open");
    expect(findEnter(ev("Enter", { ctrlKey: true }), on)).toBe("show");
    expect(findEnter(ev("Enter", { metaKey: true, ctrlKey: true }), on)).toBe("show");
    expect(findEnter(ev("Enter", { metaKey: true }), { ...on, mac: false })).toBe("show");
  });

  test("Shift+Enter shows when it can, in both modes, and wins over Cmd", () => {
    expect(findEnter(ev("Enter", { shiftKey: true }), off)).toBe("show");
    expect(findEnter(ev("Enter", { shiftKey: true }), on)).toBe("show");
    expect(findEnter(ev("Enter", { shiftKey: true }), { ...on, canShow: false })).toBeNull();
    expect(findEnter(ev("Enter", { shiftKey: true, metaKey: true }), on)).toBe("show");
  });

  test("another key is ignored", () => {
    expect(findEnter(ev("a"), on)).toBeNull();
  });
});

describe("key list key", () => {
  const q = (mods: Partial<KeyEvent> = {}) => ev("?", { shiftKey: true, ...mods });
  test("? opens the key list on the page, on a stop, and over Find, the PR graph and the list itself", () => {
    for (const c of [{}, { stop: "thread" as const }, { stop: "header" as const }, { overlay: "find" as const }])
      expect(pageKey(q(), ctx(c))).toBe("keys");
    expect(pageKey(q(), ctx({ overlay: "graph" }))).toBe("keys");
    expect(pageKey(q(), ctx({ overlay: "keys" }))).toBe("keys");
    expect(pageKey(q({ shiftKey: false }), ctx())).toBe("keys");
  });
  test("closes the list over the Settings panel, and does not open it from the panel", () => {
    expect(pageKey(q(), ctx({ panel: true, overlay: "keys" }))).toBe("keys");
    expect(pageKey(q(), ctx({ panel: true }))).toBeNull();
  });
  test("does nothing in a field, with Cmd, Ctrl or Alt, on repeat, when handled, or with another overlay", () => {
    expect(pageKey(q(), ctx({ field: true }))).toBeNull();
    expect(pageKey(q({ metaKey: true }), ctx())).toBeNull();
    expect(pageKey(q({ ctrlKey: true }), ctx())).toBeNull();
    expect(pageKey(q({ altKey: true }), ctx())).toBeNull();
    expect(pageKey(q({ repeat: true }), ctx())).toBeNull();
    expect(pageKey(q({ defaultPrevented: true }), ctx())).toBeNull();
    expect(pageKey(q(), ctx({ overlay: "dialog" }))).toBeNull();
    expect(pageKey(q(), ctx({ overlay: "menu" }))).toBeNull();
  });
  test("the PR graph keys pass it through", () => {
    expect(graphKey(q(), { field: false, menu: false, card: true })).toBeNull();
  });
});

describe("keyPlace", () => {
  const at = (a: Partial<Parameters<typeof keyPlace>[0]> = {}) =>
    keyPlace({ overlay: null, triage: false, stop: null, ...a });
  test("picks the open overlay, then Triage, then the focused stop, else the page", () => {
    expect(at()).toBe("page");
    expect(at({ stop: "thread" })).toBe("row");
    expect(at({ stop: "header" })).toBe("header");
    expect(at({ triage: true, stop: "thread" })).toBe("triage");
    expect(at({ overlay: "find", triage: true })).toBe("find");
    expect(at({ overlay: "graph", stop: "header" })).toBe("graph");
    expect(at({ overlay: "dialog" })).toBe("page");
  });
});
