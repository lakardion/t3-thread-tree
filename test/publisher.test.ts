import { describe, expect, test } from "bun:test";

import { publisher } from "../src/server/publisher.ts";

type Cfg = { k: string };

/** A fake clock: `later` queues timers, `tick` runs them in time order. */
function clock() {
  let t = 0;
  const timers: { at: number; fn: () => void; live: boolean }[] = [];
  return {
    now: () => t,
    later: (fn: () => void, ms: number) => {
      const timer = { at: t + ms, fn, live: true };
      timers.push(timer);
      return () => void (timer.live = false);
    },
    tick(ms: number) {
      const end = t + ms;
      for (;;) {
        const next = timers.filter((x) => x.live && x.at <= end).toSorted((a, b) => a.at - b.at)[0];
        if (!next) break;
        next.live = false;
        t = next.at;
        next.fn();
      }
      t = end;
    },
  };
}

function setup() {
  const c = clock();
  const log = { prepare: 0, builds: [] as string[], background: [] as string[], flushAt: [] as number[] };
  let value = 0;
  let throwing = false;
  const pub = publisher<Cfg, number, string>({
    keyOf: (cfg) => cfg.k,
    prepare: () => {
      log.prepare++;
      log.flushAt.push(c.now());
      if (throwing) throw new Error("boom");
      return log.prepare;
    },
    build: (cfg) => {
      log.builds.push(cfg.k);
      return `${cfg.k}:${value}`;
    },
    base: { k: "base" },
    background: (t) => log.background.push(t),
    later: c.later,
    now: c.now,
  });
  return {
    c,
    pub,
    log,
    set: (v: number) => (value = v),
    fail: (v: boolean) => (throwing = v),
  };
}

type Sent = [string, string | undefined];
const sink = () => {
  const sent: Sent[] = [];
  return { sent, send: (d: string, e?: string) => void sent.push([d, e]) };
};

describe("publisher", () => {
  test("one invalidate flushes once after 150 ms", () => {
    const s = setup();
    s.pub.invalidate();
    s.c.tick(149);
    expect(s.log.prepare).toBe(0);
    s.c.tick(1);
    expect(s.log.prepare).toBe(1);
    s.c.tick(5000);
    expect(s.log.prepare).toBe(1);
  });

  test("steady calls never postpone a flush past 1 s", () => {
    const s = setup();
    for (let ms = 0; ms < 5000; ms += 50) {
      s.pub.invalidate();
      s.c.tick(50);
    }
    expect(s.log.prepare).toBeGreaterThanOrEqual(5);
    expect(s.log.flushAt[0]).toBeLessThanOrEqual(1000);
    const gaps = s.log.flushAt.slice(1).map((at, i) => at - s.log.flushAt[i]);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1000);
  });

  test("flush runs at once and cancels the pending timer", () => {
    const s = setup();
    s.pub.invalidate();
    s.pub.flush();
    expect(s.log.prepare).toBe(1);
    s.c.tick(1000);
    expect(s.log.prepare).toBe(1);
  });

  test("a flush builds each key once and prepares once", () => {
    const s = setup();
    const a1 = sink();
    const a2 = sink();
    const b = sink();
    const base = sink();
    s.pub.subscribe({ k: "a" }, a1.send);
    s.pub.subscribe({ k: "a" }, a2.send);
    s.pub.subscribe({ k: "b" }, b.send);
    s.pub.subscribe({ k: "base" }, base.send);
    s.log.builds.length = 0;
    s.set(1);
    s.pub.flush();
    expect(s.log.prepare).toBe(1);
    expect(s.log.builds.toSorted()).toEqual(["a", "b", "base"]);
    expect(a1.sent.at(-1)).toEqual([JSON.stringify("a:1"), undefined]);
    expect(a2.sent.at(-1)).toEqual([JSON.stringify("a:1"), undefined]);
  });

  test("with no subscriber a flush still prepares, builds the base and runs background", () => {
    const s = setup();
    s.pub.flush();
    expect(s.log.prepare).toBe(1);
    expect(s.log.builds).toEqual(["base"]);
    expect(s.log.background).toEqual(["base:0"]);
  });

  test("an unchanged tree sends a ping, a changed tree sends the JSON", () => {
    const s = setup();
    const a = sink();
    s.pub.subscribe({ k: "a" }, a.send);
    s.pub.flush();
    expect(a.sent.at(-1)).toEqual(["1", "ping"]);
    s.set(2);
    s.pub.flush();
    expect(a.sent.at(-1)).toEqual([JSON.stringify("a:2"), undefined]);
  });

  test("subscribe sends the snapshot at once; unsubscribe stops sends", () => {
    const s = setup();
    const a = sink();
    const off = s.pub.subscribe({ k: "a" }, a.send);
    expect(a.sent).toEqual([[JSON.stringify("a:0"), undefined]]);
    off();
    s.set(3);
    s.pub.flush();
    expect(a.sent.length).toBe(1);
  });

  test("a flush whose prepare throws does not block a later flush", () => {
    const s = setup();
    s.fail(true);
    s.pub.invalidate();
    expect(() => s.c.tick(150)).toThrow("boom");
    s.fail(false);
    s.pub.invalidate();
    s.c.tick(150);
    expect(s.log.prepare).toBe(2);
    expect(s.log.builds).toEqual(["base"]);
  });
});
