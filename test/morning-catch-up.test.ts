import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { entryFile } from "../scripts/install-workflows.ts";
import { addImports, resolveEntries, scanSettings } from "../src/server/workflow-start.ts";

describe("workflow source scan", () => {
  const read = (path: string) =>
    readFileSync(new URL(`../workflows/${path.replace(/^t3-thread-tree\//, "")}`, import.meta.url), "utf8");
  const files = addImports(
    resolveEntries([{ source: entryFile("morning-catch-up.ts"), workflows: ["morning-catch-up@1"] }], read),
    read,
  );

  test("names the pause-schedule and extra-prompt settings", () => {
    expect(scanSettings(files).get("morning-catch-up")).toEqual([
      { key: "settings/morning-catch-up/pause-schedule", field: "pause-schedule", type: "boolean" },
      { key: "settings/morning-catch-up/extra-prompt", field: "extra-prompt", type: "string" },
    ]);
  });
});
