/** The Linear project and milestone of issues from the local Hitome store. Reads files only: the call for the other keys is injected. */
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import * as v from "valibot";

import type { LinearIssue } from "../shared/tree.ts";
import type { LinearResult } from "./linear-api.ts";

/** Two poll rounds of Hitome. */
const MAX_AGE_MS = 240_000;
/** Only such a key goes into a path, so no key leads out of the store. */
const KEY = /^([A-Z][A-Z0-9]+)-\d+$/;

const json = <E extends v.ObjectEntries>(entries: E) => v.pipe(v.string(), v.parseJson(), v.object(entries));
const Me = json({ schema: v.literal(1), rounds: v.object({ linear: v.string() }), pending: v.array(v.string()) });
const Row = json({ identifier: v.pipe(v.string(), v.regex(KEY)), previousIdentifiers: v.array(v.string()) });
/** The twin: the JSON file of one issue. Hitome leaves out a field with no value. */
const Twin = json({
  hitome: v.object({ schema: v.literal(1), complete: v.literal(true) }),
  project: v.nullish(v.object({ id: v.string(), name: v.string(), url: v.string() }), null),
  projectMilestone: v.nullish(
    v.object({ id: v.string(), name: v.string(), targetDate: v.nullish(v.string(), null) }),
    null,
  ),
});

/** Null for a file that is missing or that cannot be read. */
const read = (file: string): Promise<string | null> =>
  Bun.file(file)
    .text()
    .catch(() => null);

/** The current key of each of `keys` that is an old key of an issue in the store. */
async function currentKeys(root: string, keys: Set<string>): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const team of await readdir(join(root, "linear")).catch(() => []))
    for (const line of ((await read(join(root, "linear", team, "index.jsonl"))) ?? "").split("\n")) {
      const row = v.safeParse(Row, line);
      if (!row.success) continue;
      for (const old of row.output.previousIdentifiers) if (keys.has(old)) found.set(old, row.output.identifier);
    }
  return found;
}

/** The answers of the store. A key that it does not know, or that can be too old, is absent. */
async function readStore(root: string, keys: string[], now: number): Promise<Map<string, LinearIssue>> {
  const data = new Map<string, LinearIssue>();
  const me = v.safeParse(Me, await read(join(root, "me.json")));
  if (!me.success || !(Math.abs(now - Date.parse(me.output.rounds.linear)) <= MAX_AGE_MS)) return data;
  const pending = new Set(me.output.pending);

  /** Keeps the twin of `current` as the answer for `key`, when it is good. Returns whether the twin file exists. */
  const answer = async (key: string, current: string): Promise<boolean> => {
    const path = `linear/${KEY.exec(current)?.[1]}/${current}`;
    const text = await read(join(root, `${path}.json`));
    const twin = v.safeParse(Twin, text);
    if (twin.success && !pending.has(path))
      data.set(key, { project: twin.output.project, milestone: twin.output.projectMilestone });
    return text !== null;
  };

  const missing = new Set<string>();
  await Promise.all(
    keys.map(async (k) => {
      if (KEY.test(k) && !(await answer(k, k))) missing.add(k);
    }),
  );
  if (missing.size > 0) await Promise.all([...(await currentKeys(root, missing))].map(([old, k]) => answer(old, k)));
  return data;
}

/** Answers from the Hitome store, and asks `fallback` only for the keys that the store does not answer. */
export function hitomeLinear(
  fallback: (apiKey: string, keys: string[]) => Promise<LinearResult>,
  root = join(homedir(), ".local/share/hitome"),
  now = Date.now,
) {
  return async (apiKey: string, keys: string[]): Promise<LinearResult> => {
    const data = await readStore(root, keys, now());
    const rest = keys.filter((k) => !data.has(k));
    if (rest.length === 0) return { status: "ok", data };
    const res = await fallback(apiKey, rest);
    return { ...res, data: new Map([...data, ...(res.data ?? [])]) };
  };
}
