import { expect, test } from "bun:test";

import { crashThread, errorText } from "../src/page/crash.tsx";

test("errorText keeps the message once", () => {
  const e = new TypeError("bad");
  e.stack = "TypeError: bad\n    at App";
  expect(errorText(e)).toBe("TypeError: bad\n    at App");
  e.stack = "App@file:1";
  expect(errorText(e)).toBe("TypeError: bad\nApp@file:1");
  expect(errorText("text")).toBe("text");
});

test("crashThread has a short one-line title and the full error", () => {
  const text = `Error: ${"x".repeat(200)}\n    at Row\n\nComponent stack:\n    at Row`;
  const { title, message } = crashThread(text, true);
  expect(title).toHaveLength("Crash: ".length + 80);
  expect(message).toContain(text);
  expect(message).toContain("crash.log");
  expect(crashThread(text, false).message).not.toContain("crash.log");
});
