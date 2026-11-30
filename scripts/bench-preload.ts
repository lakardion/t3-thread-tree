import { writeFileSync } from "node:fs";

/**
 * `bun --preload scripts/bench-preload.ts src/server.ts`: counts the `buildTree` and `buildLinearTree` calls of the
 * real server and times each `liveLinks` call (the cost of the links sync). It writes the count, the times and the
 * CPU time to the file in `BENCH_STATS` every 500 ms.
 */
import { plugin } from "bun";

type Bench = { builds: number; linkMs: number[] };
const bench: Bench = ((globalThis as { __bench?: Bench }).__bench = { builds: 0, linkMs: [] });

const HOOKS = ["buildTree", "buildLinearTree"] as const;

plugin({
  name: "bench build counter",
  setup(build) {
    build.onLoad({ filter: /\/src\/server\/build-tree\.ts$/ }, async ({ path }) => {
      let contents = await Bun.file(path).text();
      for (const name of HOOKS) {
        const head = `export const ${name} = (input: BuildInput, rules: RuleId[]) =>`;
        if (!contents.includes(head)) throw new Error(`Missing bench hook: ${head}`);
        contents = contents.replace(head, `const raw_${name} = (input: BuildInput, rules: RuleId[]) =>`);
        contents += `\nexport const ${name} = (input: BuildInput, rules: RuleId[]) => (
  (globalThis as unknown as { __bench: { builds: number } }).__bench.builds++, raw_${name}(input, rules));\n`;
      }
      const links = "export function liveLinks(threads: Iterable<Thread>, stored: Links): Links {";
      if (!contents.includes(links)) throw new Error(`Missing bench hook: ${links}`);
      contents = contents.replace(links, "function raw_liveLinks(threads: Iterable<Thread>, stored: Links): Links {");
      contents += `\nexport const liveLinks = (threads: Iterable<Thread>, stored: Links) => {
  const start = performance.now();
  try {
    return raw_liveLinks(threads, stored);
  } finally {
    (globalThis as unknown as { __bench: { linkMs: number[] } }).__bench.linkMs.push(performance.now() - start);
  }
};\n`;
      return { contents, loader: "ts" };
    });
  },
});

const file = process.env.BENCH_STATS;
if (file) {
  setInterval(() => {
    writeFileSync(
      file,
      JSON.stringify({
        at: Date.now(),
        builds: bench.builds,
        linkMs: bench.linkMs,
        cpuUs: process.cpuUsage(),
      }),
    );
  }, 500);
}
