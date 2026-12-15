/**
 * Resolve the `t3`, `claude` and `codex` commands. On Windows a command is always a real `.exe`, never a `.cmd`, `.bat`
 * or `.ps1`, so no text reaches cmd.exe. Else the CLI is not available (`null`).
 */
import { existsSync } from "node:fs";
import { access, constants, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

/** `argv` is the start of the command; the caller appends its arguments. `env` is added to the env of the server. */
export type Command = { argv: string[]; env?: Record<string, string> };

const WIN = process.platform === "win32";

/** An allow list: any name that does not end in `.exe` fails, also `x.cmd.` and `x.cmd `. */
const isExe = (path: string) => /\.exe$/i.test(path);

export const cliPath = (env: Record<string, string | undefined> = process.env, win = WIN) =>
  env.T3_BIN?.trim() || join(homedir(), ".t3", "bin", win ? "t3.cmd" : "t3");

/** The line after `:run` in `t3.cmd`. A lone `%` fails, because cmd.exe expands it. */
const RUN_LINE = /^"((?:[^"%]|%%)+)" "((?:[^"%]|%%)+)" %\*$/;

const readShim = async (path: string) => {
  const lines = (await readFile(path, "utf8")).split(/\r?\n/);
  const run = lines.indexOf(":run");
  const m = run < 0 ? null : RUN_LINE.exec(lines[run + 1] ?? "");
  if (!m) return null;
  const [exe, entry] = [m[1], m[2]].map((s) => s.replaceAll("%%", "%"));
  /**
   * The entry is inside `server.asar`, which only Electron reads, so it is not checked. The exe must be absolute: Bun
   * looks up a bare name on `PATH`, so the file checked could differ from the file run.
   */
  if (!isExe(exe) || !isAbsolute(exe)) return null;
  await access(exe);
  return { exe, entry };
};

/** `null` when the CLI is not available. Any failure, also a read error, gives `null`. */
export async function t3Command(
  path: string,
  env: Record<string, string | undefined> = process.env,
  win = WIN,
): Promise<Command | null> {
  try {
    if (!win) {
      await access(path, constants.X_OK);
      return { argv: [path] };
    }
    if (env.T3_BIN?.trim()) {
      if (!isExe(path)) return null;
      await access(path);
      return { argv: [path] };
    }
    const shim = await readShim(path);
    if (!shim) return null;
    return {
      argv: [shim.exe, shim.entry],
      env: {
        ELECTRON_RUN_AS_NODE: "1",
        T3CODE_CLI_PATH: path,
        T3CODE_DESKTOP_CLI_LAUNCHER: "1",
        /** T3 Code writes the shim to `<T3 home>\bin\t3.cmd`. */
        ...(env.T3CODE_HOME ? {} : { T3CODE_HOME: dirname(dirname(path)) }),
      },
    };
  } catch {
    return null;
  }
}

/** `command: null` means the CLI is not available. */
export type T3Cli = { path: string; command: Command | null };

/** The `cli` source. Windows resolves at each call; else the first answer holds until a restart. */
export function t3Cli(env: Record<string, string | undefined> = process.env, win = WIN) {
  const path = cliPath(env, win);
  const resolve = async (): Promise<T3Cli> => ({ path, command: await t3Command(path, env, win) });
  if (win) return resolve;
  const first = resolve();
  return () => first;
}

/** The start of the command for `claude` or `codex`. Not Windows: the bare name. `null` when no `.exe` resolves. */
export function modelCommand(
  pick: "claude" | "codex",
  win = WIN,
  which: (name: string) => string | null = (name) => Bun.which(name),
): string[] | null {
  if (!win) return [pick];
  const found = which(pick);
  if (!found) return null;
  if (isExe(found)) return [found];
  if (!/\.cmd$/i.test(found)) return null;
  const modules = join(dirname(found), "node_modules");
  if (pick === "claude") {
    const exe = join(modules, "@anthropic-ai", "claude-code", "bin", "claude.exe");
    return existsSync(exe) ? [exe] : null;
  }
  const script = join(modules, "@openai", "codex", "bin", "codex.js");
  const node = which("node");
  return node && isExe(node) && existsSync(script) ? [node, script] : null;
}
