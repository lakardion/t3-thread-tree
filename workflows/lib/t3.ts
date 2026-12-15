import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

/** Not static: Bun has no `node:sea`. */
const isStandalone = () => process.getBuiltinModule("node:sea")?.isSea() ?? false;

/** The arguments for `process.execPath`: the entry of this process and then `args`. A standalone binary is the CLI itself, so it has no entry. */
export const t3Args = (args: string[], entry = process.argv[1], standalone = isStandalone()) =>
  standalone ? args : [entry, ...args];

/**
 * Runs the t3 CLI. T3 Code loads a workflow into its server process, so the
 * executable and the entry of this process are the CLI. Without
 * `ELECTRON_RUN_AS_NODE`, the executable opens the app window. No shell.
 */
export const t3 = async (args: string[]) =>
  execFileP(process.execPath, t3Args(args), {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    maxBuffer: 1 << 24,
    timeout: 120_000,
  });
