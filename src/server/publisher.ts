/**
 * Owns when the server pushes a tree and what each subscriber gets. Changes coalesce: a flush runs `waitMs` after the
 * last change, and never later than `maxWaitMs` after the first one. A flush builds each config key once. A subscriber
 * whose tree did not change gets a `ping` event, not the JSON again.
 */
export function publisher<C, X, T>(o: {
  /** The cache key of a subscriber config. */
  keyOf: (c: C) => string;
  /** Runs once per flush, before any build: the shared work of the flush. */
  prepare: () => X;
  /** The tree of one config. `x` is unset for a snapshot outside a flush. */
  build: (c: C, x?: X) => T;
  /** The config whose tree `background` gets on each flush, also with no subscriber. */
  base: C;
  /** Runs on each flush with the `base` tree, before the subscribers get theirs. */
  background: (t: T) => void;
  waitMs?: number;
  maxWaitMs?: number;
  /** Runs `fn` after `ms`. Returns the cancel function. */
  later?: (fn: () => void, ms: number) => () => void;
  now?: () => number;
}) {
  const waitMs = o.waitMs ?? 150;
  const maxWaitMs = o.maxWaitMs ?? 1000;
  const now = o.now ?? Date.now;
  const later =
    o.later ??
    ((fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    });
  const subscribers = new Map<{ c: C; send: (data: string, event?: string) => void }, string>();
  let cancel: (() => void) | undefined;
  let firstAt: number | undefined;

  function flush() {
    cancel?.();
    cancel = firstAt = undefined;
    const x = o.prepare();
    const memo = new Map<string, { tree: T; json?: string }>();
    const get = (c: C) => {
      const key = o.keyOf(c);
      let hit = memo.get(key);
      if (!hit) memo.set(key, (hit = { tree: o.build(c, x) }));
      return hit;
    };
    o.background(get(o.base).tree);
    for (const [sub, last] of subscribers) {
      const hit = get(sub.c);
      hit.json ??= JSON.stringify(hit.tree);
      /** The payload is not empty: `EventSource` drops an event with no data. */
      if (hit.json === last) sub.send("1", "ping");
      else {
        sub.send(hit.json);
        subscribers.set(sub, hit.json);
      }
    }
  }

  return {
    /** Flushes after `waitMs` of quiet, and never later than `maxWaitMs` after the first pending call. */
    invalidate() {
      cancel?.();
      const t = now();
      firstAt ??= t;
      cancel = later(flush, Math.min(waitMs, Math.max(0, firstAt + maxWaitMs - t)));
    },
    /** Flushes now and cancels a pending flush. */
    flush,
    /** Sends the full snapshot at once, then each changed tree. Returns the unsubscribe function. */
    subscribe(c: C, send: (data: string, event?: string) => void) {
      const sub = { c, send };
      const json = JSON.stringify(o.build(c));
      send(json);
      subscribers.set(sub, json);
      return () => void subscribers.delete(sub);
    },
  };
}
