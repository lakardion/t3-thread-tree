import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { TooltipProvider } from "../src/components/ui/tooltip.tsx";
import { FoldMarks, marksText } from "../src/page/fold-marks.tsx";

const render = (asks: number, busy: number, turns: boolean) =>
  renderToStaticMarkup(
    <TooltipProvider>
      <FoldMarks asks={asks} busy={busy} turns={turns} />
    </TooltipProvider>,
  );

test("no marks give no output", () => expect(render(0, 0, false)).toBe(""));

test("the loader class is set only when a thread works", () => {
  expect(render(0, 2, true)).toContain("ongoing");
  expect(render(0, 2, false)).not.toContain("ongoing");
  expect(render(1, 0, true)).not.toContain("ongoing");
});

test("each mark shows only with a count, with a real space before the words", () => {
  expect(render(1, 0, false)).toContain("1 <span");
  expect(render(1, 0, false)).not.toContain("working");
  expect(render(0, 3, false)).not.toContain("needs input");
});

test("the text names both marks", () => {
  expect(marksText({ asks: 1, busy: 2 })).toBe("1 needs input, 2 working");
  expect(marksText({ asks: 0, busy: 0 })).toBe("");
});
