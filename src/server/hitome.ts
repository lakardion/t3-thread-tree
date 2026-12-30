/**
 * Linear issues and PRs from the local Hitome store.
 * Reads files only: the call for what the store does not answer is injected.
 */
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import * as v from "valibot";

import type { LinearIssue } from "../shared/tree.ts";
import type { LinearResult } from "./linear-api.ts";
import type { Ref } from "./pr-store.ts";
import { decodeActivity } from "./t3.ts";

const ROOT = join(homedir(), ".local/share/hitome");
/** Two poll rounds of Hitome. */
const MAX_AGE_MS = 240_000;
/** The same for a PR that is not in a list of `me.json`. */
const REST_MAX_AGE_MS = 600_000;
/** Only such a key goes into a path, so no key leads out of the store. */
const KEY = /^([A-Z][A-Z0-9]+)-\d+$/;
/** The same for the `owner/name` of a repository. */
const REPO = /^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/;

const json = <E extends v.ObjectEntries>(entries: E) => v.pipe(v.string(), v.parseJson(), v.object(entries));
const Me = json({ schema: v.literal(1), rounds: v.object({ linear: v.string() }), pending: v.array(v.string()) });
const Row = json({ identifier: v.pipe(v.string(), v.regex(KEY)), previousIdentifiers: v.array(v.string()) });
const Good = v.object({ schema: v.literal(1), complete: v.literal(true) });
/** The twin: the JSON file of one issue. Hitome leaves out a field with no value. */
const Twin = json({
  hitome: Good,
  project: v.nullish(v.object({ id: v.string(), name: v.string(), url: v.string() }), null),
  projectMilestone: v.nullish(
    v.object({ id: v.string(), name: v.string(), targetDate: v.nullish(v.string(), null) }),
    null,
  ),
});

const PrList = v.array(v.object({ path: v.optional(v.string()) }));
/** The PR part of `me.json`, apart from `Me`, so that a change of the lists cannot stop the Linear reader. */
const PrMe = json({
  schema: v.literal(1),
  rounds: v.object({ githubMine: v.optional(v.string()), githubRest: v.optional(v.string()) }),
  pending: v.array(v.string()),
  authored: PrList,
  reviewRequested: PrList,
  watched: PrList,
});
const Actor = v.object({ login: v.string(), __typename: v.string() });
const PrTwin = json({
  hitome: Good,
  updatedAt: v.string(),
  labels: v.array(v.object({ name: v.string(), color: v.string() })),
  autoMergeRequest: v.optional(v.unknown()),
  isInMergeQueue: v.optional(v.boolean(), false),
  stack: v.optional(v.unknown()),
  author: v.optional(Actor),
  reviewThreads: v.array(
    v.object({
      isResolved: v.boolean(),
      comments: v.array(v.object({ isMinimized: v.boolean(), author: v.optional(Actor) })),
    }),
  ),
});
type PrTwin = v.InferOutput<typeof PrTwin>;

/** Whether a round is at most `max` ms from `now`. False for no round and for a bad time. */
const fresh = (round: string | undefined, max: number, now: number) => Math.abs(now - Date.parse(round ?? "")) <= max;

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
  if (!me.success || !fresh(me.output.rounds.linear, MAX_AGE_MS, now)) return data;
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
  root = ROOT,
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

/** The twin of a PR. Null when it is absent, can be too old, or is older than the snapshot time `updatedAt`. */
async function readPr(root: string, ref: Ref, updatedAt: string, now: number): Promise<PrTwin | null> {
  if (ref.host !== "github.com" || !REPO.test(ref.repository)) return null;
  const me = v.safeParse(PrMe, await read(join(root, "me.json")));
  if (!me.success) return null;
  const { rounds, pending, authored, reviewRequested, watched } = me.output;
  const path = `github/${ref.repository}/${ref.number}`;
  /** Hitome compares owners and repositories without letter case. */
  const key = path.toLowerCase();
  if (pending.some((p) => p.toLowerCase() === key)) return null;
  const mine = [...authored, ...reviewRequested, ...watched].some((p) => p.path?.toLowerCase() === `${key}.md`);
  const [round, max] = mine ? [rounds.githubMine, MAX_AGE_MS] : [rounds.githubRest, REST_MAX_AGE_MS];
  if (!fresh(round, max, now)) return null;
  const twin = v.safeParse(PrTwin, await read(join(root, `${path}.json`)));
  if (!twin.success) return null;
  /** An empty snapshot time passes. A bad time does not. */
  const current = !updatedAt || Date.parse(twin.output.updatedAt) >= Date.parse(updatedAt);
  return current ? twin.output : null;
}

/** Answers from the PR twin, and asks `fallback` when there is no good twin or when `decode` gives null. */
export function hitomePr<T>(
  decode: (twin: PrTwin) => T | null,
  fallback: (ref: Ref) => Promise<T>,
  root = ROOT,
  now = Date.now,
) {
  return async (ref: Ref, updatedAt: string): Promise<T> => {
    const twin = await readPr(root, ref, updatedAt, now());
    return (twin && decode(twin)) ?? fallback(ref);
  };
}

/**
 * The values of `decodeDetail` that the tree keeps.
 * Null when the auto-merge request can be the one of a higher layer.
 */
export function twinDetail({ labels, autoMergeRequest, isInMergeQueue, stack, updatedAt }: PrTwin) {
  const requested = autoMergeRequest !== undefined;
  if (stack !== undefined && requested && !isInMergeQueue) return null;
  return { value: { labels, autoMerge: requested || isInMergeQueue }, updatedAt };
}

/**
 * The value of `decodeActivity`, from the twin in the shape of the T3 answer.
 * T3 leaves out minimized comments. It gives no name for a GitHub comment, so the login shows for both.
 */
export const twinComments = ({ author, reviewThreads }: PrTwin) => ({
  value: decodeActivity({
    author,
    reviewThreads: reviewThreads.map((t) => ({
      isResolved: t.isResolved,
      comments: t.comments
        .filter((c) => !c.isMinimized)
        .map(({ author: a }) => ({
          author: a && { login: a.login, isBot: a.__typename === "Bot" },
        })),
    })),
  }),
});
