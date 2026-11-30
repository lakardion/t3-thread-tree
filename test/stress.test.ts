import { describe, expect, test } from "bun:test";

import { stressConfig, stressData, stressStep, type StressConfig } from "../scripts/stress.ts";
import { computeStacks } from "../src/server/build-tree.ts";
import { decodeThread } from "../src/server/t3.ts";

const NOW = Date.parse("2026-11-12T08:00:00.000Z");
const cfg = (over: Partial<StressConfig> = {}): StressConfig => ({
  live: 50,
  settled: 400,
  stacks: 0.16,
  pushMs: 1000,
  churn: false,
  seed: 1,
  ...over,
});

describe("stressConfig", () => {
  test("is null without STRESS_LIVE", () => {
    expect(stressConfig({})).toBeNull();
    expect(stressConfig({ STRESS_SETTLED: "10" })).toBeNull();
  });

  test("reads the knobs and their defaults", () => {
    expect(stressConfig({ STRESS_LIVE: "7" })).toEqual({
      live: 7,
      settled: 0,
      stacks: 0,
      pushMs: 1000,
      churn: false,
      seed: 1,
    });
    expect(
      stressConfig({
        STRESS_LIVE: "50",
        STRESS_SETTLED: "1300",
        STRESS_STACKS: "0.16",
        STRESS_PUSH_MS: "250",
        STRESS_CHURN: "1",
        STRESS_SEED: "9",
      }),
    ).toEqual({ live: 50, settled: 1300, stacks: 0.16, pushMs: 250, churn: true, seed: 9 });
  });
});

describe("stressData", () => {
  test("the same seed gives the same data", () => {
    expect(JSON.stringify(stressData(cfg(), NOW))).toBe(JSON.stringify(stressData(cfg(), NOW)));
    expect(JSON.stringify(stressData(cfg({ seed: 2 }), NOW))).not.toBe(JSON.stringify(stressData(cfg(), NOW)));
  });

  test("the live and settled counts match the knobs", () => {
    const { threads } = stressData(cfg(), NOW);
    expect(threads.filter((t) => !t.settledAt)).toHaveLength(50);
    expect(threads.filter((t) => t.settledAt)).toHaveLength(400);
  });

  test("8 projects, 2 repos, each repo shared by several projects", () => {
    const { projects } = stressData(cfg(), NOW);
    expect(projects).toHaveLength(8);
    const repos = projects.map((p) => `${p.repositoryIdentity.owner}/${p.repositoryIdentity.name}`);
    expect(new Set(repos).size).toBe(2);
  });

  test("live threads spread over the projects with mixed status", () => {
    const { threads } = stressData(cfg({ live: 200, settled: 0 }), NOW);
    expect(new Set(threads.map((t) => t.projectId)).size).toBeGreaterThan(4);
    expect(new Set(threads.map((t) => t.status)).size).toBeGreaterThan(2);
    expect(threads.some((t) => t.pendingRuntimeRequest)).toBe(true);
  });

  test("the stacked share is within 5% of the knob", () => {
    for (const stacks of [0.16, 0.25]) {
      const { threads } = stressData(cfg({ live: 500, settled: 1500, stacks }), NOW);
      const share = threads.filter((t) => t.pullRequests.length > 0).length / threads.length;
      expect(Math.abs(share - stacks)).toBeLessThanOrEqual(0.05);
    }
  });

  test("no stacks when the knob is 0", () => {
    const { threads } = stressData(cfg({ stacks: 0 }), NOW);
    expect(threads.every((t) => t.pullRequests.length === 0)).toBe(true);
  });

  test("disjoint stacks share one repo", () => {
    const { threads } = stressData(cfg({ live: 200, settled: 800, stacks: 0.25 }), NOW);
    const decoded = threads.map((t) => decodeThread(t)!);
    const stacks = computeStacks(decoded);
    const numbers = new Set(threads.flatMap((t) => t.pullRequests.map((p) => p.stack.number)));
    expect(stacks).toHaveLength(numbers.size);
    const perRepo = Map.groupBy(
      threads.flatMap((t) => t.pullRequests.map((p) => [p.repository, p.stack.number] as const)),
      ([repo]) => repo,
    );
    expect([...perRepo.values()].some((rows) => new Set(rows.map(([, n]) => n)).size >= 2)).toBe(true);
    for (const st of stacks) expect(st.order.length).toBeGreaterThanOrEqual(2);
  });

  test("every raw thread decodes", () => {
    const { threads } = stressData(cfg({ stacks: 0.25 }), NOW);
    for (const t of threads) expect(decodeThread(t)?.id).toBe(t.id);
  });
});

describe("stressStep", () => {
  test("the default step changes one live thread and marks its title", () => {
    const data = stressData(cfg(), NOW);
    const before = data.threads.map((t) => JSON.stringify(t));
    const changed = stressStep(data, 7);
    expect(changed).toHaveLength(1);
    expect(changed[0].title).toContain(" · #7");
    expect(changed[0].settledAt).toBeNull();
    const after = data.threads.filter((t, i) => JSON.stringify(t) !== before[i]);
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(changed[0].id);
  });

  test("a later step replaces the earlier marker", () => {
    const data = stressData(cfg({ live: 3, settled: 0 }), NOW);
    for (let i = 1; i <= 100; i++) stressStep(data, i);
    for (const t of data.threads) expect(t.title.match(/ · #/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  test("a step moves updatedAt forward", () => {
    const data = stressData(cfg(), NOW);
    const [t] = stressStep(data, 1);
    expect(Date.parse(t.updatedAt)).toBeGreaterThan(NOW);
  });

  test("the churn step alternates adding a thread and settling one", () => {
    const data = stressData(cfg({ churn: true }), NOW);
    const live = () => data.threads.filter((t) => !t.settledAt).length;
    const total = data.threads.length;
    expect(live()).toBe(50);
    const [added] = stressStep(data, 1);
    expect(data.threads).toHaveLength(total + 1);
    expect(added.settledAt).toBeNull();
    expect(added.title).toContain(" · #1");
    expect(live()).toBe(51);
    const [settled] = stressStep(data, 2);
    expect(data.threads).toHaveLength(total + 1);
    expect(settled.settledAt).not.toBeNull();
    expect(settled.title).toContain(" · #2");
    expect(live()).toBe(50);
    expect(decodeThread(added)?.id).toBe(added.id);
  });
});
