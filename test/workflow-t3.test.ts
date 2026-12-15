import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { t3Args } from "../workflows/lib/t3.ts";

const LIB = pathToFileURL(join(import.meta.dir, "../workflows/lib/t3.ts")).href;

/** `bin.mjs` plays the T3 server: it starts the helper, which starts it again as the CLI. */
const BIN = `
if (process.argv[2] === "thread") {
  console.log(JSON.stringify({ args: process.argv.slice(2), env: process.env.ELECTRON_RUN_AS_NODE, bun: process.versions.bun !== undefined }));
} else if (process.argv[2] === "fail") {
  process.exit(3);
} else {
  const { t3 } = await import(${JSON.stringify(LIB)});
  const { stdout } = await t3(process.argv[2] === "bad" ? ["fail"] : ["thread", "show", "a b", "--json"]);
  process.stdout.write(stdout);
}
`;

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "workflow t3-"));
  const bin = join(dir, "bin.mjs");
  writeFileSync(bin, BIN);
  return bin;
}

const runners = [
  ["bun", process.execPath],
  ["node", Bun.which("node")],
] as const;

describe("t3Args", () => {
  test("puts the entry first", () => {
    expect(t3Args(["thread", "list"], "/x/bin.mjs", false)).toEqual(["/x/bin.mjs", "thread", "list"]);
  });

  test("gives no entry in a standalone binary", () => {
    expect(t3Args(["thread", "list"], "./t3bin", true)).toEqual(["thread", "list"]);
  });
});

describe.each(runners)("t3 under %s", (name, exe) => {
  test("runs the entry with the args and the env, with no shell", () => {
    expect(exe).toBeTruthy();
    const out = execFileSync(exe!, [setup()], { encoding: "utf8" });
    expect(JSON.parse(out)).toEqual({ args: ["thread", "show", "a b", "--json"], env: "1", bun: name === "bun" });
  }, 30_000);

  test("rejects when the child fails", () => {
    expect(() => execFileSync(exe!, [setup(), "bad"], { stdio: "pipe" })).toThrow();
  }, 30_000);
});

test("t3 rejects, not throws, on a bad argument", async () => {
  const { t3 } = await import("../workflows/lib/t3.ts");
  const failure = await t3(["a\0b"]).then(
    () => null,
    (e: unknown) => e,
  );
  expect(failure).toBeInstanceOf(Error);
}, 30_000);
