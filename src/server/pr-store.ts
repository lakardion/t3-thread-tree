/** One value per PR, one fetch per snapshot change. Holds state but no socket: the call is injected. */
import type { Pr, Thread } from "./t3.ts";

export type Ref = { projectId: string; host: string; repository: string; number: number };
/** `updatedAt` is the snapshot time the value reflects. Without it, the stale retry does not run. */
type Answer<T> = { value: T; updatedAt?: string };
type Item = { key: string; retry: boolean };

const MAX_CALLS = 4;
const STALE_RETRY_MS = 60_000;

const keyOf = (p: Pr) => `${p.host} ${p.repository} ${p.n}`;
/** Epoch ms; an empty time sorts before any real one. */
const time = (s: string) => (s ? Date.parse(s) : -Infinity);

export function prStore<T>(opts: {
  /**
   * `updatedAt` is the snapshot time of the call. Resolves `"dropped"` for a call lost to a socket close; rejects for a
   * failed call.
   */
  fetch: (ref: Ref, updatedAt: string) => Promise<Answer<T> | "dropped">;
  /** What `of` holds before the first answer. A first answer equal to it is no change. */
  empty: T;
  onChange: () => void;
  later?: (fn: () => void, ms: number) => unknown;
}) {
  const later = opts.later ?? setTimeout;
  const values = new Map<string, T>();
  /** Snapshot `updatedAt` of the last answer, also a failed one. */
  const seen = new Map<string, string>();
  let latest = new Map<string, { ref: Ref; updatedAt: string }>();
  const inFlight = new Set<string>();
  const queue: Item[] = [];
  let active = false;

  const enqueue = (key: string, retry = false) => {
    if (inFlight.has(key)) return;
    const queued = queue.find((q) => q.key === key);
    if (!queued) queue.push({ key, retry });
    else if (!retry) queued.retry = false;
  };

  const canStart = () => active && inFlight.size < MAX_CALLS && queue.length > 0;

  const pump = () => {
    while (canStart()) {
      const { key, retry } = queue.shift()!;
      const entry = latest.get(key);
      if (!entry) continue;
      const started = entry.updatedAt;
      inFlight.add(key);
      opts.fetch(entry.ref, started).then(
        (res) => done(key, started, retry, res),
        () => done(key, started, retry, null),
      );
    }
  };

  const done = (key: string, started: string, retry: boolean, res: Answer<T> | "dropped" | null) => {
    inFlight.delete(key);
    if (res !== "dropped") {
      seen.set(key, started);
      if (res) {
        if (JSON.stringify(res.value) !== JSON.stringify(values.get(key) ?? opts.empty)) {
          values.set(key, res.value);
          opts.onChange();
        }
        if (!retry && res.updatedAt !== undefined && time(res.updatedAt) < time(started))
          later(() => {
            enqueue(key, true);
            pump();
          }, STALE_RETRY_MS);
      }
      if (latest.has(key) && latest.get(key)!.updatedAt !== started) enqueue(key);
    }
    pump();
  };

  return {
    sync(threads: Iterable<Thread>, on: boolean) {
      active = on;
      latest = new Map();
      for (const t of threads) {
        if (t.parentThreadId || t.sideChat || t.gone || t.settledAt) continue;
        for (const p of t.prs) {
          if (!p.host || !p.repository || p.state !== "open" || p.source === "stack" || p.source === "stack-dismissed")
            continue;
          const key = keyOf(p);
          const prev = latest.get(key);
          if (!prev || time(p.updatedAt) > time(prev.updatedAt))
            latest.set(key, {
              ref: { projectId: t.projectId, host: p.host, repository: p.repository, number: p.n },
              updatedAt: p.updatedAt,
            });
        }
      }
      if (active) for (const [key, { updatedAt }] of latest) if (seen.get(key) !== updatedAt) enqueue(key);
      pump();
    },
    of: (p: Pr): T | undefined => values.get(keyOf(p)),
  };
}
