import { writeFileSync } from "node:fs";

/**
 * `bun --preload scripts/bench-preload.ts src/server.ts`: counts the `buildTree` and `buildLinearTree` calls of the
 * real server, and writes the counts with the CPU time to the file in `BENCH_STATS` every 500 ms.
 */
import { plugin } from "bun";

type Bench = { builds: number };
const bench: Bench = ((globalThis as { __bench?: Bench }).__bench = { builds: 0 });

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
        cpuUs: process.cpuUsage(),
      }),
    );
  }, 500);
}
