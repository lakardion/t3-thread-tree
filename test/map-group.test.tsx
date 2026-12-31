import { describe, expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { TooltipProvider } from "../src/components/ui/tooltip.tsx";
import { MapGroup, railGroups, railRuns } from "../src/page/map-group.tsx";
import type { ThreadNode } from "../src/shared/tree.ts";

const node = (id: string, rail?: string) =>
  ({ id, title: id, key: null, children: [], rail: rail ? { id: rail } : undefined }) as unknown as ThreadNode;
const ids = (runs: ThreadNode[][]) => runs.map((r) => r.map((c) => c.id));

describe("railRuns", () => {
  test("consecutive rows with one rail id share a run", () =>
    expect(ids(railRuns([node("a", "s1"), node("b", "s1")]))).toEqual([["a", "b"]]));

  test("a row with no rail breaks a run", () =>
    expect(ids(railRuns([node("a", "s1"), node("x"), node("b", "s1")]))).toEqual([["a"], ["x"], ["b"]]));

  test("two rail ids give two runs", () =>
    expect(ids(railRuns([node("a", "s1"), node("b", "s2")]))).toEqual([["a"], ["b"]]));

  test("a single rail row stays a run of one", () => expect(ids(railRuns([node("a", "s1")]))).toEqual([["a"]]));
});

describe("railGroups", () => {
  test("one stack group per member, under the parent id", () => {
    const run = [node("a", "s1"), node("b", "s1")];
    const groups = railGroups("p", run);
    expect(groups.map((g) => g.id)).toEqual(["p:a", "p:b"]);
    expect(groups.every((g) => g.kind === "stack")).toBe(true);
    expect(groups[0].threads).toEqual([run[0]]);
  });
});

const member = (id: string, status: string, over: Partial<ThreadNode> = {}) =>
  ({ id, title: id, status, settled: false, prs: [], children: [], ...over }) as unknown as ThreadNode;

const render = (children: ThreadNode[], open: boolean, header = false) => {
  const t = {
    ...member("root", "done"),
    children,
    map: { name: "Group", root: true, header, key: null },
  } as unknown as ThreadNode;
  return renderToStaticMarkup(
    <TooltipProvider>
      <MapGroup
        t={t}
        open={open}
        toggle={() => {}}
        section={null}
        liRef={null}
        Row={({ summary }) => <li data-row>{summary}</li>}
        Rail={() => null}
      />
    </TooltipProvider>,
  );
};

describe("marks of a closed group", () => {
  const nested = [
    member("a", "working", { children: [member("b", "starting")] }),
    member("q", "needs-input"),
    member("c", "done"),
  ];

  test("a closed group shows both marks, counted at any depth", () => {
    const html = render(nested, false);
    expect(html).toContain('title="1 needs input"');
    expect(html).toContain('title="2 working"');
    expect(html).toContain("ongoing");
  });

  test("an open group shows none", () => {
    const html = render(nested, true);
    expect(html).not.toContain("working");
    expect(html).not.toContain("needs input");
  });

  test("settled and done members show none", () =>
    expect(render([member("a", "working", { settled: true }), member("b", "done")], false)).not.toContain("working"));

  test("a blocked member counts but does not turn the loader", () => {
    const html = render([member("a", "blocked")], false);
    expect(html).toContain('title="1 working"');
    expect(html).not.toContain("ongoing");
  });

  test("a Map header shows the marks and their screen reader text only when closed", () => {
    const closed = render(nested, false, true);
    expect(closed).toContain('title="2 working"');
    expect(closed).toContain(", 1 needs input, 2 working</span>");
    const open = render(nested, true, true);
    expect(open).not.toContain("working");
    expect(open).not.toContain("needs input");
  });
});
