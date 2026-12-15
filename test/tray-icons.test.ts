import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/** The widths in the ICO directory; a stored width of 0 means 256. */
const widths = (file: string): number[] => {
  const b = readFileSync(new URL(`../assets/${file}`, import.meta.url));
  return Array.from({ length: b.readUInt16LE(4) }, (_, i) => b.readUInt8(6 + i * 16) || 256);
};

describe("tray icons", () => {
  for (const file of ["tray.ico", "tray-dot.ico"])
    test(`${file} has the frames 16, 20, 24 and 32`, () => expect(widths(file)).toEqual([16, 20, 24, 32]));
});
