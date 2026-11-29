import { expect, test } from "bun:test";

import { skipsCard } from "../src/page/triage-keys.tsx";

test("Space and Enter on a focused control outside the card do not reach the card", () => {
  expect(skipsCard(" ", { control: true, inCard: false })).toBe(true);
  expect(skipsCard("Enter", { control: true, inCard: false })).toBe(true);
});

test("Space with focus on the body or in the card reaches the card", () => {
  expect(skipsCard(" ", { control: false, inCard: false })).toBe(false);
  expect(skipsCard(" ", { control: true, inCard: true })).toBe(false);
});

test("letters reach the card from a control outside it", () => {
  expect(skipsCard("j", { control: true, inCard: false })).toBe(false);
});
