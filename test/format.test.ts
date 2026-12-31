import { describe, expect, test } from "bun:test";

import {
  ago,
  branchCaption,
  chainPrs,
  folded,
  foldIds,
  shortDate,
  groupIds,
  initials,
  ink,
  labelPill,
  linearHref,
  numberRows,
  ownPos,
  phraseWith,
  prTone,
  type RailRow,
  railRows,
  railLines,
  railView,
  stackRuns,
  stopLabel,
  stripKey,
} from "../src/page/format.ts";
import { activity } from "../src/page/view.ts";
import { flat, parseLinear, type Group, type PrNode, type ThreadNode } from "../src/shared/tree.ts";

const NOW = Date.parse("2026-11-12T12:00:00.000Z");
const before = (sec: number) => new Date(NOW - sec * 1000).toISOString();

describe("ago", () => {
  test.each([
    [0, "now"],
    [59, "now"],
    [60, "1m"],
    [59 * 60, "59m"],
    [60 * 60, "1h"],
    [23 * 3600, "23h"],
    [24 * 3600, "1d"],
    [-300, "now"],
  ])("%i s ago is %s", (sec, out) => {
    expect(ago(before(sec), NOW)).toBe(out);
  });
});

describe("phraseWith", () => {
  test("adds the time after the phrase", () => {
    expect(phraseWith({ status: "working", phrase: "Working", since: before(720) }, NOW)).toBe("Working 12m");
  });
  test("separates the time with a dot on needs-input", () => {
    expect(phraseWith({ status: "needs-input", phrase: "Approval", since: before(180) }, NOW)).toBe("Approval · 3m");
  });
  test("returns the phrase with no since", () => {
    expect(phraseWith({ status: "done", phrase: "Done", since: null }, NOW)).toBe("Done");
  });
});

describe("stripKey", () => {
  test.each([
    ["SHOP-412 · Checkout", "SHOP-412", "Checkout"],
    ["SHOP-412: Checkout", "SHOP-412", "Checkout"],
    ["SHOP-412 - Checkout", "SHOP-412", "Checkout"],
    ["SHOP-412 Checkout", "SHOP-412", "Checkout"],
    ["Review #2088 SHOP-398", "SHOP-398", "Review #2088 SHOP-398"],
    ["SHOP-412", "SHOP-412", "SHOP-412"],
  ])("%s", (title, key, out) => {
    expect(stripKey(title, key)).toBe(out);
  });
});

describe("folded", () => {
  const thread = (key: string | null) => ({ id: `t-${key}`, key }) as ThreadNode;
  const group = (label: string, threads: ThreadNode[], groups: Group[] = []): Group => ({
    id: label,
    label,
    kind: "stack",
    groups,
    threads,
  });

  test("a stack group with one keyed thread does not fold", () => {
    expect(folded(group("PR stack #1", [thread("SHOP-1")]))).toBeNull();
  });
  test("a loose group folds into its one thread, keyed or not", () => {
    const keyless = thread(null);
    expect(folded({ ...group("", [keyless]), kind: "loose" })).toBe(keyless);
    const keyed = thread("SHOP-1");
    expect(folded({ ...group("SHOP-1", [keyed]), kind: "loose" })).toBe(keyed);
  });
  test("a Reviews group with one thread does not fold", () => {
    expect(folded({ ...group("Reviews", [thread(null)]), kind: "review" })).toBeNull();
  });
  test("a group with groups and no threads does not fold", () => {
    expect(folded(group("Reviews", [], [group("SHOP-1", [thread("SHOP-1")])]))).toBeNull();
  });
});

describe("stackRuns", () => {
  const b = (label: string, stack?: string): Group => ({
    id: label,
    label,
    kind: "stack",
    groups: [],
    threads: [],
    ...(stack && { stack: { id: stack, total: 2, base: null } }),
  });
  const names = (runs: Group[][]) => runs.map((r) => r.map((x) => x.label));

  test("adjacent groups of one stack share a run", () => {
    const bs = [b("a", "s1"), b("b", "s1"), b("c"), b("d", "s2"), b("e", "s1")];
    const runs = stackRuns(bs);
    expect(names(runs)).toEqual([["a", "b"], ["c"], ["d"], ["e"]]);
    expect(runs.flat()).toEqual(bs);
  });
  test("an empty list gives no runs", () => {
    expect(stackRuns([])).toEqual([]);
  });
});

describe("railRows", () => {
  const pr = (n: number) => ({ n }) as PrNode;
  const t = (id: string, pos: number | null, key: string | null = null) =>
    ({ id, key, stack: { pos, total: 3 }, prs: pos ? [pr(100 + pos)] : [], children: [] }) as unknown as ThreadNode;
  const g = (label: string, threads: ThreadNode[]): Group => ({ id: label, label, kind: "stack", groups: [], threads });
  const show = (run: Group[]) => {
    const { stops, rows } = railRows(run);
    return { stops: stops.map((s) => s.p?.n ?? null), rows: rows.map((r) => [r.t.id, r.n ?? null, r.chip ?? null]) };
  };

  test("a keyless group gets one stop per positioned thread, rows in stack order, no chip", () => {
    expect(show([g("PR stack #101", [t("c", 3), t("a", 1), t("b", 2)])])).toEqual({
      stops: [101, 102, 103],
      rows: [
        ["a", 1, null],
        ["b", 2, null],
        ["c", 3, null],
      ],
    });
  });

  test("a group whose only thread has a merged PR and no position gets a stop with that PR", () => {
    const merged = { ...t("m", null), prs: [{ n: 7, state: "merged" }] } as unknown as ThreadNode;
    expect(show([g("WEB-1", [merged])]).stops).toEqual([7]);
    expect(show([g("WEB-2", [t("u", null)])]).stops).toEqual([null]);
  });

  test("a row chip is the key of its thread; a thread with no position gets no number; a group with none gets an unnumbered stop", () => {
    expect(
      show([g("WEB-1", [t("x", 1, "WEB-1"), t("y", null, "WEB-1")]), g("WEB-2", [t("z", null, "WEB-2")])]),
    ).toEqual({
      stops: [101, null],
      rows: [
        ["x", 1, "WEB-1"],
        ["y", null, "WEB-1"],
        ["z", null, "WEB-2"],
      ],
    });
  });

  test("a branch row makes no stop in the header and has a stop of its own", () => {
    const branch = {
      ...t("v", null),
      stack: null,
      prs: [pr(200)],
      branch: { kind: "virtual", pos: 1, total: 1, parent: 102, chain: 200, depth: 1, at: 0 },
    } as unknown as ThreadNode;
    const { stops, rows } = railRows([g("PR stack #101", [t("a", 1), t("b", 2), branch])]);
    expect(stops.map((s) => s.p?.n)).toEqual([101, 102]);
    expect(rows.map((r) => [r.t.id, r.n ?? null, r.stop.id, r.stop.p?.n])).toEqual([
      ["a", 1, "a", 101],
      ["b", 2, "b", 102],
      ["v", null, "v", 200],
    ]);
  });

  test("branch rows follow the main rows in unit order, across groups", () => {
    const br = (id: string, at: number) =>
      ({
        ...t(id, null),
        stack: null,
        branch: { kind: "joined", pos: at + 1, total: 2, parent: 1, chain: 300, depth: 1, at },
      }) as unknown as ThreadNode;
    const { rows } = railRows([g("PR stack #101", [t("a", 1), br("late", 1)]), g("WEB-1", [br("early", 0)])]);
    expect(rows.map((r) => r.t.id)).toEqual(["a", "early", "late"]);
  });

  test("a group of branch rows only adds no stop", () => {
    const branch = {
      ...t("v", null),
      stack: null,
      branch: { kind: "joined", pos: 1, total: 1, parent: 1, chain: 300, depth: 1, at: 0 },
    } as unknown as ThreadNode;
    expect(railRows([g("WEB-1", [branch])]).stops).toEqual([]);
  });

  test("numbers keep the stack position when a filter hides other stops", () => {
    expect(show([g("WEB-2", [t("b", 2, "WEB-2")])])).toEqual({ stops: [102], rows: [["b", 2, "WEB-2"]] });
  });
});

describe("foldIds", () => {
  const thread = (key: string | null, map?: ThreadNode["map"]) =>
    ({ id: `t-${key}`, key, children: [], map }) as unknown as ThreadNode;
  const b = (id: string, threads: ThreadNode[], groups: Group[] = [], stack?: string): Group => ({
    id,
    label: id,
    kind: "review",
    groups,
    threads,
    ...(stack && { stack: { id: stack, total: 2, base: null } }),
  });

  const lone = (id: string, threads: ThreadNode[]): Group => ({ ...b(id, threads), kind: "loose" });

  test("a project lists its groups, nested groups and one id per stack run", () => {
    const nested = b(
      "Reviews",
      [],
      [b("SHOP-1", [thread("SHOP-1"), thread("SHOP-1")]), lone("SHOP-2", [thread("SHOP-2")])],
    );
    const p = b(
      "p",
      [],
      [
        nested,
        b("API-1", [thread("API-1")], [], "s1"),
        b("API-2", [thread("API-2")], [], "s1"),
        { ...b("t:loose", [thread(null)]), kind: "loose" },
      ],
    );
    expect(foldIds(p)).toEqual(["Reviews", "SHOP-1", "rail:s1", "merged:s1"]);
    expect(groupIds(nested)).toEqual(["Reviews", "SHOP-1"]);
  });
  test("a stack rail inside a group has its fold id", () => {
    const m = b("lm:m", [], [b("WEB-1", [thread("WEB-1")], [], "s1"), b("WEB-2", [thread("WEB-2")], [], "s1")]);
    expect(foldIds(b("lp:x", [], [m]))).toEqual(["lm:m", "rail:s1", "merged:s1"]);
    expect(groupIds(m)).toEqual(["lm:m", "rail:s1", "merged:s1"]);
  });
  test("a stack run lists one branch fold for each chain of two or more rows after its merged fold", () => {
    const on = (chain: number) => ({ ...thread(null), branch: { chain } }) as unknown as ThreadNode;
    const p = b("p", [], [b("A", [thread("A"), on(7), on(7)], [], "s1"), b("B", [on(8), on(9), on(8)], [], "s1")]);
    expect(foldIds(p)).toEqual(["rail:s1", "merged:s1", "branch:s1:7", "branch:s1:8"]);
  });
  test("a group that folds into one thread has no fold id", () => {
    expect(groupIds(lone("SHOP-1", [thread("SHOP-1")]))).toEqual([]);
  });
  test("a Map head has its fold id, in a group, in a stack run and in a one-thread group", () => {
    const map = { name: "m", header: false, href: null };
    const head = { ...thread("SHOP-1", map), children: [thread(null, map)] };
    expect(foldIds(b("p", [], [lone("SHOP-1", [head])]))).toEqual(["t-SHOP-1", "t-null"]);
    expect(foldIds(b("p", [], [b("g", [thread(null), head])]))).toEqual(["g", "t-SHOP-1", "t-null"]);
    expect(foldIds(b("p", [thread("X", map)]))).toEqual(["t-X"]);
    expect(foldIds(b("p", [], [b("A", [head], [], "s1"), b("B", [thread("B")], [], "s1")]))).toEqual([
      "rail:s1",
      "merged:s1",
      "t-SHOP-1",
      "t-null",
    ]);
  });
});

describe("branchCaption", () => {
  const row = (key: string | undefined, held = false) => ({ t: { key, held } }) as unknown as RailRow;
  test("names a shared key and counts the rows", () => {
    expect(branchCaption([row("TIB-1"), row("TIB-1")])).toBe("⑂ TIB-1 · 2 more");
  });
  test("leaves the key out when the keys differ or are missing", () => {
    expect(branchCaption([row("TIB-1"), row("TIB-2")])).toBe("⑂ 2 more");
    expect(branchCaption([row(undefined), row(undefined)])).toBe("⑂ 2 more");
  });
  test("does not count held rows", () => {
    expect(branchCaption([row("TIB-1"), row("TIB-1", true)])).toBe("⑂ TIB-1 · 1 more");
  });
  test("all held rows have no count", () => {
    expect(branchCaption([row("TIB-1", true)])).toBe("⑂ TIB-1");
    expect(branchCaption([row(undefined, true)])).toBe("⑂ more");
  });
});

describe("linearHref", () => {
  const linear = { workspace: "acme", teams: ["JED", "ENG"] };

  test("links a key of a configured team", () => {
    expect(linearHref("JED-12", linear)).toBe("https://linear.app/acme/issue/JED-12");
  });
  test("returns null for a key of another prefix", () => {
    expect(linearHref("SHOP-1", linear)).toBeNull();
  });
  test("returns null with no Linear config", () => {
    expect(linearHref("JED-12", null)).toBeNull();
  });
  test("links every key when no teams are set", () => {
    expect(linearHref("SHOP-1", { workspace: "acme", teams: [] })).toBe("https://linear.app/acme/issue/SHOP-1");
  });
});

describe("parseLinear", () => {
  test("reads a slug and a team list", () => {
    expect(parseLinear(" acme ", "jed, ENG,,")).toEqual({ workspace: "acme", teams: ["JED", "ENG"] });
  });
  test("reads the workspace from a linear.app URL", () => {
    expect(parseLinear("https://linear.app/acme/issue/JED-1")?.workspace).toBe("acme");
  });
  test("returns null with no workspace", () => {
    expect(parseLinear("  ", "JED")).toBeNull();
  });
});

describe("prTone", () => {
  const pr = (over: Partial<PrNode>): PrNode => ({
    repository: "a/b",
    n: 1,
    url: "",
    state: "open",
    draft: false,
    checks: null,
    review: null,
    conflicting: false,
    title: null,
    head: null,
    base: null,
    stack: null,
    additions: null,
    deletions: null,
    changedFiles: null,
    labels: [],
    ...over,
  });
  test.each([
    ["no PR", undefined, "var(--muted-foreground)"],
    ["draft", pr({ draft: true, checks: "failing" }), "var(--muted-foreground)"],
    ["failing checks", pr({ checks: "failing", review: "approved" }), "var(--status-failed-fg)"],
    ["conflict", pr({ conflicting: true }), "var(--status-failed-fg)"],
    ["changes requested", pr({ review: "changes-requested" }), "var(--status-failed-fg)"],
    ["approved", pr({ review: "approved", checks: "passing" }), "var(--status-done-fg)"],
    ["open", pr({ checks: "pending" }), "var(--status-working-fg)"],
  ])("%s", (_, p, out) => {
    expect(prTone(p)).toBe(out);
  });
});

describe("ownPos", () => {
  const t = (pos: number | null, children: ThreadNode[] = []) =>
    ({ id: `t${pos}`, stack: { pos, total: 4 }, prs: [], children }) as unknown as ThreadNode;
  const g = (threads: ThreadNode[]): Group => ({ id: "g", label: "g", kind: "stack", groups: [], threads });

  test("is the position of the thread that made the stack PR", () => {
    expect(ownPos(g([t(null), t(2)]))).toBe(2);
  });
  test("finds the position on a subthread", () => {
    expect(ownPos(g([t(null, [t(3)])]))).toBe(3);
  });
  test("is undefined when no thread has a position", () => {
    expect(ownPos(g([t(null)]))).toBeUndefined();
  });
});

describe("stopLabel", () => {
  test.each([
    [undefined, undefined, ""],
    [2, undefined, "2"],
    [2, 16360, "#16360"],
    [undefined, 16360, "#16360"],
  ])("position %p, PR %p is %p", (n, pr, out) => {
    expect(stopLabel(n, pr)).toBe(out);
  });
});

describe("initials", () => {
  test.each([
    ["ready-for-review", "RFR"],
    ["needs-qa-on-staging-before-merge", "NQO"],
    ["do-not-merge", "DNM"],
    ["size:L", "SL"],
  ])("%s is %s", (name, out) => {
    expect(initials(name)).toBe(out);
  });
});

describe("ink", () => {
  test("white on a dark color, black on a light one", () => {
    expect(ink("1d1d1f")).toBe("#fff");
    expect(ink("ffffff")).toBe("#000");
  });
});

describe("labelPill", () => {
  const W = ["ready-for-review", "needs-qa", "do-not-merge"];
  const pr = (n: number, names: string[], state = "open", color: string | null = "0e8a16") =>
    ({ n, state, labels: names.map((name) => ({ name, color })) }) as PrNode;
  const row = (prs: PrNode[], settled = false) => ({ prs, settled }) as ThreadNode;

  test("one match", () => {
    const p = labelPill(row([pr(1, ["ready-for-review", "size:L"])]), W);
    expect(p?.label.name).toBe("ready-for-review");
    expect(p?.more).toBe(0);
    expect(p?.tip).toBe("ready-for-review: #1");
  });
  test("two labels on one PR: +1 and tip in watched order", () => {
    const p = labelPill(row([pr(7, ["needs-qa", "ready-for-review"])]), W);
    expect(p?.label.name).toBe("ready-for-review");
    expect(p?.more).toBe(1);
    expect(p?.tip).toBe("ready-for-review: #7 · needs-qa: #7");
  });
  test("merged and closed PRs do not count, a fourth open PR does", () => {
    const prs = [
      pr(1, ["ready-for-review"], "merged"),
      pr(2, ["ready-for-review"], "closed"),
      pr(3, []),
      pr(4, ["ready-for-review"]),
    ];
    expect(labelPill(row(prs), W)?.tip).toBe("ready-for-review: #4");
    expect(labelPill(row(prs.slice(0, 2)), W)).toBeNull();
  });
  test("one label on two PRs is one name", () => {
    const p = labelPill(row([pr(1, ["do-not-merge"]), pr(2, ["do-not-merge"])]), W);
    expect(p?.more).toBe(0);
    expect(p?.tip).toBe("do-not-merge: #1 · do-not-merge: #2");
  });
  test("settled row and empty list give null", () => {
    expect(labelPill(row([pr(1, ["ready-for-review"])], true), W)).toBeNull();
    expect(labelPill(row([pr(1, ["ready-for-review"])]), [])).toBeNull();
  });
  test("match ignores case", () => {
    const p = labelPill(row([pr(1, ["Ready-For-Review", "NEEDS-QA"])]), W);
    expect(p?.label.name).toBe("Ready-For-Review");
    expect(p?.more).toBe(1);
  });
  test("a null color passes through", () => {
    expect(labelPill(row([pr(1, ["do-not-merge"], "open", null)]), W)?.label.color).toBeNull();
  });
});

describe("shortDate", () => {
  test("shows the day as written, whatever the time zone", () => {
    const zone = process.env.TZ;
    try {
      for (const tz of ["America/Los_Angeles", "Pacific/Auckland", "UTC"]) {
        process.env.TZ = tz;
        expect(shortDate("2026-12-04")).toBe("Dec 4");
        expect(shortDate("2027-01-01")).toBe("Jan 1");
      }
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});

describe("railView", () => {
  const row = (id: string, merged: boolean, stop = id, held?: true) =>
    ({
      t: { id, held, prs: [{ state: merged ? "merged" : "open" }] },
      stop: { id: stop },
      n: merged ? undefined : 1,
    }) as unknown as RailRow;
  const rows = [row("m1", true), row("m2", true), row("a", false), row("b", false), row("c", false)];
  const show = (rs: RailRow[], open: boolean, mergedOpen: boolean) =>
    railView(rs, { open, mergedOpen }).map((i) =>
      i.kind === "row" ? i.row.t.id : `${i.what}:${i.rows.map((r) => r.t.id).join("")}`,
    );

  test("an open rail with merged rows open is unchanged", () => {
    expect(show(rows, true, true)).toEqual(["m1", "m2", "a", "b", "c"]);
  });
  test("folded merged rows form one pile at the first merged place", () => {
    expect(show(rows, true, false)).toEqual(["merged:m1m2", "a", "b", "c"]);
  });
  test("a closed rail piles the merged rows, keeps the two bottom rows and piles the rest", () => {
    const four = [...rows, row("d", false)];
    expect(show(four, false, true)).toEqual(["merged:m1m2", "a", "b", "more:cd"]);
  });
  test("a closed rail keeps every row of its two bottom stops", () => {
    const shared = [row("a", false, "s1"), row("a2", false, "s1"), row("b", false), row("c", false), row("d", false)];
    expect(show(shared, false, true)).toEqual(["a", "a2", "b", "more:cd"]);
  });
  test("a closed rail with two open rows has no more pile", () => {
    expect(show(rows.slice(0, 4), false, true)).toEqual(["merged:m1m2", "a", "b"]);
  });
  test("no merged rows give no merged pile", () => {
    expect(show(rows.slice(2), true, false)).toEqual(["a", "b", "c"]);
  });
  test("a merged pile of held rows only does not show; one live row keeps it", () => {
    const held = [row("m1", true, "m1", true), row("m2", true, "m2", true), ...rows.slice(2)];
    expect(show(held, true, false)).toEqual(["a", "b", "c"]);
    expect(show([row("m1", true, "m1", true), ...rows.slice(1)], true, false)).toEqual(["merged:m1m2", "a", "b", "c"]);
  });
  test("a more pile of held rows only does not show", () => {
    const four = [row("a", false), row("b", false), row("c", false, "c", true), row("d", false, "d", true)];
    expect(show(four, false, true)).toEqual(["a", "b"]);
  });
});

describe("branch rail", () => {
  const pr = (n: number) => ({ n }) as PrNode;
  const main = (id: string, pos: number) =>
    ({ id, key: null, stack: { pos, total: 3 }, prs: [pr(100 + pos)], children: [] }) as unknown as ThreadNode;
  type B = {
    kind?: "virtual" | "joined";
    pos?: number | null;
    parent: number;
    chain: number;
    depth?: number;
    at: number;
    number?: number;
  };
  const br = (id: string, n: number, b: B) =>
    ({
      id,
      key: null,
      stack: null,
      prs: [pr(n)],
      children: [],
      branch: { kind: "virtual", pos: 1, total: 1, depth: 1, ...b },
    }) as unknown as ThreadNode;
  const g = (threads: ThreadNode[]): Group => ({ id: "s", label: "PR stack #101", kind: "stack", groups: [], threads });
  const ids = (threads: ThreadNode[]) => railRows([g(threads)]).rows.map((r) => r.t.id);
  const mains = [main("a", 1), main("b", 2), main("c", 3)];

  test("a chain sits right after the row that holds its parent PR; a nested chain follows its parent row", () => {
    expect(
      ids([
        ...mains,
        br("v1", 200, { parent: 102, chain: 200, at: 0 }),
        br("v2", 201, { parent: 102, chain: 200, pos: 2, at: 1 }),
        br("n1", 300, { parent: 200, chain: 300, depth: 2, at: 2 }),
      ]),
    ).toEqual(["a", "b", "v1", "n1", "v2", "c"]);
  });

  test("two chains on one parent keep `at` order and do not interleave", () => {
    expect(
      ids([
        ...mains,
        br("y1", 400, { parent: 101, chain: 400, at: 2 }),
        br("x1", 200, { parent: 101, chain: 200, at: 0 }),
        br("x2", 201, { parent: 101, chain: 200, pos: 2, at: 1 }),
      ]),
    ).toEqual(["a", "x1", "x2", "y1", "b", "c"]);
  });

  test("a chain whose parent PR has no row goes at the end", () => {
    expect(ids([...mains, br("lost", 200, { parent: 999, chain: 200, at: 0 })])).toEqual(["a", "b", "c", "lost"]);
  });

  test("a stop tallies the branch rows with a PR under it, at any depth", () => {
    const { stops } = railRows([
      g([
        ...mains,
        br("v1", 200, { parent: 102, chain: 200, at: 0 }),
        br("j1", 300, { kind: "joined", parent: 200, chain: 300, depth: 2, at: 1 }),
        br("none", 301, { kind: "joined", pos: null, parent: 200, chain: 300, depth: 2, at: 2 }),
      ]),
    ]);
    expect(stops.map((s) => s.tally)).toEqual([undefined, { v: 1, g: 1 }, undefined]);
  });

  test("a closed rail keeps the two bottom main stops and piles the branch rows after the last kept row", () => {
    const rows = railRows([g([...mains, br("v1", 200, { parent: 102, chain: 200, at: 0 })])]).rows;
    const view = railView(rows, { open: false, mergedOpen: false });
    expect(view.map((i) => (i.kind === "row" ? i.row.t.id : i.what))).toEqual(["a", "b", "more"]);
    expect(view[2]).toMatchObject({ rows: [{ t: { id: "v1" } }, { t: { id: "c" } }] });
  });

  test("a branch under the top kept stop leaves the more pile at the end", () => {
    const rows = railRows([g([...mains, br("v1", 200, { parent: 101, chain: 200, at: 0 })])]).rows;
    const view = railView(rows, { open: false, mergedOpen: false });
    expect(view.map((i) => (i.kind === "row" ? i.row.t.id : i.what))).toEqual(["a", "b", "more"]);
    expect(view[2]).toMatchObject({ rows: [{ t: { id: "c" } }, { t: { id: "v1" } }] });
  });

  test("railLines: elbow on the first row of a chain, a through line while the main rail goes on", () => {
    const rows = railRows([
      g([
        ...mains,
        br("v1", 200, { parent: 101, chain: 200, at: 0 }),
        br("j1", 300, { kind: "joined", parent: 101, chain: 300, at: 1 }),
      ]),
    ]).rows;
    const items = rows.map((row) => ({ kind: "row" as const, row }));
    const l = railLines(items);
    expect(items.map((i) => i.row.t.id)).toEqual(["a", "v1", "j1", "b", "c"]);
    expect(l[0]).toMatchObject({ depth: 0, above: false, below: true });
    expect(l[1]).toMatchObject({
      depth: 1,
      elbow: { dotted: true },
      through: [{ col: 0, dotted: false }],
      above: false,
    });
    expect(l[2]).toMatchObject({ elbow: { dotted: false } });
    expect(l[4]).toMatchObject({ depth: 0, above: true, below: false });
  });

  const done = (t: ThreadNode) => ({ ...t, prs: t.prs.map((p) => ({ ...p, state: "merged" })) });
  const old = {
    id: "old",
    key: null,
    stack: null,
    prs: [{ n: 50, state: "merged" }],
    children: [],
  } as unknown as ThreadNode;
  const view = (ts: ThreadNode[], o: { open?: boolean; mergedOpen?: boolean; closed?: number[] }) =>
    railView(railRows([g(ts)]).rows, {
      open: o.open ?? true,
      mergedOpen: o.mergedOpen ?? true,
      closedChains: new Set(o.closed),
    }).map((i) => (i.kind === "row" ? i.row.t.id : `${i.what}:${i.rows.map((r) => r.t.id).join(" ")}`));
  const chain = [
    br("v1", 200, { parent: 102, chain: 200, at: 0 }),
    br("v2", 201, { parent: 102, chain: 200, pos: 2, at: 1 }),
    br("n1", 300, { parent: 200, chain: 300, depth: 2, at: 2 }),
  ];

  test("a closed chain folds only its own rows into one branch pile at the fork; the nested chain stays", () => {
    expect(view([...mains, ...chain], { closed: [200] })).toEqual(["a", "b", "branch:v1 v2", "n1", "c"]);
  });

  const n2 = br("n2", 301, { parent: 200, chain: 300, pos: 2, depth: 2, at: 3 });

  test("two closed chains give two piles", () => {
    expect(view([...mains, ...chain, n2], { closed: [200, 300] })).toEqual([
      "a",
      "b",
      "branch:v1 v2",
      "branch:n1 n2",
      "c",
    ]);
  });

  test("a closed chain with one row stays a row", () => {
    expect(view([...mains, ...chain], { closed: [300] })).toEqual(["a", "b", "v1", "n1", "v2", "c"]);
  });

  test("a closed chain of held rows keeps its branch pile", () => {
    const held = chain.slice(0, 2).map((t) => ({ ...t, held: true as const }));
    expect(view([...mains, ...held], { closed: [200] })).toEqual(["a", "b", "branch:v1 v2", "c"]);
  });

  test("a closed nested chain folds on its own", () => {
    expect(view([...mains, ...chain, n2], { closed: [300] })).toEqual(["a", "b", "v1", "branch:n1 n2", "v2", "c"]);
  });

  test("merged rows of each rail form their own pile at that rail's first merged row", () => {
    const ts = [...mains, old, done(br("v1", 200, { parent: 101, chain: 200, at: 0 }))];
    expect(view(ts, { mergedOpen: false })).toEqual(["a", "merged:v1", "b", "c", "merged:old"]);
  });

  test("a closed rail puts a merged branch row in the more pile, not the merged pile", () => {
    const ts = [...mains, old, done(br("v1", 200, { parent: 101, chain: 200, at: 0 }))];
    expect(view(ts, { open: false })).toEqual(["a", "b", "merged:old", "more:c v1"]);
  });

  test("a closed chain takes its merged rows with it", () => {
    const ts = [
      ...mains,
      done(br("v1", 200, { parent: 101, chain: 200, at: 0 })),
      br("v2", 201, { parent: 101, chain: 200, pos: 2, at: 1 }),
    ];
    expect(view(ts, { mergedOpen: false, closed: [200] })).toEqual(["a", "branch:v1 v2", "b", "c"]);
  });

  test("railLines: a branch pile has the elbow of its chain; a merged pile keeps its rail's depth", () => {
    const rows = (o: Partial<Parameters<typeof railView>[1]>) =>
      railView(railRows([g([...mains, done(chain[0]), chain[1]])]).rows, {
        open: true,
        mergedOpen: true,
        closedChains: new Set(),
        ...o,
      });
    const pile = railLines(rows({ closedChains: new Set([200]) }));
    expect(pile[2]).toMatchObject({ depth: 1, elbow: { dotted: true } });
    const merged = railLines(rows({ mergedOpen: false }));
    expect(merged[2]).toMatchObject({ depth: 1 });
  });

  test("railLines: a mid-chain merged pile keeps the chain line; a closed-chain pile has none", () => {
    const ts = [
      ...mains,
      br("v1", 200, { parent: 101, chain: 200, at: 0 }),
      done(br("v2", 201, { parent: 101, chain: 200, pos: 2, at: 1 })),
      br("v3", 202, { parent: 101, chain: 200, pos: 3, at: 2 }),
    ];
    const rows = railRows([g(ts)]).rows;
    const mid = railLines(railView(rows, { open: true, mergedOpen: false }));
    expect(mid[2]).toMatchObject({ depth: 1, above: true, below: true });
    const shut = railLines(railView(rows, { open: true, mergedOpen: true, closedChains: new Set([200]) }));
    expect(shut[1]).toMatchObject({ above: false, below: false, elbow: { dotted: true } });
  });

  test("railLines: a pile keeps the line to a nested chain; a fork line stops at the last fork", () => {
    const ts = [
      ...mains,
      br("v1", 200, { parent: 102, chain: 200, at: 0 }),
      br("v2", 201, { parent: 102, chain: 200, pos: 2, at: 1 }),
      br("n1", 300, { parent: 200, chain: 300, depth: 2, at: 2 }),
      br("m1", 400, { parent: 201, chain: 400, depth: 2, at: 3 }),
    ];
    const l = railLines(
      railView(railRows([g(ts)]).rows, { open: true, mergedOpen: true, closedChains: new Set([200]) }),
    );
    expect(l[2]).toMatchObject({ depth: 1, below: true, belowDotted: true, elbow: { dotted: true } });
    expect(l[3]).toMatchObject({
      elbow: { dotted: true },
      through: [
        { col: 0, dotted: false },
        { col: 1, dotted: true },
      ],
    });
    expect(l[4]).toMatchObject({ elbow: { dotted: true }, through: [{ col: 0, dotted: false }] });
  });

  test("railLines: two chains on the last main row keep the main line through the first", () => {
    const rows = railRows([
      g([
        ...mains,
        br("v1", 200, { parent: 103, chain: 200, at: 0 }),
        br("j1", 300, { kind: "joined", parent: 103, chain: 300, at: 1 }),
      ]),
    ]).rows;
    const l = railLines(rows.map((row) => ({ kind: "row" as const, row })));
    expect(l[3].through).toEqual([{ col: 0, dotted: false }]);
    expect(l[4].through).toEqual([]);
  });

  test("railLines: a main row has a line below to a chain that follows a deeper chain", () => {
    const rows = railRows([
      g([
        main("a", 1),
        br("v1", 200, { parent: 101, chain: 200, at: 0 }),
        br("n1", 300, { parent: 999, chain: 300, depth: 2, at: 1 }),
      ]),
    ]).rows;
    const by = (id: string) => ({ kind: "row" as const, row: rows.find((r) => r.t.id === id)! });
    const l = railLines([by("a"), by("n1"), by("v1")]);
    expect(l[0].below).toBe(true);
  });

  test("railLines: a main row has a line below when only a branch follows it", () => {
    const rows = railRows([g([main("a", 1), br("v1", 200, { parent: 101, chain: 200, at: 0 })])]).rows;
    const l = railLines(rows.map((row) => ({ kind: "row" as const, row })));
    expect(l[0].below).toBe(true);
    expect(l[1]).toMatchObject({ elbow: { dotted: true }, below: false });
  });

  describe("stack number", () => {
    const joined = (id: string, n: number, pos: number | null, on = 200) =>
      br(id, n, { kind: "joined", parent: 102, chain: on, pos, at: n, number: 2 });
    const ts = [...mains, joined("v1", 200, 1), joined("v2", 201, 2), joined("v3", 202, 3)];
    const numbered = (threads: ThreadNode[], o: Parameters<typeof railView>[1]) => [
      ...numberRows(railView(railRows([g(threads)]).rows, o)),
    ];
    const open = { open: true, mergedOpen: true };

    test("chainPrs gives the first PR of each placed row once, in chain order", () => {
      const rows = railRows([
        g([...ts.slice(0, 4), joined("v2b", 201, 2), joined("lost", 300, null), joined("other", 400, 1, 400)]),
      ]).rows;
      expect(chainPrs(rows, 200).map((p) => p.n)).toEqual([200, 201]);
    });

    test("chainPrs adds the other PRs a thread owns in the joined stack", () => {
      const own = joined("v1", 200, 1) as unknown as { prs: object[] };
      own.prs.push({ n: 210, stack: { number: 2 } }, { n: 211, stack: { number: 9 } });
      const rows = railRows([g([...mains, own as unknown as ThreadNode, joined("v2", 201, 2)])]).rows;
      expect(chainPrs(rows, 200).map((p) => p.n)).toEqual([200, 210, 201]);
    });

    test("numberRows: the first row of an open chain", () => {
      expect(numbered(ts, open)).toEqual(["v1"]);
    });

    test("numberRows: a chain with no number has none", () => {
      expect(numbered([...mains, br("v1", 200, { parent: 102, chain: 200, at: 0 })], open)).toEqual([]);
    });

    test("numberRows: a chain folded to a branch pile has none", () => {
      expect(numbered(ts, { ...open, closedChains: new Set([200]) })).toEqual([]);
    });

    test("numberRows: a chain with its merged rows piled gives the next row", () => {
      expect(numbered([...mains, done(ts[3]), ...ts.slice(4)], { open: true, mergedOpen: false })).toEqual(["v2"]);
    });

    test("numberRows: a closed rail has none", () => {
      expect(numbered(ts, { open: false, mergedOpen: true })).toEqual([]);
    });
  });
});

describe("pile activity", () => {
  const live = (id: string, status: string, merged = false, held?: true) =>
    ({
      t: { id, held, status, settled: false, children: [], prs: [{ state: merged ? "merged" : "open" }] },
      stop: { id },
      n: merged ? undefined : 1,
    }) as unknown as RailRow;
  const rows = [
    live("m1", "done", true),
    live("a", "idle"),
    live("b", "idle"),
    live("c", "working"),
    live("d", "needs-input"),
    live("e", "working", false, true),
  ];
  const marks = (rs: RailRow[], open: boolean, mergedOpen: boolean) =>
    railView(rs, { open, mergedOpen }).flatMap((i) =>
      i.kind === "pile" ? [[i.what, activity(i.rows.flatMap((r) => flat(r.t)))]] : [],
    );

  test("the more pile counts its hidden rows and leaves a held row out", () => {
    expect(marks(rows, false, true)).toEqual([
      ["merged", { asks: 0, busy: 0, turns: false }],
      ["more", { asks: 1, busy: 1, turns: true }],
    ]);
  });
  test("the branch pile of an open rail counts the rows of its chain", () => {
    const onBranch = (id: string, status: string) => {
      const r = live(id, status);
      (r.t as unknown as { branch: unknown }).branch = { chain: 1 };
      return r;
    };
    const chain = [live("a", "idle"), onBranch("b", "working"), onBranch("c", "needs-input")];
    const piles = railView(chain, { open: true, mergedOpen: true, closedChains: new Set([1]) }).flatMap((i) =>
      i.kind === "pile" ? [[i.what, activity(i.rows.flatMap((r) => flat(r.t)))]] : [],
    );
    expect(piles).toEqual([["branch", { asks: 1, busy: 1, turns: true }]]);
  });
  test("the merged pile of an open rail counts its merged rows", () => {
    const merged = [live("m1", "working", true), live("a", "idle")];
    expect(marks(merged, true, false)).toEqual([["merged", { asks: 0, busy: 1, turns: true }]]);
  });
});
