import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { TooltipProvider } from "../src/components/ui/tooltip";
import { HeadNote, RowAge, closedText } from "../src/page/hover-facts";
import { StatusIcon } from "../src/page/status-icon";
import type { ThreadNode } from "../src/shared/tree";

const NOW = Date.parse("2026-11-29T12:00:00Z");

const thread = (id: string, over: Partial<ThreadNode> = {}): ThreadNode =>
  ({ id, title: id, status: "done", phrase: "Done", raw: "idle", since: null, ...over }) as unknown as ThreadNode;

const render = (node: React.ReactNode) => renderToStaticMarkup(<TooltipProvider>{node}</TooltipProvider>);

test("the status icon is named with its tooltip text", () => {
  const t = thread("a", { status: "failed", phrase: "Failed", raw: "error" });
  expect(render(<StatusIcon t={t} />)).toContain('aria-label="Failed · error"');
});

test("the row age is named with the age and its full time", () => {
  const at = NOW - 3 * 3600_000;
  const t = thread("a");
  const html = render(<RowAge t={t} time={{ at, by: { ...t, lastRun: "x" } }} now={NOW} />);
  expect(html).toContain(`aria-label="3h, Last run ${new Date(at).toLocaleString()}"`);
});

test("the row age names the thread that gives the time", () => {
  const at = NOW - 60_000;
  const html = render(<RowAge t={thread("a")} time={{ at, by: thread("b", { title: "Child" }) }} now={NOW} />);
  expect(html).toContain(`Created ${new Date(at).toLocaleString()} · Child"`);
});

test("a closed fold head adds its counts and hover text to its name", () => {
  const ts = [
    ...["a", "b", "c"].map((id) => thread(id)),
    ...["d", "e"].map((id) => thread(id, { status: "working", phrase: "Working" })),
  ];
  const html = render(
    <button type="button">
      Group
      <HeadNote parts={[closedText(ts), "Last run x · a"]} />
    </button>,
  );
  expect(html).toContain(
    '<button type="button">Group<span class="sr-only">, 2 working, 3 done, Last run x · a</span></button>',
  );
});

test("a closed fold with few threads lists each phrase", () => {
  expect(closedText([thread("a"), thread("b", { phrase: "Question" })])).toBe("Done, Question");
});

test("a head with nothing hidden adds no text", () => {
  expect(render(<HeadNote parts={[false, undefined]} />)).toBe("");
});
