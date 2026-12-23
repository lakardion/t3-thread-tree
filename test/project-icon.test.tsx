import { expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { ProjectIcon, ProjectIcons } from "../src/page/project-icon";

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<ProjectIcons value={{ a: "/project-icon?id=a&v=1" }}>{node}</ProjectIcons>);

test("a project in the context shows its image", () => {
  expect(render(<ProjectIcon name="Alpha" id="a" />)).toContain('<img src="/project-icon?id=a&amp;v=1"');
});

test("a project with no image shows the monogram", () => {
  const html = render(<ProjectIcon name="Beta" id="b" />);
  expect([html.includes("<img"), html.includes("<svg")]).toEqual([false, true]);
});

test("src wins over the context", () => {
  expect(render(<ProjectIcon name="Alpha" id="a" src="/x.png" />)).toContain('src="/x.png"');
});

test("no project shows the ghost", () => {
  expect(render(<ProjectIcon name="No project" id="a" />)).not.toContain("<img");
});
