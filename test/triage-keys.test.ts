import { expect, test } from "bun:test";

import { PAUSE_KEYS, skipsCard } from "../src/page/triage-keys.tsx";

test("Space and Enter on a focused control do not reach the card, inside or outside it", () => {
  expect(skipsCard(" ", { control: true })).toBe(true);
  expect(skipsCard("Enter", { control: true })).toBe(true);
});

test("Space with no control focused reaches the card", () => {
  expect(skipsCard(" ", { control: false })).toBe(false);
});

test("letters reach the card from a focused control", () => {
  expect(skipsCard("j", { control: true })).toBe(false);
});

test("the Settings panel pauses the Triage keys", () => {
  expect(PAUSE_KEYS.split(", ")).toContain("[data-settings]");
});
